import { parseIntEnv } from '../env';
import { HttpError, type AttachmentInput, type ChatMode, type Env, type LanguageCode, type ThemeCode } from '../types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const ALLOWED_CHAT_MODES: ReadonlySet<ChatMode> = new Set([
  'chat',
  'code',
  'explain',
  'math',
  'translate',
  'summarize',
  'writing',
  'troubleshoot',
  'file',
]);

export const ALLOWED_LANGUAGES: ReadonlySet<LanguageCode> = new Set(['en', 'hi', 'hinglish']);
export const ALLOWED_THEMES: ReadonlySet<ThemeCode> = new Set(['dark', 'light', 'system']);

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'text/html',
  'text/css',
  'text/javascript',
  'application/javascript',
  'text/x-python',
]);

export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
  maxBytes = 10 * 1024 * 1024
): Promise<T> {
  const contentLength = Number.parseInt(request.headers.get('Content-Length') ?? '0', 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds the maximum allowed size.');
  }

  const text = await request.text();
  if (text.length > maxBytes) {
    throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds the maximum allowed size.');
  }
  if (!text.trim()) {
    throw new HttpError(400, 'EMPTY_BODY', 'Request body cannot be empty.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
}

export function validateEmail(email: unknown): string {
  if (typeof email !== 'string') {
    throw new HttpError(400, 'INVALID_EMAIL', 'Email is required.');
  }
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    throw new HttpError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  }
  return normalized;
}

export function validatePassword(password: unknown, isSignup = false): string {
  if (typeof password !== 'string' || password.length === 0) {
    throw new HttpError(400, 'INVALID_PASSWORD', 'Password is required.');
  }
  if (isSignup && password.length < 8) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters long.');
  }
  if (password.length > 128) {
    throw new HttpError(400, 'INVALID_PASSWORD', 'Password is too long.');
  }
  return password;
}

export function validateName(name: unknown): string {
  if (typeof name !== 'string') {
    throw new HttpError(400, 'INVALID_NAME', 'Name is required.');
  }
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 60) {
    throw new HttpError(400, 'INVALID_NAME', 'Name must be between 2 and 60 characters.');
  }
  return cleaned;
}

export function validateMessageText(message: unknown, env: Env, allowEmptyWithAttachments = false): string {
  const maxChars = parseIntEnv(env.MAX_MESSAGE_CHARS, 16_000);
  if (typeof message !== 'string') {
    if (allowEmptyWithAttachments) return '';
    throw new HttpError(400, 'INVALID_MESSAGE', 'Message must be a text string.');
  }
  const trimmed = message.trim();
  if (!trimmed && !allowEmptyWithAttachments) {
    throw new HttpError(400, 'EMPTY_MESSAGE', 'Message cannot be empty.');
  }
  if (trimmed.length > maxChars) {
    throw new HttpError(
      400,
      'MESSAGE_TOO_LONG',
      `Message exceeds maximum length of ${maxChars} characters.`
    );
  }
  return trimmed;
}

export function validateAttachments(raw: unknown, env: Env): AttachmentInput[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new HttpError(400, 'INVALID_ATTACHMENTS', 'Attachments must be an array.');
  }
  if (raw.length > 4) {
    throw new HttpError(400, 'TOO_MANY_ATTACHMENTS', 'You can attach up to 4 files per message.');
  }

  const maxBytes = parseIntEnv(env.MAX_ATTACHMENT_BYTES, 4 * 1024 * 1024);
  const validated: AttachmentInput[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      throw new HttpError(400, 'INVALID_ATTACHMENT', 'Malformed attachment object.');
    }
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : 'attachment';
    const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof obj.dataBase64 === 'string' ? obj.dataBase64.trim() : '';

    if (!dataBase64) {
      throw new HttpError(400, 'INVALID_ATTACHMENT', `Attachment "${name}" is missing data.`);
    }
    // Strip optional data URL prefix safely
    const stripped = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    // Estimate decoded byte size
    const estimatedBytes = Math.floor((stripped.length * 3) / 4);
    if (estimatedBytes > maxBytes) {
      throw new HttpError(
        413,
        'ATTACHMENT_TOO_LARGE',
        `"${name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`
      );
    }

    let kind: 'image' | 'pdf' | 'text';
    if (ALLOWED_IMAGE_MIMES.has(mimeType)) {
      kind = 'image';
    } else if (mimeType === 'application/pdf') {
      kind = 'pdf';
    } else if (ALLOWED_DOC_MIMES.has(mimeType) || mimeType.startsWith('text/')) {
      kind = 'text';
    } else {
      throw new HttpError(
        400,
        'UNSUPPORTED_FILE_TYPE',
        `File type "${mimeType || 'unknown'}" is not supported. Supported: images (PNG/JPEG/WebP/GIF), PDF, and text/code files.`
      );
    }

    validated.push({
      name,
      mimeType,
      size: estimatedBytes,
      dataBase64: stripped,
      kind,
    });
  }

  return validated;
}

export function sanitizeTitle(input: string): string {
  const cleaned = input.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  return cleaned.length > 64 ? `${cleaned.slice(0, 61)}...` : cleaned;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
