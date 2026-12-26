import { loadRuntimeConfig } from '../env';
import { jsonResponse } from '../security/headers';
import type { Env } from '../types';

export async function handleHealth(request: Request, env: Env): Promise<Response> {
  let dbOk = false;
  let dbError: string | null = null;
  try {
    await env.DB.prepare('SELECT 1 AS ok').first();
    dbOk = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : 'Database connection error';
  }

  const config = await loadRuntimeConfig(env);
  const geminiConfigured = Boolean((env.GEMINI_API_KEY ?? '').trim());

  const status = dbOk ? 'ok' : 'degraded';
  return jsonResponse(
    request,
    env,
    {
      status,
      app: env.APP_NAME ?? 'REHAN AI',
      version: config.appVersion,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbOk ? 'connected' : 'error',
        databaseError: dbError,
        geminiKeyConfigured: geminiConfigured,
        maintenanceMode: config.maintenanceMode,
      },
    },
    dbOk ? 200 : 503
  );
}

export async function handlePublicConfig(request: Request, env: Env): Promise<Response> {
  const config = await loadRuntimeConfig(env);
  return jsonResponse(request, env, {
    appName: env.APP_NAME ?? 'REHAN AI',
    version: config.appVersion,
    defaultModel: config.defaultModel,
    allowedModels: config.allowedModels,
    imageGenerationEnabled: Boolean(config.imageModel),
    maintenanceMode: config.maintenanceMode,
    maintenanceMessage: config.maintenanceMode ? config.maintenanceMessage : '',
    registrationEnabled: config.registrationEnabled,
    searchGroundingEnabled: config.searchGroundingEnabled,
    geminiConfigured: Boolean((env.GEMINI_API_KEY ?? '').trim()),
  });
}
