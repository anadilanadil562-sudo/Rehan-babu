import { loadRuntimeConfig, parseIntEnv } from '../env';
import {
  getApprovedMemories,
  getConversationForUser,
  getRecentContextMessages,
  logUsage,
  touchUserLastActive,
} from '../db/queries';
import { getAuthContext } from '../security/auth';
import { generateId, hashIp } from '../security/crypto';
import { buildSecurityHeaders } from '../security/headers';
import { enforceChatRateLimits, enforceGuestChatRateLimits } from '../security/ratelimit';
import {
  ALLOWED_CHAT_MODES,
  ALLOWED_LANGUAGES,
  estimateTokens,
  readJsonBody,
  sanitizeTitle,
  validateAttachments,
  validateMessageText,
} from '../security/validation';
import {
  buildGeminiRequestBody,
  callGeminiStream,
  extractChunkTextAndGrounding,
} from '../services/gemini';
import {
  HttpError,
  type ChatMode,
  type Env,
  type GroundingMetadataPayload,
  type LanguageCode,
  type MessageRow,
} from '../types';

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function sseEncode(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function sanitizeGuestHistory(raw: unknown, maxMessages: number): MessageRow[] {
  if (!Array.isArray(raw)) return [];
  const slice = raw.slice(-maxMessages);
  const out: MessageRow[] = [];
  for (const item of slice) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const role = obj.role === 'assistant' ? 'assistant' : obj.role === 'user' ? 'user' : null;
    const content = typeof obj.content === 'string' ? obj.content.trim().slice(0, 8000) : '';
    if (!role || !content) continue;
    out.push({
      id: 'guest',
      conversation_id: 'guest',
      user_id: 'guest',
      role,
      content,
      model: null,
      mode: null,
      attachments_json: null,
      grounding_json: null,
      tokens_estimate: 0,
      status: 'completed',
      error_message: null,
      created_at: new Date().toISOString(),
    });
  }
  return out;
}

export async function handleChatStream(request: Request, env: Env): Promise<Response> {
  const startedAt = Date.now();
  // Optional auth: if signed in with D1 ready, persist to D1; otherwise run login-free guest chat with strict IP rate limits.
  const hasDb = Boolean(env.DB && typeof env.DB.prepare === 'function');
  const ctx = hasDb ? await getAuthContext(request, env).catch(() => null) : null;
  const isGuest = !ctx;

  const ipHash = await hashIp(getClientIp(request), env.SESSION_SECRET ?? '');
  const config = await loadRuntimeConfig(env);

  // Respect maintenance mode for non-admins
  if (config.maintenanceMode && ctx?.user.role !== 'admin') {
    throw new HttpError(503, 'MAINTENANCE_MODE', config.maintenanceMessage);
  }

  if (ctx) {
    await enforceChatRateLimits(env, ctx.user.id, ipHash);
  } else {
    await enforceGuestChatRateLimits(env, ipHash);
  }

  const body = await readJsonBody<Record<string, unknown>>(request, 12 * 1024 * 1024);
  const attachments = validateAttachments(body.attachments, env);
  const messageText = validateMessageText(body.message, env, attachments.length > 0);
  const regenerate = Boolean(body.regenerate);
  const useSearch = Boolean(body.useSearch) && config.searchGroundingEnabled;

  const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
  const model = config.allowedModels.includes(requestedModel)
    ? requestedModel
    : ctx && config.allowedModels.includes(ctx.user.preferred_model)
      ? ctx.user.preferred_model
      : config.defaultModel;

  const mode: ChatMode = ALLOWED_CHAT_MODES.has(body.mode as ChatMode)
    ? (body.mode as ChatMode)
    : 'chat';

  const language: LanguageCode = ALLOWED_LANGUAGES.has(body.language as LanguageCode)
    ? (body.language as LanguageCode)
    : ctx?.user.language ?? 'hinglish';

  const maxContext = parseIntEnv(env.MAX_CONTEXT_MESSAGES, 30);

  let conversationId = typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
  let isNewConversation = false;
  let promptForGemini = messageText;
  let contextHistory: MessageRow[] = [];
  let memoryEnabled = false;
  let memories: Awaited<ReturnType<typeof getApprovedMemories>> = [];
  const userMessageId = generateId();

  if (ctx) {
    if (conversationId) {
      const conv = await getConversationForUser(env.DB, conversationId, ctx.user.id);
      if (!conv) {
        throw new HttpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
      }
    } else {
      conversationId = generateId();
      isNewConversation = true;
      const autoTitle = sanitizeTitle(
        messageText || (attachments[0]?.name ? `File: ${attachments[0].name}` : 'New Chat')
      );
      await env.DB.prepare(
        `INSERT INTO conversations (id, user_id, title, model, mode)
         VALUES (?, ?, ?, ?, ?)`
      )
        .bind(conversationId, ctx.user.id, autoTitle, model, mode)
        .run();
    }

    if (regenerate) {
      const lastAssistant = await env.DB.prepare(
        `SELECT id FROM messages
         WHERE conversation_id = ? AND user_id = ? AND role = 'assistant'
         ORDER BY created_at DESC, rowid DESC LIMIT 1`
      )
        .bind(conversationId, ctx.user.id)
        .first<{ id: string }>();
      if (lastAssistant) {
        await env.DB.prepare('DELETE FROM messages WHERE id = ? AND user_id = ?')
          .bind(lastAssistant.id, ctx.user.id)
          .run();
      }
    }

    const history = await getRecentContextMessages(env.DB, conversationId, ctx.user.id, maxContext);
    contextHistory = history;
    if (regenerate && history.length > 0 && history[history.length - 1].role === 'user') {
      promptForGemini = history[history.length - 1].content;
      contextHistory = history.slice(0, -1);
    }

    memoryEnabled = ctx.user.memory_enabled === 1;
    memories = memoryEnabled ? await getApprovedMemories(env.DB, ctx.user.id, 20) : [];

    if (!regenerate) {
      const attachmentMeta = attachments.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
        kind: a.kind,
      }));
      await env.DB.prepare(
        `INSERT INTO messages
         (id, conversation_id, user_id, role, content, model, mode, attachments_json, tokens_estimate, status)
         VALUES (?, ?, ?, 'user', ?, ?, ?, ?, ?, 'completed')`
      )
        .bind(
          userMessageId,
          conversationId,
          ctx.user.id,
          messageText || `[Attached: ${attachments.map((a) => a.name).join(', ')}]`,
          model,
          mode,
          attachments.length > 0 ? JSON.stringify(attachmentMeta) : null,
          estimateTokens(messageText)
        )
        .run();
    }
  } else {
    // Guest mode: client manages local chat history and sends recent turns
    if (!conversationId) {
      conversationId = `guest-${generateId()}`;
      isNewConversation = true;
    }
    contextHistory = sanitizeGuestHistory(body.history, Math.min(maxContext, 20));
  }

  // Build Gemini request payload
  const geminiPayload = buildGeminiRequestBody({
    history: contextHistory,
    message: promptForGemini,
    attachments,
    language,
    mode,
    memoryEnabled,
    memories,
    useSearch,
  });

  // Call Gemini streaming endpoint FIRST so HTTP errors (missing key, 429, 404, auth) fail loudly & cleanly
  let geminiResponse: Response;
  try {
    geminiResponse = await callGeminiStream(env, model, geminiPayload, request.signal);
  } catch (err) {
    const httpErr =
      err instanceof HttpError
        ? err
        : new HttpError(502, 'GEMINI_NETWORK_ERROR', err instanceof Error ? err.message : 'Failed to reach Gemini API.');

    if (hasDb) {
      await logUsage(env.DB, {
        userId: ctx?.user.id ?? null,
        ipHash,
        endpoint: '/api/chat/stream',
        model,
        statusCode: httpErr.status,
        latencyMs: Date.now() - startedAt,
        inputChars: promptForGemini.length,
        usedSearch: useSearch,
        errorCode: httpErr.code,
        errorMessage: httpErr.message,
      });
    }
    throw httpErr;
  }

  const assistantMessageId = generateId();
  const reader = geminiResponse.body!.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let fullText = '';
      let buffer = '';
      let grounding: GroundingMetadataPayload | null = null;
      let status: 'completed' | 'error' | 'stopped' = 'completed';
      let errorMessage: string | null = null;
      let errorCode: string | null = null;

      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sseEncode(event, data)));
        } catch {
          // Client disconnected
        }
      };

      send('meta', {
        conversationId,
        isNewConversation,
        guest: isGuest,
        userMessageId: regenerate ? null : userMessageId,
        assistantMessageId,
        model,
        mode,
      });

      try {
        while (true) {
          if (request.signal.aborted) {
            status = 'stopped';
            await reader.cancel().catch(() => {});
            break;
          }

          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson || rawJson === '[DONE]') continue;

            try {
              const payload = JSON.parse(rawJson) as Record<string, unknown>;
              const chunk = extractChunkTextAndGrounding(payload);
              if (chunk.text) {
                fullText += chunk.text;
                send('delta', { text: chunk.text });
              }
              if (chunk.grounding) {
                const current = grounding as GroundingMetadataPayload | null;
                const existingQueries: Set<string> = new Set(current ? current.queries : []);
                const existingSources: Map<string, { title: string; uri: string }> = new Map(
                  current ? current.sources.map((s) => [s.uri, s]) : []
                );
                for (const q of chunk.grounding.queries) existingQueries.add(q);
                for (const s of chunk.grounding.sources) existingSources.set(s.uri, s);
                grounding = {
                  queries: Array.from(existingQueries),
                  sources: Array.from(existingSources.values()),
                };
                send('grounding', grounding);
              }
            } catch (parseErr) {
              if (parseErr instanceof HttpError) {
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        if (request.signal.aborted) {
          status = 'stopped';
        } else {
          status = 'error';
          errorCode = err instanceof HttpError ? err.code : 'STREAM_ERROR';
          errorMessage = err instanceof Error ? err.message : 'Streaming interrupted unexpectedly.';
          send('error', { code: errorCode, message: errorMessage });
        }
      } finally {
        if (ctx) {
          if (fullText || status === 'error') {
            await env.DB.prepare(
              `INSERT INTO messages
               (id, conversation_id, user_id, role, content, model, mode, grounding_json, tokens_estimate, status, error_message)
               VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?)`
            )
              .bind(
                assistantMessageId,
                conversationId,
                ctx.user.id,
                fullText,
                model,
                mode,
                grounding ? JSON.stringify(grounding) : null,
                estimateTokens(fullText),
                status,
                errorMessage
              )
              .run()
              .catch(() => {});

            await env.DB.prepare(
              "UPDATE conversations SET model = ?, mode = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?"
            )
              .bind(model, mode, conversationId, ctx.user.id)
              .run()
              .catch(() => {});
          }
          await touchUserLastActive(env.DB, ctx.user.id).catch(() => {});
        }

        if (hasDb) {
          await logUsage(env.DB, {
            userId: ctx?.user.id ?? null,
            ipHash,
            endpoint: '/api/chat/stream',
            model,
            statusCode: status === 'error' ? 502 : 200,
            latencyMs: Date.now() - startedAt,
            inputChars: promptForGemini.length,
            outputChars: fullText.length,
            usedSearch: useSearch,
            errorCode,
            errorMessage,
          });
        }

        send('done', {
          conversationId,
          assistantMessageId,
          status,
          grounding,
          latencyMs: Date.now() - startedAt,
        });
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  const headers = buildSecurityHeaders(request, env, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  return new Response(stream, { status: 200, headers });
}
