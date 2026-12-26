import { loadRuntimeConfig } from '../env';
import { logUsage } from '../db/queries';
import { requireAdmin, requireAuth } from '../security/auth';
import { hashIp } from '../security/crypto';
import { jsonResponse } from '../security/headers';
import { checkRateLimit } from '../security/ratelimit';
import { readJsonBody } from '../security/validation';
import { generateImageWithGemini, listGeminiModels } from '../services/gemini';
import { HttpError, type Env } from '../types';

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function handleListModels(request: Request, env: Env): Promise<Response> {
  const config = await loadRuntimeConfig(env);
  return jsonResponse(request, env, {
    defaultModel: config.defaultModel,
    allowedModels: config.allowedModels,
    imageModel: config.imageModel || null,
    imageGenerationEnabled: Boolean(config.imageModel),
  });
}

export async function handleVerifyModels(request: Request, env: Env): Promise<Response> {
  // Admin-only because it makes a live Gemini API check using server key
  await requireAdmin(request, env);
  const config = await loadRuntimeConfig(env);
  const available = await listGeminiModels(env);
  const availableIds = new Set(available.map((m) => m.id));

  return jsonResponse(request, env, {
    checkedAt: new Date().toISOString(),
    defaultModel: config.defaultModel,
    defaultModelAvailable: availableIds.has(config.defaultModel),
    configuredModels: config.allowedModels.map((id) => ({
      id,
      available: availableIds.has(id),
    })),
    imageModel: config.imageModel || null,
    imageModelAvailable: config.imageModel ? availableIds.has(config.imageModel) : false,
    geminiFlashModels: available
      .filter((m) => m.id.includes('flash') || m.id.includes('helium') || m.id.includes('image'))
      .slice(0, 40),
    totalModelsReturned: available.length,
  });
}

export async function handleGenerateImage(request: Request, env: Env): Promise<Response> {
  const startedAt = Date.now();
  const ctx = await requireAuth(request, env);
  const ipHash = await hashIp(getClientIp(request), env.SESSION_SECRET ?? '');
  const config = await loadRuntimeConfig(env);

  if (config.maintenanceMode && ctx.user.role !== 'admin') {
    throw new HttpError(503, 'MAINTENANCE_MODE', config.maintenanceMessage);
  }

  await checkRateLimit(env, 'image_gen', ctx.user.id, 5, 300);

  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 1500) {
    throw new HttpError(400, 'INVALID_PROMPT', 'Image prompt must be between 1 and 1500 characters.');
  }

  try {
    const result = await generateImageWithGemini(env, config.imageModel, prompt);
    await logUsage(env.DB, {
      userId: ctx.user.id,
      ipHash,
      endpoint: '/api/tools/image',
      model: result.model,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      inputChars: prompt.length,
    });
    return jsonResponse(request, env, {
      model: result.model,
      mimeType: result.mimeType,
      dataBase64: result.dataBase64,
      note: result.textNote ?? null,
    });
  } catch (err) {
    const httpErr =
      err instanceof HttpError
        ? err
        : new HttpError(502, 'IMAGE_GEN_ERROR', err instanceof Error ? err.message : 'Image generation failed.');
    await logUsage(env.DB, {
      userId: ctx.user.id,
      ipHash,
      endpoint: '/api/tools/image',
      model: config.imageModel || null,
      statusCode: httpErr.status,
      latencyMs: Date.now() - startedAt,
      inputChars: prompt.length,
      errorCode: httpErr.code,
      errorMessage: httpErr.message,
    });
    throw httpErr;
  }
}
