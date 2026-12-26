import { isAdminEmail, loadRuntimeConfig } from '../env';
import { touchUserLastActive } from '../db/queries';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
  getAuthContext,
  requireAuth,
  toPublicUser,
} from '../security/auth';
import { generateId, hashIp, hashPassword, verifyPassword } from '../security/crypto';
import { jsonResponse } from '../security/headers';
import { checkRateLimit } from '../security/ratelimit';
import {
  ALLOWED_LANGUAGES,
  ALLOWED_THEMES,
  readJsonBody,
  validateEmail,
  validateName,
  validatePassword,
} from '../security/validation';
import { HttpError, type Env, type LanguageCode, type ThemeCode, type UserRow } from '../types';

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function handleRegister(request: Request, env: Env): Promise<Response> {
  const ipHash = await hashIp(getClientIp(request), env.SESSION_SECRET ?? '');
  await checkRateLimit(env, 'auth_register', ipHash, 10, 600);

  const config = await loadRuntimeConfig(env);
  if (!config.registrationEnabled) {
    throw new HttpError(403, 'REGISTRATION_DISABLED', 'New account registrations are currently paused.');
  }

  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const email = validateEmail(body.email);
  const password = validatePassword(body.password, true);
  const name = validateName(body.name);
  const language: LanguageCode = ALLOWED_LANGUAGES.has(body.language as LanguageCode)
    ? (body.language as LanguageCode)
    : 'hinglish';

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const { hash, salt } = await hashPassword(password);
  const userId = generateId();
  const role = isAdminEmail(env, email) ? 'admin' : 'user';

  await env.DB.prepare(
    `INSERT INTO users
     (id, email, name, password_hash, password_salt, role, language, theme, preferred_model)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'dark', ?)`
  )
    .bind(userId, email, name, hash, salt, role, language, config.defaultModel)
    .run();

  const created = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(userId)
    .first<UserRow>();
  if (!created) {
    throw new HttpError(500, 'DB_ERROR', 'Failed to create account.');
  }

  const session = await createSession(env, userId, request.headers.get('User-Agent'), ipHash);
  return jsonResponse(
    request,
    env,
    { user: toPublicUser(created), token: session.token },
    201,
    { 'Set-Cookie': buildSessionCookie(request, env, session.token, session.maxAgeSec) }
  );
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const ipHash = await hashIp(getClientIp(request), env.SESSION_SECRET ?? '');
  await checkRateLimit(env, 'auth_login', ipHash, 15, 300);

  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const email = validateEmail(body.email);
  const password = validatePassword(body.password, false);

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?')
    .bind(email)
    .first<UserRow>();
  if (!user) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }
  if (user.is_active !== 1) {
    throw new HttpError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled.');
  }

  const valid = await verifyPassword(password, user.password_hash, user.password_salt);
  if (!valid) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  // Promote user to admin if their email matches ADMIN_EMAIL secret
  if (isAdminEmail(env, user.email) && user.role !== 'admin') {
    await env.DB.prepare("UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?")
      .bind(user.id)
      .run();
    user.role = 'admin';
  }

  await touchUserLastActive(env.DB, user.id);
  const session = await createSession(env, user.id, request.headers.get('User-Agent'), ipHash);
  return jsonResponse(
    request,
    env,
    { user: toPublicUser(user), token: session.token },
    200,
    { 'Set-Cookie': buildSessionCookie(request, env, session.token, session.maxAgeSec) }
  );
}

export async function handleLogout(request: Request, env: Env): Promise<Response> {
  const ctx = await getAuthContext(request, env);
  if (ctx) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(ctx.sessionId).run();
  }
  return jsonResponse(request, env, { ok: true }, 200, {
    'Set-Cookie': buildClearSessionCookie(request, env),
  });
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  await touchUserLastActive(env.DB, ctx.user.id);
  return jsonResponse(request, env, { user: toPublicUser(ctx.user) });
}

export async function handleUpdatePreferences(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const config = await loadRuntimeConfig(env);

  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.name !== undefined) {
    updates.push('name = ?');
    params.push(validateName(body.name));
  }
  if (body.language !== undefined) {
    if (!ALLOWED_LANGUAGES.has(body.language as LanguageCode)) {
      throw new HttpError(400, 'INVALID_LANGUAGE', 'Unsupported language code.');
    }
    updates.push('language = ?');
    params.push(body.language);
  }
  if (body.theme !== undefined) {
    if (!ALLOWED_THEMES.has(body.theme as ThemeCode)) {
      throw new HttpError(400, 'INVALID_THEME', 'Unsupported theme option.');
    }
    updates.push('theme = ?');
    params.push(body.theme);
  }
  if (body.preferredModel !== undefined) {
    const model = String(body.preferredModel).trim();
    if (!config.allowedModels.includes(model)) {
      throw new HttpError(400, 'INVALID_MODEL', 'Selected model is not enabled.');
    }
    updates.push('preferred_model = ?');
    params.push(model);
  }
  if (body.voiceName !== undefined) {
    const vn = body.voiceName === null ? null : String(body.voiceName).trim().slice(0, 120);
    updates.push('voice_name = ?');
    params.push(vn || null);
  }
  if (body.voiceLang !== undefined) {
    const vl = String(body.voiceLang).trim().slice(0, 16) || 'hi-IN';
    updates.push('voice_lang = ?');
    params.push(vl);
  }
  if (body.voiceAutoSpeak !== undefined) {
    updates.push('voice_auto_speak = ?');
    params.push(body.voiceAutoSpeak ? 1 : 0);
  }
  if (body.memoryEnabled !== undefined) {
    const enabled = Boolean(body.memoryEnabled);
    updates.push('memory_enabled = ?');
    params.push(enabled ? 1 : 0);
    updates.push('memory_consent_at = ?');
    params.push(enabled ? new Date().toISOString() : null);
  }

  if (updates.length === 0) {
    return jsonResponse(request, env, { user: toPublicUser(ctx.user) });
  }

  updates.push("updated_at = datetime('now')");
  params.push(ctx.user.id);

  await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`)
    .bind(...params)
    .run();

  const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(ctx.user.id)
    .first<UserRow>();
  if (!updated) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Account not found.');
  }
  return jsonResponse(request, env, { user: toPublicUser(updated) });
}
