export type LanguageCode = 'en' | 'hi' | 'hinglish';
export type ThemeCode = 'dark' | 'light' | 'system';
export type UserRole = 'user' | 'admin';

export type ChatMode =
  | 'chat'
  | 'code'
  | 'explain'
  | 'math'
  | 'translate'
  | 'summarize'
  | 'writing'
  | 'troubleshoot'
  | 'file';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  language: LanguageCode;
  theme: ThemeCode;
  preferredModel: string;
  voiceName: string | null;
  voiceLang: string;
  voiceAutoSpeak: boolean;
  memoryEnabled: boolean;
  memoryConsentAt: string | null;
  createdAt: string;
  lastActiveAt: string;
}

export interface PublicAppConfig {
  appName: string;
  version: string;
  defaultModel: string;
  allowedModels: string[];
  imageGenerationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
  searchGroundingEnabled: boolean;
  geminiConfigured: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  mode: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
}

export interface PendingAttachment extends AttachmentMeta {
  id: string;
  dataBase64: string;
  previewUrl?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GroundingMetadata {
  queries: string[];
  sources: GroundingSource[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string | null;
  mode?: string | null;
  attachments?: AttachmentMeta[];
  grounding?: GroundingMetadata | null;
  status?: 'streaming' | 'completed' | 'error' | 'stopped';
  errorMessage?: string | null;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: 'general' | 'preference' | 'fact' | 'project' | 'language';
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStatsResponse {
  overview: {
    totalUsers: number;
    dailyActiveUsers: number;
    totalConversations: number;
    totalMessages: number;
    apiRequests24h: number;
    apiErrors24h: number;
    quotaErrors24h: number;
    geminiConfigured: boolean;
    quotaStatus: 'healthy' | 'rate_limited' | 'missing_key';
  };
  config: {
    defaultModel: string;
    allowedModels: string[];
    imageModel: string;
    maintenanceMode: boolean;
    maintenanceMessage: string;
    appVersion: string;
    registrationEnabled: boolean;
    searchGroundingEnabled: boolean;
  };
  dailyStats: Array<{
    day: string;
    requests: number;
    errors: number;
    input_chars: number;
    output_chars: number;
  }>;
  recentErrors: Array<{
    endpoint: string;
    model: string | null;
    status_code: number;
    error_code: string | null;
    error_message: string | null;
    created_at: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    language: string;
    isActive: boolean;
    createdAt: string;
    lastActiveAt: string;
  }>;
  systemHealth: {
    status: string;
    appVersion: string;
    timestamp: string;
  };
}

export interface ModelVerifyResponse {
  checkedAt: string;
  defaultModel: string;
  defaultModelAvailable: boolean;
  configuredModels: Array<{ id: string; available: boolean }>;
  imageModel: string | null;
  imageModelAvailable: boolean;
  geminiFlashModels: Array<{
    id: string;
    displayName: string;
    description: string;
    inputTokenLimit: number | null;
    outputTokenLimit: number | null;
  }>;
  totalModelsReturned: number;
}
