import type { AppRuntimeConfig, Env } from './types';

export function parseIntEnv(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getAllowedOrigins(env: Env): string[] {
  const raw = env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173';
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function getEnvDefaults(env: Env): AppRuntimeConfig {
  const defaultModel = (env.DEFAULT_MODEL ?? 'gemini-3.8-flash').trim();
  const fallbacks = (env.FALLBACK_MODELS ?? 'gemini-3.5-flash-lite')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedModels = Array.from(new Set([defaultModel, ...fallbacks]));

  return {
    defaultModel,
    allowedModels,
    imageModel: (env.IMAGE_MODEL ?? '').trim(),
    maintenanceMode: false,
    maintenanceMessage:
      'REHAN AI is currently undergoing scheduled maintenance. Please check back shortly.',
    appVersion: (env.APP_VERSION ?? '1.0.0').trim(),
    registrationEnabled: true,
    searchGroundingEnabled: true,
  };
}

export async function loadRuntimeConfig(env: Env): Promise<AppRuntimeConfig> {
  const base = getEnvDefaults(env);
  try {
    const res = await env.DB.prepare('SELECT key, value FROM app_config').all<{
      key: string;
      value: string;
    }>();
    const map = new Map<string, string>();
    for (const row of res.results ?? []) {
      map.set(row.key, row.value);
    }

    const defaultModel = map.get('default_model')?.trim() || base.defaultModel;
    let allowedModels = base.allowedModels;
    const rawAllowed = map.get('allowed_models');
    if (rawAllowed) {
      try {
        const parsed = JSON.parse(rawAllowed);
        if (Array.isArray(parsed) && parsed.length > 0) {
          allowedModels = parsed.map((m) => String(m).trim()).filter(Boolean);
        }
      } catch {
        // Ignore malformed JSON in DB and keep defaults
      }
    }
    if (!allowedModels.includes(defaultModel)) {
      allowedModels = [defaultModel, ...allowedModels];
    }

    return {
      defaultModel,
      allowedModels,
      imageModel: map.get('image_model')?.trim() ?? base.imageModel,
      maintenanceMode: map.get('maintenance_mode') === 'true',
      maintenanceMessage: map.get('maintenance_message') || base.maintenanceMessage,
      appVersion: map.get('app_version')?.trim() || base.appVersion,
      registrationEnabled: map.get('registration_enabled') !== 'false',
      searchGroundingEnabled: map.get('search_grounding_enabled') !== 'false',
    };
  } catch {
    return base;
  }
}

export function isAdminEmail(env: Env, email: string): boolean {
  const configured = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (!configured) return false;
  return configured
    .split(',')
    .map((e) => e.trim())
    .includes(email.trim().toLowerCase());
}
