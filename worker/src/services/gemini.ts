import {
  HttpError,
  type AttachmentInput,
  type ChatMode,
  type Env,
  type GroundingMetadataPayload,
  type GroundingSource,
  type LanguageCode,
  type MemoryRow,
  type MessageRow,
} from '../types';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GeminiRequestBody {
  contents: GeminiContent[];
  systemInstruction?: {
    parts: GeminiPart[];
  };
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    topP?: number;
  };
  tools?: Array<{ google_search: Record<string, never> }>;
}

const MODE_INSTRUCTIONS: Record<ChatMode, string> = {
  chat: 'You are helpful, accurate, concise, and clear. Format responses with clean Markdown when useful.',
  code: 'Focus on production-ready, secure, well-commented code. Explain key choices briefly and point out edge cases.',
  explain: 'Explain concepts step-by-step from simple intuition to deeper technical accuracy with clear examples.',
  math: 'Solve math problems step by step, verifying every calculation clearly and highlighting the final answer.',
  translate: 'Provide natural, context-accurate translations preserving tone. If helpful, include brief nuance notes.',
  summarize: 'Produce structured, concise summaries using clear headings and bullet points covering all key takeaways.',
  writing: 'Write polished, engaging, well-structured content matching the requested tone and audience.',
  troubleshoot: 'Diagnose issues systematically: likely root causes, step-by-step fixes, verification checks, and prevention.',
  file: 'Analyze attached files or documents carefully. Cite exact details from the file and never invent missing contents.',
};

const LANGUAGE_INSTRUCTIONS: Record<LanguageCode, string> = {
  en: 'Default reply language: English (unless the user explicitly writes in another language).',
  hi: 'Default reply language: Hindi (Devanagari script) unless the user asks for another language. Keep code and technical identifiers in English.',
  hinglish: 'Default reply language: natural Hinglish (Hindi written in Latin script mixed with clear English technical terms), matching the user’s style unless they ask for English or Devanagari Hindi.',
};

export function decodeBase64ToUtf8(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false, ignoreBOM: false }).decode(bytes);
}

export function buildSystemInstruction(options: {
  language: LanguageCode;
  mode: ChatMode;
  memoryEnabled: boolean;
  memories: MemoryRow[];
  useSearch: boolean;
}): string {
  const lines = [
    'You are REHAN AI ("Your AI. Your Assistant. Your Intelligence."), a capable AI assistant powered by Google Gemini.',
    LANGUAGE_INSTRUCTIONS[options.language] ?? LANGUAGE_INSTRUCTIONS.hinglish,
    MODE_INSTRUCTIONS[options.mode] ?? MODE_INSTRUCTIONS.chat,
    'Never fabricate citations, URLs, API results, or test outcomes. If unsure, state clearly what is uncertain.',
  ];

  if (options.useSearch) {
    lines.push('Web search grounding is enabled for this query. Use retrieved web facts accurately and distinguish verified facts from estimates.');
  }

  if (options.memoryEnabled && options.memories.length > 0) {
    lines.push('');
    lines.push('User-approved saved memory (apply naturally when relevant):');
    for (const mem of options.memories) {
      lines.push(`- [${mem.category}] ${mem.content}`);
    }
  }

  return lines.join('\n');
}

export function buildGeminiContents(
  history: MessageRow[],
  currentMessage: string,
  attachments: AttachmentInput[]
): GeminiContent[] {
  const contents: GeminiContent[] = [];

  for (const msg of history) {
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    if (!msg.content.trim()) continue;
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    });
  }

  const currentParts: GeminiPart[] = [];
  for (const att of attachments) {
    if (att.kind === 'image' || att.kind === 'pdf') {
      currentParts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.dataBase64,
        },
      });
    } else if (att.kind === 'text') {
      const textContent = decodeBase64ToUtf8(att.dataBase64).slice(0, 60_000);
      currentParts.push({
        text: `\n--- Attached File: ${att.name} (${att.mimeType}) ---\n${textContent}\n--- End File ---\n`,
      });
    }
  }

  const fallbackPrompt =
    attachments.length > 0
      ? 'Please analyze the attached file(s) clearly and thoroughly.'
      : '';
  currentParts.push({ text: currentMessage.trim() || fallbackPrompt });

  contents.push({ role: 'user', parts: currentParts });
  return contents;
}

export function buildGeminiRequestBody(options: {
  history: MessageRow[];
  message: string;
  attachments: AttachmentInput[];
  language: LanguageCode;
  mode: ChatMode;
  memoryEnabled: boolean;
  memories: MemoryRow[];
  useSearch: boolean;
}): GeminiRequestBody {
  const body: GeminiRequestBody = {
    contents: buildGeminiContents(options.history, options.message, options.attachments),
    systemInstruction: {
      parts: [
        {
          text: buildSystemInstruction({
            language: options.language,
            mode: options.mode,
            memoryEnabled: options.memoryEnabled,
            memories: options.memories,
            useSearch: options.useSearch,
          }),
        },
      ],
    },
    generationConfig: {
      temperature: options.mode === 'math' || options.mode === 'code' ? 0.3 : 0.7,
      maxOutputTokens: 4096,
    },
  };

  if (options.useSearch) {
    body.tools = [{ google_search: {} }];
  }

  return body;
}

export function parseGeminiError(status: number, rawBody: string): HttpError {
  let apiMessage = '';
  let apiStatus = '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; status?: string; code?: number };
    };
    apiMessage = parsed.error?.message ?? '';
    apiStatus = parsed.error?.status ?? '';
  } catch {
    apiMessage = rawBody.slice(0, 240);
  }

  if (status === 401 || status === 403 || apiStatus === 'PERMISSION_DENIED') {
    return new HttpError(
      502,
      'GEMINI_AUTH_ERROR',
      apiMessage || 'Gemini API key was rejected or lacks permission for this model.'
    );
  }
  if (status === 404 || apiStatus === 'NOT_FOUND') {
    return new HttpError(
      502,
      'MODEL_UNAVAILABLE',
      apiMessage || 'Requested Gemini model is not available for this API key/project.'
    );
  }
  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return new HttpError(
      429,
      'GEMINI_QUOTA_EXCEEDED',
      apiMessage || 'Gemini free-tier quota or rate limit exceeded. Please wait and retry.'
    );
  }
  if (status >= 400 && status < 500) {
    return new HttpError(
      400,
      'GEMINI_BAD_REQUEST',
      apiMessage || 'Gemini rejected the request payload.'
    );
  }
  return new HttpError(
    502,
    'GEMINI_API_ERROR',
    apiMessage || `Gemini API returned HTTP ${status}.`
  );
}

export function extractChunkTextAndGrounding(payload: Record<string, unknown>): {
  text: string;
  grounding: GroundingMetadataPayload | null;
  finishReason: string | null;
} {
  const candidates = payload.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    const blockReason = (payload.promptFeedback as { blockReason?: string } | undefined)
      ?.blockReason;
    if (blockReason) {
      throw new HttpError(
        400,
        'SAFETY_BLOCKED',
        `Request was blocked by Gemini safety filters (${blockReason}).`
      );
    }
    return { text: '', grounding: null, finishReason: null };
  }

  const candidate = candidates[0] as Record<string, unknown>;
  const content = candidate.content as { parts?: Array<{ text?: string; thought?: boolean }> } | undefined;
  let text = '';
  if (Array.isArray(content?.parts)) {
    for (const part of content.parts) {
      // Skip internal thinking parts when flagged so final user-facing output stays clean
      if (part.thought) continue;
      if (typeof part.text === 'string') text += part.text;
    }
  }

  let grounding: GroundingMetadataPayload | null = null;
  const meta = candidate.groundingMetadata as
    | {
        webSearchQueries?: unknown[];
        groundingChunks?: Array<{ web?: { title?: string; uri?: string } }>;
      }
    | undefined;
  if (meta) {
    const queries = Array.isArray(meta.webSearchQueries)
      ? meta.webSearchQueries.map((q) => String(q)).filter(Boolean)
      : [];
    const sources: GroundingSource[] = [];
    if (Array.isArray(meta.groundingChunks)) {
      const seen = new Set<string>();
      for (const chunk of meta.groundingChunks) {
        const uri = chunk?.web?.uri;
        if (!uri || seen.has(uri)) continue;
        seen.add(uri);
        sources.push({
          title: chunk.web?.title || uri,
          uri,
        });
      }
    }
    if (queries.length > 0 || sources.length > 0) {
      grounding = { queries, sources };
    }
  }

  const finishReason =
    typeof candidate.finishReason === 'string' ? candidate.finishReason : null;
  return { text, grounding, finishReason };
}

export function assertGeminiKey(env: Env): string {
  const key = (env.GEMINI_API_KEY ?? '').trim();
  if (!key) {
    throw new HttpError(
      503,
      'MISSING_API_KEY',
      'GEMINI_API_KEY is not configured on the server. Set it with: wrangler secret put GEMINI_API_KEY'
    );
  }
  return key;
}

export async function callGeminiStream(
  env: Env,
  model: string,
  body: GeminiRequestBody,
  signal?: AbortSignal
): Promise<Response> {
  const apiKey = assertGeminiKey(env);
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw parseGeminiError(res.status, errText);
  }
  if (!res.body) {
    throw new HttpError(502, 'GEMINI_EMPTY_STREAM', 'Gemini returned an empty response stream.');
  }
  return res;
}

export interface AvailableModelInfo {
  id: string;
  displayName: string;
  description: string;
  supportedMethods: string[];
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
}

export async function listGeminiModels(env: Env): Promise<AvailableModelInfo[]> {
  const apiKey = assertGeminiKey(env);
  const url = `${GEMINI_API_BASE}/models?pageSize=100&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw parseGeminiError(res.status, errText);
  }

  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      displayName?: string;
      description?: string;
      supportedGenerationMethods?: string[];
      inputTokenLimit?: number;
      outputTokenLimit?: number;
    }>;
  };

  return (data.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => ({
      id: (m.name ?? '').replace(/^models\//, ''),
      displayName: m.displayName ?? m.name ?? '',
      description: m.description ?? '',
      supportedMethods: m.supportedGenerationMethods ?? [],
      inputTokenLimit: m.inputTokenLimit ?? null,
      outputTokenLimit: m.outputTokenLimit ?? null,
    }));
}

export async function generateImageWithGemini(
  env: Env,
  imageModel: string,
  prompt: string
): Promise<{ mimeType: string; dataBase64: string; textNote?: string; model: string }> {
  const apiKey = assertGeminiKey(env);
  const model = imageModel.trim();
  if (!model) {
    throw new HttpError(
      501,
      'IMAGE_MODEL_NOT_CONFIGURED',
      'Image generation is optional and not enabled yet. Set IMAGE_MODEL in Admin Settings or wrangler.toml (note: Gemini API image generation models typically require a paid billing account).'
    );
  }

  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw parseGeminiError(res.status, errText);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  let textNote = '';
  for (const p of parts) {
    if (p.text) textNote += p.text;
    if (p.inlineData?.data) {
      return {
        mimeType: p.inlineData.mimeType || 'image/png',
        dataBase64: p.inlineData.data,
        textNote: textNote.trim() || undefined,
        model,
      };
    }
  }

  throw new HttpError(
    502,
    'NO_IMAGE_RETURNED',
    textNote || 'The configured model did not return image data. Verify that IMAGE_MODEL supports image output.'
  );
}
