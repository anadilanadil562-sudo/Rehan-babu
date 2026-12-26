export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  // Secrets (set via wrangler secret put / Cloudflare Dashboard)
  GEMINI_API_KEY?: string;
  ADMIN_EMAIL?: string;
  SESSION_SECRET?: string;
  // Public vars
  APP_NAME?: string;
  APP_VERSION?: string;
  DEFAULT_MODEL?: string;
  FALLBACK_MODELS?: string;
  IMAGE_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  RATE_LIMIT_PER_DAY?: string;
  MAX_MESSAGE_CHARS?: string;
  MAX_ATTACHMENT_BYTES?: string;
  MAX_CONTEXT_MESSAGES?: string;
  COOKIE_SAME_SITE?: string;
  SESSION_TTL_DAYS?: string;
}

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

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
  role: UserRole;
  language: LanguageCode;
  theme: ThemeCode;
  preferred_model: string;
  voice_name: string | null;
  voice_lang: string;
  voice_auto_speak: number;
  memory_enabled: number;
  memory_consent_at: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  last_active_at: string;
}

export interface PublicUser {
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

export interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  model: string;
  mode: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model: string | null;
  mode: string | null;
  attachments_json: string | null;
  grounding_json: string | null;
  tokens_estimate: number;
  status: 'completed' | 'error' | 'stopped';
  error_message: string | null;
  created_at: string;
}

export interface MemoryRow {
  id: string;
  user_id: string;
  content: string;
  category: 'general' | 'preference' | 'fact' | 'project' | 'language';
  approved: number;
  created_at: string;
  updated_at: string;
}

export interface AttachmentInput {
  name: string;
  mimeType: string;
  size: number;
  dataBase64: string; // raw base64 without data: prefix
  kind: 'image' | 'pdf' | 'text';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GroundingMetadataPayload {
  queries: string[];
  sources: GroundingSource[];
}

export interface AppRuntimeConfig {
  defaultModel: string;
  allowedModels: string[];
  imageModel: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  appVersion: string;
  registrationEnabled: boolean;
  searchGroundingEnabled: boolean;
}

export interface AuthContext {
  user: UserRow;
  sessionId: string;
  tokenHash: string;
}

export class HttpError extends Error {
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
