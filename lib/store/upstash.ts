import { Redis } from "@upstash/redis";
import { checkTtl, prefixed, type Store } from "./types";

/** The Redis commands this adapter uses. Nothing else, so it can never touch keys outside the prefix. */
export type RedisLike = {
  get(key: string): Promise<unknown>;
  mget(...keys: string[]): Promise<unknown[]>;
  set(key: string, value: string, options?: { ex: number; nx?: true }): Promise<unknown>;
  del(key: string): Promise<unknown>;
};

/**
 * Store on Upstash Redis over REST.
 * The database can be shared with other apps: every key gets the `one-star-lead:` prefix,
 * and the adapter only reads, writes and deletes exact keys it names.
 * Values are saved as JSON text and parsed here, so a string such as "123" comes back as a string.
 */
export function createUpstashStore(redis: RedisLike): Store {
  return {
    async get<T>(key: string) {
      const raw = await redis.get(prefixed(key));
      if (raw === null || raw === undefined) return null;
      return JSON.parse(String(raw)) as T;
    },
    async getMany<T>(keys: string[]) {
      const out: (T | null)[] = [];
      // MGET counts as one command. 100 keys at a time keeps each request small.
      for (let i = 0; i < keys.length; i += 100) {
        const raws = await redis.mget(...keys.slice(i, i + 100).map(prefixed));
        for (const raw of raws)
          out.push(raw === null || raw === undefined ? null : (JSON.parse(String(raw)) as T));
      }
      return out;
    },
    async set(key, value, options) {
      const json = JSON.stringify(value);
      const ttl = options?.ttlSeconds;
      checkTtl(ttl);
      if (ttl === undefined) await redis.set(prefixed(key), json);
      else await redis.set(prefixed(key), json, { ex: ttl });
    },
    async setIfAbsent(key, value, options) {
      checkTtl(options.ttlSeconds);
      // SET with NX writes only when the key is missing, in one command. It answers "OK" when it wrote.
      const result = await redis.set(prefixed(key), JSON.stringify(value), { ex: options.ttlSeconds, nx: true });
      return result === "OK";
    },
    async delete(key) {
      await redis.del(prefixed(key));
    },
  };
}

/**
 * Upstash client from UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
 * (or KV_REST_API_URL and KV_REST_API_TOKEN, set by the Vercel Marketplace).
 * Automatic JSON parsing is off: the adapter parses values itself.
 */
export function upstashFromEnv(): RedisLike {
  return Redis.fromEnv({ automaticDeserialization: false }) as unknown as RedisLike;
}
