import { Redis } from '@upstash/redis';

const memoryStore = new Map<string, { value: unknown; expiresAt: number | null }>();

let cachedClient: Redis | null = null;

function getRedisCredentials(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

export function isRedisConfigured(): boolean {
  return Boolean(getRedisCredentials());
}

function getRedisClient(): Redis | null {
  const creds = getRedisCredentials();
  if (!creds) return null;
  if (!cachedClient) {
    cachedClient = new Redis({
      url: creds.url,
      token: creds.token,
    });
  }
  return cachedClient;
}

export async function cacheGet<T>(key: string): Promise<{ data: T | null; source: 'redis' | 'memory' | 'none' }> {
  const client = getRedisClient();
  if (client) {
    try {
      const value = await client.get<T>(key);
      if (value !== null && value !== undefined) {
        return { data: value, source: 'redis' };
      }
      return { data: null, source: 'none' };
    } catch {
      // Fall through to in-memory cache if Redis is temporarily unreachable
    }
  }

  const entry = memoryStore.get(key);
  if (!entry) return { data: null, source: 'none' };
  if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return { data: null, source: 'none' };
  }
  return { data: entry.value as T, source: 'memory' };
}

export async function cacheSet<T>(
  key: string,
  value: T,
  exSeconds?: number
): Promise<'redis' | 'memory'> {
  const client = getRedisClient();
  if (client) {
    try {
      if (exSeconds) {
        await client.set(key, value, { ex: exSeconds });
      } else {
        await client.set(key, value);
      }
      return 'redis';
    } catch {
      // Fall back to memory
    }
  }

  memoryStore.set(key, {
    value,
    expiresAt: exSeconds ? Date.now() + exSeconds * 1000 : null,
  });
  return 'memory';
}
