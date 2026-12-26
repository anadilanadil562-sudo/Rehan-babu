import { handleAdminStats, handleAdminUpdateConfig } from './routes/admin';
import {
  handleLogin,
  handleLogout,
  handleMe,
  handleRegister,
  handleUpdatePreferences,
} from './routes/auth';
import { handleChatStream } from './routes/chat';
import {
  handleCreateConversation,
  handleDeleteConversation,
  handleExportConversation,
  handleGetConversation,
  handleListConversations,
  handleUpdateConversation,
} from './routes/conversations';
import { handleHealth, handlePublicConfig } from './routes/health';
import {
  handleClearMemories,
  handleCreateMemory,
  handleDeleteMemory,
  handleListMemories,
  handleUpdateMemory,
} from './routes/memory';
import { handleGenerateImage, handleListModels, handleVerifyModels } from './routes/tools';
import { handlePreflight, jsonResponse } from './security/headers';
import { cleanupExpiredRateLimits } from './security/ratelimit';
import { HttpError, type Env } from './types';

function matchParam(pathname: string, pattern: RegExp): string | null {
  const m = pathname.match(pattern);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

export async function routeRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return handlePreflight(request, env);
  }

  try {
    // Serve static frontend PWA assets for non-API requests when bundled with Cloudflare Workers Assets
    if (!path.startsWith('/api/') && env.ASSETS) {
      return await env.ASSETS.fetch(request);
    }

    // Public health & config
    if (path === '/' || path === '/api/health') {
      if (method === 'GET') return await handleHealth(request, env);
    }
    if (path === '/api/config' && method === 'GET') {
      return await handlePublicConfig(request, env);
    }
    if (path === '/api/models' && method === 'GET') {
      return await handleListModels(request, env);
    }
    if (path === '/api/models/verify' && method === 'GET') {
      return await handleVerifyModels(request, env);
    }

    // Chat streaming route (supports both authenticated D1 users and login-free guest mode)
    if (path === '/api/chat/stream' && method === 'POST') {
      return await handleChatStream(request, env);
    }

    // Fail with clear guidance if D1 database binding is missing for DB-backed routes
    if (!env.DB) {
      throw new HttpError(
        503,
        'DATABASE_NOT_BOUND',
        'Cloudflare D1 database ("DB") is not attached to this Worker yet. Create D1 "rehan-ai-db", run migrations, and attach it in Worker Settings -> Bindings.'
      );
    }

    // Auth routes
    if (path === '/api/auth/register' && method === 'POST') {
      return await handleRegister(request, env);
    }
    if (path === '/api/auth/login' && method === 'POST') {
      return await handleLogin(request, env);
    }
    if (path === '/api/auth/logout' && method === 'POST') {
      return await handleLogout(request, env);
    }
    if (path === '/api/auth/me' && method === 'GET') {
      return await handleMe(request, env);
    }
    if (path === '/api/auth/preferences' && method === 'PATCH') {
      return await handleUpdatePreferences(request, env);
    }

    // Tools routes
    if (path === '/api/tools/image' && method === 'POST') {
      return await handleGenerateImage(request, env);
    }

    // Conversations CRUD + export
    if (path === '/api/conversations') {
      if (method === 'GET') return await handleListConversations(request, env);
      if (method === 'POST') return await handleCreateConversation(request, env);
    }
    const exportId = matchParam(path, /^\/api\/conversations\/([^/]+)\/export$/);
    if (exportId && method === 'GET') {
      return await handleExportConversation(request, env, exportId);
    }
    const convId = matchParam(path, /^\/api\/conversations\/([^/]+)$/);
    if (convId) {
      if (method === 'GET') return await handleGetConversation(request, env, convId);
      if (method === 'PATCH') return await handleUpdateConversation(request, env, convId);
      if (method === 'DELETE') return await handleDeleteConversation(request, env, convId);
    }

    // Consent-gated user memories
    if (path === '/api/memories') {
      if (method === 'GET') return await handleListMemories(request, env);
      if (method === 'POST') return await handleCreateMemory(request, env);
      if (method === 'DELETE') return await handleClearMemories(request, env);
    }
    const memoryId = matchParam(path, /^\/api\/memories\/([^/]+)$/);
    if (memoryId) {
      if (method === 'PATCH') return await handleUpdateMemory(request, env, memoryId);
      if (method === 'DELETE') return await handleDeleteMemory(request, env, memoryId);
    }

    // Owner-only admin routes
    if (path === '/api/admin/stats' && method === 'GET') {
      return await handleAdminStats(request, env);
    }
    if (path === '/api/admin/config' && method === 'PATCH') {
      return await handleAdminUpdateConfig(request, env);
    }

    throw new HttpError(404, 'NOT_FOUND', `Route not found: ${method} ${path}`);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse(
        request,
        env,
        {
          error: {
            code: err.code,
            message: err.message,
            details: err.details ?? null,
          },
        },
        err.status
      );
    }

    console.error('Unhandled worker error:', err);
    return jsonResponse(
      request,
      env,
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected server error occurred. Please try again.',
        },
      },
      500
    );
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Opportunistically clean expired rate-limit rows ~2% of requests
    if (env.DB && Math.random() < 0.02) {
      ctx.waitUntil(cleanupExpiredRateLimits(env.DB).catch(() => {}));
    }
    return routeRequest(request, env);
  },
};
