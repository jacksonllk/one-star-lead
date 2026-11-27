import { expiresAt, prefixed, type Store } from "./types";

type Entry = { json: string; expiresAt: number | null };

/** In-memory store for tests. Values are copied through JSON so callers cannot change saved data. */
export function createMemoryStore(): Store {
  const entries = new Map<string, Entry>();

  async function get<T>(key: string): Promise<T | null> {
    const entry = entries.get(prefixed(key));
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      entries.delete(prefixed(key));
      return null;
    }
    return JSON.parse(entry.json) as T;
  }

  return {
    get,
    async getMany<T>(keys: string[]) {
      return Promise.all(keys.map((key) => get<T>(key)));
    },
    async set(key, value, options) {
      entries.set(prefixed(key), {
        json: JSON.stringify(value),
        expiresAt: expiresAt(Date.now(), options?.ttlSeconds),
      });
    },
    async setIfAbsent(key, value, options) {
      const entry = entries.get(prefixed(key));
      if (entry && (entry.expiresAt === null || entry.expiresAt > Date.now())) return false;
      entries.set(prefixed(key), { json: JSON.stringify(value), expiresAt: expiresAt(Date.now(), options.ttlSeconds) });
      return true;
    },
    async delete(key) {
      entries.delete(prefixed(key));
    },
  };
}
