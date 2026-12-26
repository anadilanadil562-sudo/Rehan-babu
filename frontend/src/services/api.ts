import { API_BASE_URL } from '../config/appConfig';
import type {
  AdminStatsResponse,
  ChatMessage,
  ChatMode,
  Conversation,
  LanguageCode,
  MemoryItem,
  ModelVerifyResponse,
  PendingAttachment,
  PublicAppConfig,
  ThemeCode,
  User,
} from '../types';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Optional session token kept ONLY in sessionStorage as a fallback when third-party cookies
// are blocked on strict mobile browsers. NEVER stores any Gemini or admin API key!
const SESSION_TOKEN_KEY = 'rehan_ai_session_token';

export function getStoredSessionToken(): string | null {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function buildApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const token = getStoredSessionToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = buildHeaders(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(buildApiUrl(path), {
    ...init,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new ApiError(res.status, 'HTTP_ERROR', text.slice(0, 200) || `HTTP ${res.status}`);
      }
    }
  }

  if (!res.ok) {
    const err = (json.error as { code?: string; message?: string; details?: unknown }) || {};
    throw new ApiError(
      res.status,
      err.code || 'API_ERROR',
      err.message || `Request failed with HTTP ${res.status}`,
      err.details
    );
  }

  return json as T;
}

export const api = {
  getConfig: () => requestJson<PublicAppConfig>('/api/config'),

  getHealth: () =>
    requestJson<{
      status: string;
      version: string;
      checks: { database: string; geminiKeyConfigured: boolean; maintenanceMode: boolean };
    }>('/api/health'),

  register: async (payload: {
    name: string;
    email: string;
    password: string;
    language: LanguageCode;
  }) => {
    const data = await requestJson<{ user: User; token?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredSessionToken(data.token);
    return data.user;
  },

  login: async (payload: { email: string; password: string }) => {
    const data = await requestJson<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredSessionToken(data.token);
    return data.user;
  },

  logout: async () => {
    try {
      await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredSessionToken(null);
    }
  },

  getMe: () => requestJson<{ user: User }>('/api/auth/me').then((d) => d.user),

  updatePreferences: (payload: {
    name?: string;
    language?: LanguageCode;
    theme?: ThemeCode;
    preferredModel?: string;
    voiceName?: string | null;
    voiceLang?: string;
    voiceAutoSpeak?: boolean;
    memoryEnabled?: boolean;
  }) =>
    requestJson<{ user: User }>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then((d) => d.user),

  listConversations: (query = '') =>
    requestJson<{ conversations: Conversation[] }>(
      `/api/conversations${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`
    ).then((d) => d.conversations),

  createConversation: (payload?: { title?: string; model?: string; mode?: ChatMode }) =>
    requestJson<{ conversation: Conversation }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }).then((d) => d.conversation),

  getConversation: (id: string) =>
    requestJson<{ conversation: Conversation; messages: ChatMessage[] }>(
      `/api/conversations/${encodeURIComponent(id)}`
    ),

  updateConversation: (id: string, payload: { title?: string; pinned?: boolean; model?: string }) =>
    requestJson<{ conversation: Conversation }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then((d) => d.conversation),

  deleteConversation: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  exportConversation: async (id: string, format: 'md' | 'json' | 'txt') => {
    const res = await fetch(
      buildApiUrl(`/api/conversations/${encodeURIComponent(id)}/export?format=${format}`),
      { headers: buildHeaders(), credentials: 'include' }
    );
    if (!res.ok) {
      throw new ApiError(res.status, 'EXPORT_FAILED', 'Failed to export conversation.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    return {
      blob,
      filename: match?.[1] || `rehan-ai-chat.${format}`,
    };
  },

  streamChat: async (
    payload: {
      conversationId?: string;
      message: string;
      model: string;
      mode: ChatMode;
      language: LanguageCode;
      useSearch: boolean;
      regenerate?: boolean;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      attachments: PendingAttachment[];
    },
    signal: AbortSignal
  ): Promise<Response> => {
    const headers = buildHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch(buildApiUrl('/api/chat/stream'), {
      method: 'POST',
      headers,
      credentials: 'include',
      signal,
      body: JSON.stringify({
        conversationId: payload.conversationId,
        message: payload.message,
        model: payload.model,
        mode: payload.mode,
        language: payload.language,
        useSearch: payload.useSearch,
        regenerate: payload.regenerate ?? false,
        history: payload.history,
        attachments: payload.attachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          size: a.size,
          dataBase64: a.dataBase64,
        })),
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let errCode = 'CHAT_ERROR';
      let errMessage = `Chat request failed (HTTP ${res.status})`;
      try {
        const parsed = JSON.parse(text) as { error?: { code?: string; message?: string } };
        if (parsed.error?.code) errCode = parsed.error.code;
        if (parsed.error?.message) errMessage = parsed.error.message;
      } catch {
        if (text) errMessage = text.slice(0, 220);
      }
      throw new ApiError(res.status, errCode, errMessage);
    }

    return res;
  },

  listMemories: () =>
    requestJson<{ memoryEnabled: boolean; memories: MemoryItem[] }>('/api/memories'),

  createMemory: (payload: {
    content: string;
    category: MemoryItem['category'];
  }) =>
    requestJson<{ memory: MemoryItem }>('/api/memories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((d) => d.memory),

  updateMemory: (
    id: string,
    payload: { content?: string; category?: MemoryItem['category']; approved?: boolean }
  ) =>
    requestJson<{ memory: MemoryItem }>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then((d) => d.memory),

  deleteMemory: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  clearMemories: () => requestJson<{ ok: boolean }>('/api/memories', { method: 'DELETE' }),

  generateImage: (prompt: string) =>
    requestJson<{ model: string; mimeType: string; dataBase64: string; note: string | null }>(
      '/api/tools/image',
      { method: 'POST', body: JSON.stringify({ prompt }) }
    ),

  getAdminStats: () => requestJson<AdminStatsResponse>('/api/admin/stats'),

  updateAdminConfig: (payload: Partial<AdminStatsResponse['config']>) =>
    requestJson<{ ok: boolean; config: AdminStatsResponse['config'] }>('/api/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  verifyModels: () => requestJson<ModelVerifyResponse>('/api/models/verify'),
};
