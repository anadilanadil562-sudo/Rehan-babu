import { requireAuth } from '../security/auth';
import { generateId } from '../security/crypto';
import { jsonResponse } from '../security/headers';
import { readJsonBody } from '../security/validation';
import { HttpError, type Env, type MemoryRow } from '../types';

const ALLOWED_CATEGORIES = new Set(['general', 'preference', 'fact', 'project', 'language']);

function formatMemory(row: MemoryRow) {
  return {
    id: row.id,
    content: row.content,
    category: row.category,
    approved: row.approved === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function handleListMemories(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const res = await env.DB.prepare(
    'SELECT * FROM memories WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100'
  )
    .bind(ctx.user.id)
    .all<MemoryRow>();

  return jsonResponse(request, env, {
    memoryEnabled: ctx.user.memory_enabled === 1,
    memories: (res.results ?? []).map(formatMemory),
  });
}

export async function handleCreateMemory(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content || content.length > 500) {
    throw new HttpError(400, 'INVALID_MEMORY', 'Memory must be between 1 and 500 characters.');
  }
  const category = ALLOWED_CATEGORIES.has(String(body.category))
    ? String(body.category)
    : 'general';

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM memories WHERE user_id = ?')
    .bind(ctx.user.id)
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= 50) {
    throw new HttpError(400, 'MEMORY_LIMIT', 'You can save up to 50 memory entries.');
  }

  const id = generateId();
  await env.DB.prepare(
    `INSERT INTO memories (id, user_id, content, category, approved)
     VALUES (?, ?, ?, ?, 1)`
  )
    .bind(id, ctx.user.id, content, category)
    .run();

  const created = await env.DB.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .bind(id, ctx.user.id)
    .first<MemoryRow>();

  return jsonResponse(request, env, { memory: created ? formatMemory(created) : null }, 201);
}

export async function handleUpdateMemory(
  request: Request,
  env: Env,
  memoryId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  const existing = await env.DB.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .bind(memoryId, ctx.user.id)
    .first<MemoryRow>();
  if (!existing) {
    throw new HttpError(404, 'MEMORY_NOT_FOUND', 'Memory item not found.');
  }

  const body = await readJsonBody<Record<string, unknown>>(request, 16_384);
  const content =
    body.content !== undefined ? String(body.content).trim() : existing.content;
  if (!content || content.length > 500) {
    throw new HttpError(400, 'INVALID_MEMORY', 'Memory must be between 1 and 500 characters.');
  }
  const category =
    body.category !== undefined && ALLOWED_CATEGORIES.has(String(body.category))
      ? String(body.category)
      : existing.category;
  const approved =
    body.approved !== undefined ? (body.approved ? 1 : 0) : existing.approved;

  await env.DB.prepare(
    `UPDATE memories
     SET content = ?, category = ?, approved = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  )
    .bind(content, category, approved, memoryId, ctx.user.id)
    .run();

  const updated = await env.DB.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?')
    .bind(memoryId, ctx.user.id)
    .first<MemoryRow>();
  return jsonResponse(request, env, { memory: updated ? formatMemory(updated) : null });
}

export async function handleDeleteMemory(
  request: Request,
  env: Env,
  memoryId: string
): Promise<Response> {
  const ctx = await requireAuth(request, env);
  await env.DB.prepare('DELETE FROM memories WHERE id = ? AND user_id = ?')
    .bind(memoryId, ctx.user.id)
    .run();
  return jsonResponse(request, env, { ok: true, id: memoryId });
}

export async function handleClearMemories(request: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(request, env);
  await env.DB.prepare('DELETE FROM memories WHERE user_id = ?').bind(ctx.user.id).run();
  return jsonResponse(request, env, { ok: true });
}
