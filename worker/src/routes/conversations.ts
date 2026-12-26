import { loadRuntimeConfig } from '../env';
import {
  getConversationForUser,
  listConversationsForUser,
  listMessagesForConversation,
} from '../db/queries';
import { requireAuth } from '../security/auth';
import { generateId } from '../security/crypto';
import { buildSecurityHeaders, jsonResponse } from '../security/headers';
import { ALLOWED_CHAT_MODES, readJsonBody, sanitizeTitle } from '../security/validation';
import { HttpError, type ChatMode, type Env, type MessageRow } from '../types';

function formatMessage(row: MessageRow) {
  let attachments: unknown[] = [];
  if (row.attachments_json) {
    try {
      attachments = JSON.parse(row.attachments_json);
    } catch {
      attachments = [];
    }
  }
  let grounding: unknown = null;
  if (row.grounding_json) {
    try {
      grounding = JSON.parse(row.grounding_json);
    } catch {
      grounding = null;
    }
  }
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    model: row.model,
    mode: row.mode,
    attachments,
    grounding,
    tokensEstimate: row.tokens_estimate,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

export async function handleListConversations(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const url = new URL(request.url);
  const q = url.searchParams.get('q') ?? '';
  const limit = Number.parseInt(url.searchParams.get('limit') ?? '50', 10) || 50;

  const rows = await listConversationsForUser(env.DB, ctx.user.id, q, limit);
  return jsonResponse(request, env, {
    conversations: rows.map((c) => ({
      id: c.id,
      title: c.title,
      model: c.model,
      mode: c.mode,
      pinned: c.pinned === 1,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    })),
  });
}

export async function handleCreateConversation(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const config = await loadRuntimeConfig(env);
  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  } catch {
    body = {};
  }

  const title = sanitizeTitle(typeof body.title === 'string' ? body.title : 'New Chat');
  const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
  const model = config.allowedModels.includes(requestedModel)
    ? requestedModel
    : ctx.user.preferred_model || config.defaultModel;
  const mode: ChatMode = ALLOWED_CHAT_MODES.has(body.mode as ChatMode)
    ? (body.mode as ChatMode)
    : 'chat';

  const id = generateId();
  await env.DB.prepare(
    `INSERT INTO conversations (id, user_id, title, model, mode)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, ctx.user.id, title, model, mode)
    .run();

  const row = await getConversationForUser(env.DB, id, ctx.user.id);
  return jsonResponse(
    request,
    env,
    {
      conversation: row
        ? {
            id: row.id,
            title: row.title,
            model: row.model,
            mode: row.mode,
            pinned: row.pinned === 1,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }
        : null,
    },
    201
  );
}

export async function handleGetConversation(
  request: Request,
  env: Env,
  conversationId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const conv = await getConversationForUser(env.DB, conversationId, ctx.user.id);
  if (!conv) {
    throw new HttpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
  }
  const messages = await listMessagesForConversation(env.DB, conversationId, ctx.user.id);
  return jsonResponse(request, env, {
    conversation: {
      id: conv.id,
      title: conv.title,
      model: conv.model,
      mode: conv.mode,
      pinned: conv.pinned === 1,
      createdAt: conv.created_at,
      updatedAt: conv.updated_at,
    },
    messages: messages.map(formatMessage),
  });
}

export async function handleUpdateConversation(
  request: Request,
  env: Env,
  conversationId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const conv = await getConversationForUser(env.DB, conversationId, ctx.user.id);
  if (!conv) {
    throw new HttpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
  }

  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const config = await loadRuntimeConfig(env);
  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.title !== undefined) {
    updates.push('title = ?');
    params.push(sanitizeTitle(String(body.title)));
  }
  if (body.pinned !== undefined) {
    updates.push('pinned = ?');
    params.push(body.pinned ? 1 : 0);
  }
  if (body.model !== undefined && config.allowedModels.includes(String(body.model).trim())) {
    updates.push('model = ?');
    params.push(String(body.model).trim());
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    params.push(conversationId, ctx.user.id);
    await env.DB.prepare(
      `UPDATE conversations SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`
    )
      .bind(...params)
      .run();
  }

  const updated = await getConversationForUser(env.DB, conversationId, ctx.user.id);
  return jsonResponse(request, env, {
    conversation: updated
      ? {
          id: updated.id,
          title: updated.title,
          model: updated.model,
          mode: updated.mode,
          pinned: updated.pinned === 1,
          createdAt: updated.created_at,
          updatedAt: updated.updated_at,
        }
      : null,
  });
}

export async function handleDeleteConversation(
  request: Request,
  env: Env,
  conversationId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const conv = await getConversationForUser(env.DB, conversationId, ctx.user.id);
  if (!conv) {
    throw new HttpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
  }
  await env.DB.prepare('DELETE FROM messages WHERE conversation_id = ? AND user_id = ?')
    .bind(conversationId, ctx.user.id)
    .run();
  await env.DB.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
    .bind(conversationId, ctx.user.id)
    .run();
  return jsonResponse(request, env, { ok: true, id: conversationId });
}

export async function handleExportConversation(
  request: Request,
  env: Env,
  conversationId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const conv = await getConversationForUser(env.DB, conversationId, ctx.user.id);
  if (!conv) {
    throw new HttpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
  }
  const messages = await listMessagesForConversation(env.DB, conversationId, ctx.user.id, 500);
  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'md').toLowerCase();
  const safeName = conv.title.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim().replace(/\s+/g, '-') || 'rehan-ai-chat';

  if (format === 'json') {
    const headers = buildSecurityHeaders(request, env, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}.json"`,
    });
    return new Response(
      JSON.stringify(
        {
          exportedBy: 'REHAN AI',
          exportedAt: new Date().toISOString(),
          conversation: {
            id: conv.id,
            title: conv.title,
            model: conv.model,
            mode: conv.mode,
            createdAt: conv.created_at,
            updatedAt: conv.updated_at,
          },
          messages: messages.map(formatMessage),
        },
        null,
        2
      ),
      { status: 200, headers }
    );
  }

  if (format === 'txt') {
    const lines = [
      `REHAN AI Conversation: ${conv.title}`,
      `Model: ${conv.model}`,
      `Exported: ${new Date().toISOString()}`,
      '='.repeat(48),
      '',
    ];
    for (const m of messages) {
      lines.push(`[${m.role.toUpperCase()}] (${m.created_at})`);
      lines.push(m.content);
      lines.push('');
    }
    const headers = buildSecurityHeaders(request, env, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}.txt"`,
    });
    return new Response(lines.join('\n'), { status: 200, headers });
  }

  // Default Markdown
  const md = [
    `# ${conv.title}`,
    '',
    `- **Assistant:** REHAN AI`,
    `- **Model:** \`${conv.model}\``,
    `- **Exported:** ${new Date().toISOString()}`,
    '',
    '---',
    '',
  ];
  for (const m of messages) {
    const label = m.role === 'user' ? 'User' : 'REHAN AI';
    md.push(`### ${label}`);
    md.push(`*${m.created_at}*`);
    md.push('');
    md.push(m.content);
    md.push('');
    md.push('---');
    md.push('');
  }
  const headers = buildSecurityHeaders(request, env, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Content-Disposition': `attachment; filename="${safeName}.md"`,
  });
  return new Response(md.join('\n'), { status: 200, headers });
}
