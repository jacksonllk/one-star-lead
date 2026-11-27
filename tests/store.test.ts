// The stores' set-if-absent, which stops two requests from paying to read the same business.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileStore } from "@/lib/store/file";
import { createMemoryStore } from "@/lib/store/memory";
import type { Store } from "@/lib/store/types";
import { createUpstashStore, type RedisLike } from "@/lib/store/upstash";

/** A Redis stand-in that follows SET with NX and EX the way Redis does. */
function fakeRedis(): RedisLike {
  const data = new Map<string, { value: string; until: number }>();
  const live = (key: string) => {
    const e = data.get(key);
    return e && e.until > Date.now() ? e : undefined;
  };
  return {
    async get(key) {
      return live(key)?.value ?? null;
    },
    async mget(...keys) {
      return keys.map((key) => live(key)?.value ?? null);
    },
    async set(key, value, options) {
      if (options?.nx && live(key)) return null;
      data.set(key, { value, until: Date.now() + (options?.ex ?? 1e9) * 1000 });
      return "OK";
    },
    async del(key) {
      data.delete(key);
    },
  };
}

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

const stores: [string, () => Store][] = [
  ["memory", () => createMemoryStore()],
  ["file", () => {
    dir = mkdtempSync(join(tmpdir(), "osl-store-"));
    return createFileStore(join(dir, "store.json"));
  }],
  ["upstash", () => createUpstashStore(fakeRedis())],
];

describe.each(stores)("%s store, set-if-absent", (_, make) => {
  it("lets only one of several callers at once claim a key", async () => {
    const store = make();
    const results = await Promise.all([1, 2, 3].map(() => store.setIfAbsent("reading:x", true, { ttlSeconds: 60 })));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.get("reading:x")).toBe(true);
  });

  it("reads several keys at once, in order, with null for a missing one", async () => {
    const store = make();
    await store.set("a", { n: 1 });
    await store.set("c", "three");
    expect(await store.getMany(["a", "b", "c"])).toEqual([{ n: 1 }, null, "three"]);
  });

  it("lets a key be claimed again after it is deleted", async () => {
    const store = make();
    expect(await store.setIfAbsent("reading:y", true, { ttlSeconds: 60 })).toBe(true);
    await store.delete("reading:y");
    expect(await store.setIfAbsent("reading:y", true, { ttlSeconds: 60 })).toBe(true);
  });
});
