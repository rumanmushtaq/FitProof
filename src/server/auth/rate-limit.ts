import "server-only";
import { env } from "../env";

/**
 * Fixed-window rate limiter. Uses Redis when REDIS_URL is set (multi-instance
 * safe); otherwise an in-process map (fine for a single dev server).
 */
type Result = { ok: boolean; retryAfterSec: number };

const mem = new Map<string, { count: number; resetAt: number }>();
let redisPromise: Promise<import("ioredis").Redis> | null = null;
function redis() {
  if (!env.REDIS_URL) return null;
  redisPromise ??= import("ioredis").then(({ Redis }) => new Redis(env.REDIS_URL!, { maxRetriesPerRequest: 2, lazyConnect: false }));
  return redisPromise;
}

export async function rateLimit(key: string, limit: number, windowSec: number): Promise<Result> {
  const r = redis();
  if (r) {
    const client = await r;
    const k = `rl:${key}`;
    const count = await client.incr(k);
    if (count === 1) await client.expire(k, windowSec);
    const ttl = await client.ttl(k);
    return { ok: count <= limit, retryAfterSec: Math.max(ttl, 0) };
  }
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || cur.resetAt <= now) {
    mem.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { ok: true, retryAfterSec: 0 };
  }
  cur.count++;
  return { ok: cur.count <= limit, retryAfterSec: Math.ceil((cur.resetAt - now) / 1000) };
}
