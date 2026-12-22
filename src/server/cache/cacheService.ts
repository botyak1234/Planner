import { eq, gt, lt, and } from 'drizzle-orm';
import Redis from 'ioredis';
import { db, isSqlConfigured } from '../../db/index.ts';
import { mediaCache } from '../../db/schema.ts';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const MAX_MEMORY_ENTRIES = 500;
const memoryStore = new Map<string, MemoryEntry>();

let redisClient: Redis | null = null;
let redisReady = false;
let redisInitAttempted = false;

function ensureRedisClient(): Redis | null {
  const url = process.env['REDIS_URL']?.trim();
  if (!url) return null;
  if (redisInitAttempted) return redisReady ? redisClient : null;
  redisInitAttempted = true;

  try {
    const client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (times) => (times <= 3 ? Math.min(times * 500, 1500) : null),
    });

    client.on('ready', () => {
      redisReady = true;
    });
    client.on('end', () => {
      redisReady = false;
    });
    client.on('error', (err) => {
      redisReady = false;
      console.error('Redis cache error (falling back to memory):', err.message);
    });

    redisClient = client;
    void client.connect().catch(() => {
      redisReady = false;
    });
  } catch (err) {
    console.error('Failed to initialize Redis client:', err);
    redisReady = false;
  }

  return redisReady ? redisClient : null;
}

function pruneMemoryCache() {
  const now = Date.now();
  for (const [k, entry] of memoryStore.entries()) {
    if (entry.expiresAt <= now) {
      memoryStore.delete(k);
    }
  }
  while (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryStore.keys().next().value;
    if (oldestKey === undefined) break;
    memoryStore.delete(oldestKey);
  }
}

export const cacheService = {
  getMode(): 'redis' | 'memory' {
    return redisReady && redisClient ? 'redis' : 'memory';
  },

  async get<T>(key: string): Promise<T | null> {
    const redis = ensureRedisClient();
    if (redis) {
      try {
        const raw = await redis.get(key);
        if (raw) return JSON.parse(raw) as T;
      } catch {
        // Fallback to in-memory cache below
      }
    }

    const mem = memoryStore.get(key);
    if (mem) {
      if (mem.expiresAt > Date.now()) {
        return JSON.parse(mem.value) as T;
      }
      memoryStore.delete(key);
    }
    return null;
  },

  async set<T>(key: string, value: T, ttlSeconds = 300): Promise<void> {
    const serialized = JSON.stringify(value);
    const safeTtl = Math.max(5, Math.min(ttlSeconds, 86400 * 7));

    const redis = ensureRedisClient();
    if (redis) {
      try {
        await redis.set(key, serialized, 'EX', safeTtl);
      } catch {
        // Fallback to memory cache
      }
    }

    pruneMemoryCache();
    memoryStore.set(key, {
      value: serialized,
      expiresAt: Date.now() + safeTtl * 1000,
    });
  },

  async del(key: string): Promise<void> {
    const redis = ensureRedisClient();
    if (redis) {
      try {
        await redis.del(key);
      } catch {
        // Ignore Redis delete failure
      }
    }
    memoryStore.delete(key);
  },

  async invalidatePrefix(prefix: string): Promise<void> {
    const redis = ensureRedisClient();
    if (redis) {
      try {
        let cursor = '0';
        do {
          const [nextCursor, keys] = await redis.scan(
            cursor,
            'MATCH',
            `${prefix}*`,
            'COUNT',
            100,
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            await redis.del(...keys);
          }
        } while (cursor !== '0');
      } catch {
        // Ignore Redis scan failure
      }
    }

    for (const key of Array.from(memoryStore.keys())) {
      if (key.startsWith(prefix)) {
        memoryStore.delete(key);
      }
    }
  },

  /**
   * Two-tier cache read: L1 (Redis / Memory) -> L2 (PostgreSQL media_cache).
   */
  async getPersistent<T>(namespace: string, key: string): Promise<T | null> {
    const fullKey = `${namespace}:${key}`;
    const l1 = await this.get<T>(fullKey);
    if (l1 !== null) return l1;

    if (!isSqlConfigured()) return null;
    try {
      const rows = await db
        .select({ value: mediaCache.value })
        .from(mediaCache)
        .where(
          and(
            eq(mediaCache.cacheKey, fullKey),
            eq(mediaCache.namespace, namespace),
            gt(mediaCache.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (rows.length > 0) {
        const val = rows[0].value as T;
        await this.set(fullKey, val, 3600);
        return val;
      }
    } catch (err) {
      console.error('L2 persistent cache read failed:', err);
    }
    return null;
  },

  /**
   * Two-tier cache write: L1 (Redis / Memory) + L2 (PostgreSQL media_cache).
   */
  async setPersistent<T>(
    namespace: string,
    key: string,
    value: T,
    ttlSeconds = 21600,
  ): Promise<void> {
    const fullKey = `${namespace}:${key}`;
    await this.set(fullKey, value, Math.min(ttlSeconds, 3600));

    if (!isSqlConfigured()) return;
    try {
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      await db
        .insert(mediaCache)
        .values({
          cacheKey: fullKey,
          namespace,
          value: value as unknown,
          expiresAt,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: mediaCache.cacheKey,
          set: {
            value: value as unknown,
            expiresAt,
            updatedAt: new Date(),
          },
        });
    } catch (err) {
      console.error('L2 persistent cache write failed:', err);
    }
  },

  async purgeExpiredPersistent(): Promise<void> {
    if (!isSqlConfigured()) return;
    try {
      await db.delete(mediaCache).where(lt(mediaCache.expiresAt, new Date()));
    } catch (err) {
      console.error('L2 cache purge failed:', err);
    }
  },
};
