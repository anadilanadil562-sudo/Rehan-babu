import { parseIntEnv } from '../env';
import { HttpError, type AuthContext, type Env, type PublicUser, type UserRow } from '../types';
import { generateId, randomHex, sha256Hex } from './crypto';

export const SESSION_COOKIE_NAME = 'rehan_session';

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    language: row.language,
    theme: row.theme,
    preferredModel: row.preferred_model,
    voiceName: row.voice_name,
    voiceLang: row.voice_lang,
    voiceAutoSpeak: row.voice_auto_speak === 1,
    memoryEnabled: row.memory_enabled === 1,
    memoryConsentAt: row.memory_consent_at,
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
  };
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function extractSessionToken(request: Request): string | null {
  // 1. Prefer HttpOnly session cookie
  const cookies = parseCookies(request.headers.get('Cookie'));
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  // 2. Fallback to Authorization: Bearer <token> (useful for mobile WebView / cross-domain clients)
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 32) return token;
  }
  return null;
}

export function buildSessionCookie(request: Request, env: Env, token: string, maxAgeSec: number): string {
  const isHttps = request.url.startsWith('https://');
  const configuredSameSite = (env.COOKIE_SAME_SITE ?? 'None').trim();
  // SameSite=None requires Secure attribute in modern browsers
  const sameSite = isHttps ? configuredSameSite : 'Lax';
  const securePart = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=${sameSite}${securePart}`;
}

export function buildClearSessionCookie(request: Request, env: Env): string {
  return buildSessionCookie(request, env, '', 0);
}

export async function createSession(
  env: Env,
  userId: string,
  userAgent: string | null,
  ipHash: string
): Promise<{ token: string; maxAgeSec: number; expiresAt: string }> {
  const ttlDays = parseIntEnv(env.SESSION_TTL_DAYS, 14);
  const maxAgeSec = ttlDays * 86_400;
  const rawToken = randomHex(32); // 256-bit cryptographically secure random token
  const tokenHash = await sha256Hex(`${env.SESSION_SECRET ?? ''}:${rawToken}`);
  const expiresAt = new Date(Date.now() + maxAgeSec * 1000).toISOString().replace('T', ' ').slice(0, 19);

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId(), userId, tokenHash, (userAgent ?? '').slice(0, 250), ipHash, expiresAt)
    .run();

  return { token: rawToken, maxAgeSec, expiresAt };
}

export async function getAuthContext(request: Request, env: Env): Promise<AuthContext | null> {
  const rawToken = extractSessionToken(request);
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(`${env.SESSION_SECRET ?? ''}:${rawToken}`);
  const row = await env.DB.prepare(
    `SELECT
       s.id AS session_id,
       s.token_hash AS token_hash,
       s.expires_at AS expires_at,
       u.id, u.email, u.name, u.password_hash, u.password_salt, u.role,
       u.language, u.theme, u.preferred_model, u.voice_name, u.voice_lang,
       u.voice_auto_speak, u.memory_enabled, u.memory_consent_at,
       u.is_active, u.created_at, u.updated_at, u.last_active_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first<UserRow & { session_id: string; token_hash: string; expires_at: string }>();

  if (!row) return null;

  // Check expiry
  const expiresMs = Date.parse(row.expires_at.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(row.session_id).run();
    return null;
  }

  if (row.is_active !== 1) return null;

  return {
    sessionId: row.session_id,
    tokenHash: row.token_hash,
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      password_hash: row.password_hash,
      password_salt: row.password_salt,
      role: row.role,
      language: row.language,
      theme: row.theme,
      preferred_model: row.preferred_model,
      voice_name: row.voice_name,
      voice_lang: row.voice_lang,
      voice_auto_speak: row.voice_auto_speak,
      memory_enabled: row.memory_enabled,
      memory_consent_at: row.memory_consent_at,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      last_active_at: row.last_active_at,
    },
  };
}

export async function requireAuth(request: Request, env: Env): Promise<AuthContext> {
  const ctx = await getAuthContext(request, env);
  if (!ctx) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  }
  return ctx;
}

export async function requireAdmin(request: Request, env: Env): Promise<AuthContext> {
  const ctx = await requireAuth(request, env);
  if (ctx.user.role !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'Admin privileges are required for this action.');
  }
  return ctx;
}
