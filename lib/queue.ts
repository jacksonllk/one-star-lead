/**
 * Runs per-business requests a few at a time and waits when context.dev says to.
 * New Free context.dev organizations allow 2 requests at once and 10 a minute
 * (context-dev-docs/pages/optimization/rate-limits.md). The browser runs this queue, so each server request
 * handles one business and stays short.
 */

/** A task's answer when context.dev returned 429: wait this many seconds, then try again. */
export class RetryLater extends Error {
  constructor(readonly seconds: number) {
    super(`Rate limited. Retry in ${seconds} s.`);
    this.name = "RetryLater";
  }
}

/** Seconds from a Retry-After header: 1 to 60, defaulting to 5 when it is missing or not a number. */
export function retryAfterSeconds(header: string | null | undefined): number {
  const n = Number(header);
  if (!Number.isFinite(n) || n <= 0) return 5;
  return Math.min(60, Math.max(1, Math.ceil(n)));
}

type Options = {
  concurrency?: number;
  /** Retries per item after RetryLater. */
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
};

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `task` for every item, at most `concurrency` at a time. A RetryLater pauses that item, then retries it.
 * Results keep the input order. A failed item gives { ok: false } and never stops the others.
 */
export async function runQueue<T, R>(
  items: T[],
  task: (item: T) => Promise<R>,
  { concurrency = 2, maxRetries = 3, sleep = realSleep }: Options = {},
): Promise<({ ok: true; value: R } | { ok: false; error: unknown })[]> {
  const results: ({ ok: true; value: R } | { ok: false; error: unknown })[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const index = next++;
      for (let attempt = 0; ; attempt++) {
        try {
          results[index] = { ok: true, value: await task(items[index]) };
          break;
        } catch (error) {
          if (error instanceof RetryLater && attempt < maxRetries) {
            await sleep(error.seconds * 1000);
            continue;
          }
          results[index] = { ok: false, error };
          break;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
