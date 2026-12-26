import { loadRuntimeConfig } from '../env';
import { upsertAppConfig } from '../db/queries';
import { requireAdmin } from '../security/auth';
import { jsonResponse } from '../security/headers';
import { readJsonBody } from '../security/validation';
import { HttpError, type Env } from '../types';

export async function handleAdminStats(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env);
  const config = await loadRuntimeConfig(env);

  const [
    totalUsersRow,
    dauRow,
    totalConvsRow,
    totalMsgsRow,
    requests24hRow,
    errors24hRow,
    quotaErrors24hRow,
    dailyStatsRes,
    recentErrorsRes,
    usersRes,
  ] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS cnt FROM users').first<{ cnt: number }>(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM users WHERE last_active_at >= datetime('now', '-1 day')"
    ).first<{ cnt: number }>(),
    env.DB.prepare('SELECT COUNT(*) AS cnt FROM conversations').first<{ cnt: number }>(),
    env.DB.prepare('SELECT COUNT(*) AS cnt FROM messages').first<{ cnt: number }>(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM usage_logs WHERE created_at >= datetime('now', '-1 day')"
    ).first<{ cnt: number }>(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM usage_logs WHERE status_code >= 400 AND created_at >= datetime('now', '-1 day')"
    ).first<{ cnt: number }>(),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM usage_logs WHERE error_code = 'GEMINI_QUOTA_EXCEEDED' AND created_at >= datetime('now', '-1 day')"
    ).first<{ cnt: number }>(),
    env.DB.prepare(
      `SELECT
         substr(created_at, 1, 10) AS day,
         COUNT(*) AS requests,
         SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) AS errors,
         SUM(input_chars) AS input_chars,
         SUM(output_chars) AS output_chars
       FROM usage_logs
       WHERE created_at >= datetime('now', '-7 days')
       GROUP BY day
       ORDER BY day ASC`
    ).all<{
      day: string;
      requests: number;
      errors: number;
      input_chars: number;
      output_chars: number;
    }>(),
    env.DB.prepare(
      `SELECT endpoint, model, status_code, error_code, error_message, created_at
       FROM usage_logs
       WHERE status_code >= 400
       ORDER BY created_at DESC
       LIMIT 20`
    ).all<{
      endpoint: string;
      model: string | null;
      status_code: number;
      error_code: string | null;
      error_message: string | null;
      created_at: string;
    }>(),
    env.DB.prepare(
      `SELECT id, email, name, role, language, is_active, created_at, last_active_at
       FROM users
       ORDER BY last_active_at DESC
       LIMIT 50`
    ).all<{
      id: string;
      email: string;
      name: string;
      role: string;
      language: string;
      is_active: number;
      created_at: string;
      last_active_at: string;
    }>(),
  ]);

  const geminiConfigured = Boolean((env.GEMINI_API_KEY ?? '').trim());
  const quotaStatus = !geminiConfigured
    ? 'missing_key'
    : (quotaErrors24hRow?.cnt ?? 0) > 0
      ? 'rate_limited'
      : 'healthy';

  return jsonResponse(request, env, {
    overview: {
      totalUsers: totalUsersRow?.cnt ?? 0,
      dailyActiveUsers: dauRow?.cnt ?? 0,
      totalConversations: totalConvsRow?.cnt ?? 0,
      totalMessages: totalMsgsRow?.cnt ?? 0,
      apiRequests24h: requests24hRow?.cnt ?? 0,
      apiErrors24h: errors24hRow?.cnt ?? 0,
      quotaErrors24h: quotaErrors24hRow?.cnt ?? 0,
      geminiConfigured,
      quotaStatus,
    },
    config,
    dailyStats: dailyStatsRes.results ?? [],
    recentErrors: recentErrorsRes.results ?? [],
    users: (usersRes.results ?? []).map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      language: u.language,
      isActive: u.is_active === 1,
      createdAt: u.created_at,
      lastActiveAt: u.last_active_at,
    })),
    systemHealth: {
      status: geminiConfigured ? 'healthy' : 'needs_api_key',
      appVersion: config.appVersion,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function handleAdminUpdateConfig(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAdmin(request, env);
  const body = await readJsonBody<Record<string, unknown>>(request, 32_768);

  if (body.defaultModel !== undefined) {
    const val = String(body.defaultModel).trim();
    if (!val || val.length > 80) {
      throw new HttpError(400, 'INVALID_MODEL', 'Invalid defaultModel value.');
    }
    await upsertAppConfig(env.DB, 'default_model', val, ctx.user.email);
  }
  if (body.allowedModels !== undefined) {
    if (!Array.isArray(body.allowedModels) || body.allowedModels.length === 0) {
      throw new HttpError(400, 'INVALID_MODELS', 'allowedModels must be a non-empty array.');
    }
    const clean = Array.from(
      new Set(body.allowedModels.map((m) => String(m).trim()).filter(Boolean))
    ).slice(0, 12);
    await upsertAppConfig(env.DB, 'allowed_models', JSON.stringify(clean), ctx.user.email);
  }
  if (body.imageModel !== undefined) {
    await upsertAppConfig(env.DB, 'image_model', String(body.imageModel).trim().slice(0, 80), ctx.user.email);
  }
  if (body.maintenanceMode !== undefined) {
    await upsertAppConfig(env.DB, 'maintenance_mode', body.maintenanceMode ? 'true' : 'false', ctx.user.email);
  }
  if (body.maintenanceMessage !== undefined) {
    await upsertAppConfig(
      env.DB,
      'maintenance_message',
      String(body.maintenanceMessage).trim().slice(0, 400),
      ctx.user.email
    );
  }
  if (body.appVersion !== undefined) {
    await upsertAppConfig(env.DB, 'app_version', String(body.appVersion).trim().slice(0, 32), ctx.user.email);
  }
  if (body.registrationEnabled !== undefined) {
    await upsertAppConfig(
      env.DB,
      'registration_enabled',
      body.registrationEnabled ? 'true' : 'false',
      ctx.user.email
    );
  }
  if (body.searchGroundingEnabled !== undefined) {
    await upsertAppConfig(
      env.DB,
      'search_grounding_enabled',
      body.searchGroundingEnabled ? 'true' : 'false',
      ctx.user.email
    );
  }

  const updated = await loadRuntimeConfig(env);
  return jsonResponse(request, env, { ok: true, config: updated });
}
