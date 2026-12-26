import { generateId } from '../security/crypto';
import type {
  ConversationRow,
  MemoryRow,
  MessageRow,
} from '../types';

export async function logUsage(
  db: D1Database,
  entry: {
    userId: string | null;
    ipHash: string | null;
    endpoint: string;
    model?: string | null;
    statusCode: number;
    latencyMs?: number;
    inputChars?: number;
    outputChars?: number;
    usedSearch?: boolean;
    errorCode?: string | null;
    errorMessage?: string | null;
  }
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO usage_logs
         (id, user_id, ip_hash, endpoint, model, status_code, latency_ms, input_chars, output_chars, used_search, error_code, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId(),
        entry.userId,
        entry.ipHash,
        entry.endpoint,
        entry.model ?? null,
        entry.statusCode,
        Math.round(entry.latencyMs ?? 0),
        entry.inputChars ?? 0,
        entry.outputChars ?? 0,
        entry.usedSearch ? 1 : 0,
        entry.errorCode ?? null,
        entry.errorMessage ? entry.errorMessage.slice(0, 500) : null
      )
      .run();
  } catch {
    // Non-fatal: logging must not break primary response
  }
}

export async function touchUserLastActive(db: D1Database, userId: string): Promise<void> {
  await db
    .prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?")
    .bind(userId)
    .run();
}

export async function getConversationForUser(
  db: D1Database,
  conversationId: string,
  userId: string
): Promise<ConversationRow | null> {
  return db
    .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .bind(conversationId, userId)
    .first<ConversationRow>();
}

export async function listConversationsForUser(
  db: D1Database,
  userId: string,
  searchQuery: string,
  limit = 50
): Promise<ConversationRow[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const q = searchQuery.trim();
  if (!q) {
    const res = await db
      .prepare(
        `SELECT * FROM conversations
         WHERE user_id = ?
         ORDER BY pinned DESC, updated_at DESC
         LIMIT ?`
      )
      .bind(userId, safeLimit)
      .all<ConversationRow>();
    return res.results ?? [];
  }

  const pattern = `%${q.replace(/[%_]/g, '')}%`;
  const res = await db
    .prepare(
      `SELECT DISTINCT c.* FROM conversations c
       LEFT JOIN messages m ON m.conversation_id = c.id AND m.user_id = c.user_id
       WHERE c.user_id = ?
         AND (c.title LIKE ? OR m.content LIKE ?)
       ORDER BY c.pinned DESC, c.updated_at DESC
       LIMIT ?`
    )
    .bind(userId, pattern, pattern, safeLimit)
    .all<ConversationRow>();
  return res.results ?? [];
}

export async function listMessagesForConversation(
  db: D1Database,
  conversationId: string,
  userId: string,
  limit = 200
): Promise<MessageRow[]> {
  const res = await db
    .prepare(
      `SELECT * FROM messages
       WHERE conversation_id = ? AND user_id = ?
       ORDER BY created_at ASC, rowid ASC
       LIMIT ?`
    )
    .bind(conversationId, userId, limit)
    .all<MessageRow>();
  return res.results ?? [];
}

export async function getRecentContextMessages(
  db: D1Database,
  conversationId: string,
  userId: string,
  maxMessages = 30
): Promise<MessageRow[]> {
  const res = await db
    .prepare(
      `SELECT * FROM (
         SELECT rowid AS _rid, * FROM messages
         WHERE conversation_id = ? AND user_id = ? AND status = 'completed' AND role IN ('user', 'assistant')
         ORDER BY created_at DESC, _rid DESC
         LIMIT ?
       ) sub
       ORDER BY created_at ASC, _rid ASC`
    )
    .bind(conversationId, userId, maxMessages)
    .all<MessageRow>();
  return res.results ?? [];
}

export async function getApprovedMemories(
  db: D1Database,
  userId: string,
  limit = 25
): Promise<MemoryRow[]> {
  const res = await db
    .prepare(
      `SELECT * FROM memories
       WHERE user_id = ? AND approved = 1
       ORDER BY updated_at DESC
       LIMIT ?`
    )
    .bind(userId, limit)
    .all<MemoryRow>();
  return res.results ?? [];
}

export async function upsertAppConfig(
  db: D1Database,
  key: string,
  value: string,
  updatedBy: string
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO app_config (key, value, updated_by, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    )
    .bind(key, value, updatedBy)
    .run();
}
