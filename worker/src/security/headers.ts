import { getAllowedOrigins } from '../env';
import type { Env } from '../types';

export function resolveCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins(env);

  if (allowed.includes('*')) return normalized;
  if (allowed.includes(normalized)) return normalized;

  // Support Cloudflare Pages preview deployments matching base project hostname
  // e.g. https://<hash>.rehan-ai.pages.dev when https://rehan-ai.pages.dev is allowed
  for (const entry of allowed) {
    if (entry.endsWith('.pages.dev') && entry.startsWith('https://')) {
      const baseHost = entry.slice('https://'.length);
      if (normalized.startsWith('https://') && normalized.endsWith(`.${baseHost}`)) {
        return normalized;
      }
    }
  }
  return null;
}

export function buildSecurityHeaders(
  request: Request,
  env: Env,
  extra?: Record<string, string>
): Headers {
  const headers = new Headers(extra);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');

  const corsOrigin = resolveCorsOrigin(request, env);
  if (corsOrigin) {
    headers.set('Access-Control-Allow-Origin', corsOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With'
    );
    headers.set('Access-Control-Max-Age', '86400');
    headers.set('Vary', 'Origin');
  }

  return headers;
}

export function jsonResponse(
  request: Request,
  env: Env,
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = buildSecurityHeaders(request, env, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers });
}

export function handlePreflight(request: Request, env: Env): Response {
  const corsOrigin = resolveCorsOrigin(request, env);
  if (!corsOrigin) {
    return new Response('CORS origin not allowed', { status: 403 });
  }
  const headers = buildSecurityHeaders(request, env);
  return new Response(null, { status: 204, headers });
}
