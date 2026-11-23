/**
 * A daily cap on fresh searches, for a public site that sorts reviews with a model (CLASSIFIER=model and
 * PUBLIC_DEMO=true). The visitor's key pays for context.dev, but the model runs on the site's own key, so the
 * site limits how many searches run per day. With the default keyword classifier, no cap is needed.
 *
 * The count is a read and a write, not an atomic increment, so two searches at the same moment can both pass
 * at the limit. The cap protects against a large bill, not against one extra search.
 */
import type { Store } from "./store/types";

export const DEFAULT_DAILY_SEARCHES = 50;

/** DEMO_DAILY_SEARCHES as a whole number of 0 or more, or the default. */
export function dailyLimit(env: Record<string, string | undefined> = process.env): number {
  const raw = env.DEMO_DAILY_SEARCHES?.trim();
  if (!raw) return DEFAULT_DAILY_SEARCHES;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_DAILY_SEARCHES;
}

const dayKey = (now: Date) => `demo-searches:${now.toISOString().slice(0, 10)}`;

/** Counts one fresh search against today's limit (UTC days). Returns false, and counts nothing, when the limit is reached. */
export async function takeDemoSearch(store: Store, limit: number, now: Date = new Date()): Promise<boolean> {
  const key = dayKey(now);
  const used = (await store.get<number>(key)) ?? 0;
  if (used >= limit) return false;
  await store.set(key, used + 1, { ttlSeconds: 2 * 86_400 });
  return true;
}
