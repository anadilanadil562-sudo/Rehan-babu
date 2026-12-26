import { parseIntEnv } from '../env';
import { HttpError, type Env } from '../types';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

async function incrementBucket(
  db: D1Database,
  key: string,
  windowSeconds: number,
  limit: number
): Promise<RateLimitResult> {
  const nowSec = Math.floor(Date.now() / 1000);
  const newReset = nowSec + windowSeconds;

  const existing = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE bucket_key = ?')
    .bind(key)
    .first<{ count: number; reset_at: number }>();

  if (!existing || existing.reset_at <= nowSec) {
    await db
      .prepare(
        'INSERT INTO rate_limits (bucket_key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at'
      )
      .bind(key, newReset)
      .run();
    return { allowed: true, limit, remaining: Math.max(0, limit - 1), resetAt: newReset };
  }

  const nextCount = existing.count + 1;
  await db
    .prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?')
    .bind(nextCount, key)
    .run();

  return {
    allowed: nextCount <= limit,
    limit,
    remaining: Math.max(0, limit - nextCount),
    resetAt: existing.reset_at,
  };
}

export async function checkRateLimit(
  env: Env,
  scope: string,
  identifier: string,
  overrideLimit?: number,
  windowSeconds = 60
): Promise<RateLimitResult> {
  const limit = overrideLimit ?? parseIntEnv(env.RATE_LIMIT_PER_MINUTE, 15);
  const key = `${scope}:${identifier}`;
  const result = await incrementBucket(env.DB, key, windowSeconds, limit);
  if (!result.allowed) {
    const retryAfter = Math.max(1, result.resetAt - Math.floor(Date.now() / 1000));
    throw new HttpError(
      429,
      'RATE_LIMITED',
      `Too many requests. Please wait ${retryAfter} seconds and try again.`,
      { retryAfter, limit, resetAt: result.resetAt }
    );
  }
  return result;
}

export async function enforceChatRateLimits(env: Env, userId: string, ipHash: string): Promise<void> {
  const perMin = parseIntEnv(env.RATE_LIMIT_PER_MINUTE, 15);
  const perDay = parseIntEnv(env.RATE_LIMIT_PER_DAY, 150);

  await checkRateLimit(env, 'chat_min_user', userId, perMin, 60);
  await checkRateLimit(env, 'chat_min_ip', ipHash, Math.max(perMin * 2, 20), 60);
  await checkRateLimit(env, 'chat_day_user', userId, perDay, 86_400);
}

export async function cleanupExpiredRateLimits(db: D1Database): Promise<void> {
  const nowSec = Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(nowSec).run();
}
