"use client";

/**
 * Reads businesses in the background for every search opened in this browser tab, like a chat app that keeps
 * answering while you open another chat. Only the businesses the user asked for are read: the first batch, then each
 * "Read the next" batch (readMore). 2 at a time across all searches (new Free context.dev accounts allow 2 requests at
 * once), fewest reviews first within a batch. Each one goes through app/api/pull. The sidebar shows each search's
 * status from here, and a search that finishes while you look at another one gets an unread dot.
 */
import { useEffect, useSyncExternalStore } from "react";
import { readNext } from "@/app/actions";
import type { PullAnswer } from "@/app/api/pull/route";
import { wantedIndexes, type ReviewRange } from "@/lib/range";
import type { KeptBusiness, SearchResult } from "@/lib/search";
import { businessWords, cityWords } from "@/lib/search-words";
import { pendingBusinesses } from "@/lib/stats";

/** One key per search, in any wording: the same rule the store uses. */
export const wordsKey = (s: { business: string; city: string }) =>
  `${businessWords(s.business)}|${cityWords(s.city)}`;

type Tracked = { result: SearchResult; reading: number[]; unseen: boolean };
type Job = { key: string; searchId: string; kept: KeptBusiness; waits: number };

const AT_ONCE = 2;
/** A business being read elsewhere answers "wait" every 4 s. 40 waits covers the 90 s limit of one read. */
const MAX_WAITS = 40;

const searches = new Map<string, Tracked>();
const jobs: Job[] = [];
let running = 0;
let viewing: string | null = null;
const reloads = new Map<string, () => void>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version++;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const useVersion = () =>
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );

function update(key: string, change: (t: Tracked) => Tracked) {
  const t = searches.get(key);
  if (!t) return;
  const next = change(t);
  // A search that finishes while another one is open gets an unread dot.
  const done = pendingBusinesses(next.result).length === 0;
  searches.set(key, {
    ...next,
    unseen:
      next.unseen ||
      (done && viewing !== key && pendingBusinesses(t.result).length > 0),
  });
  emit();
}

/** Queues every business of the search that was asked for and is not read, queued or being read. Fewest reviews first. */
function queueUnread(key: string) {
  const t = searches.get(key);
  if (!t) return;
  const queued = new Set(
    jobs.filter((j) => j.key === key).map((j) => j.kept.index),
  );
  const pending = pendingBusinesses(t.result)
    .filter((k) => !queued.has(k.index) && !t.reading.includes(k.index))
    .sort((a, b) => a.business.reviewCount - b.business.reviewCount);
  for (const kept of pending)
    jobs.push({ key, searchId: t.result.id, kept, waits: 0 });
}

/** Starts reading a search's unread businesses, unless this run is already being read. A refreshed run replaces the old one. */
function track(result: SearchResult) {
  const key = wordsKey(result);
  const current = searches.get(key);
  if (current && current.result.id === result.id) {
    // The server copy may hold businesses another tab read, or a batch another tab asked for, meanwhile.
    const moreRead =
      result.leads.length + result.failed.length >
      current.result.leads.length + current.result.failed.length;
    const moreWanted =
      wantedIndexes(result).length > wantedIndexes(current.result).length;
    if (moreRead || moreWanted) {
      update(key, (t) => ({ ...t, result: { ...result } }));
      queueUnread(key);
      pump();
    }
    return;
  }
  searches.set(key, { result, reading: [], unseen: false });
  for (let i = jobs.length - 1; i >= 0; i--)
    if (jobs[i].key === key) jobs.splice(i, 1);
  queueUnread(key);
  emit();
  pump();
}

/**
 * "Read the next": asks the server for the next batch inside `range`, then reads it. Resolves to how many businesses
 * were added (0 when none are left), or an error message to show.
 */
export async function readMore(
  result: SearchResult,
  range: ReviewRange,
): Promise<{ added: number } | { error: string }> {
  const answer = await readNext(
    { business: result.business, city: result.city, searchId: result.id },
    range,
  ).catch(() => ({ error: "Reading more failed. Try again." }));
  if ("error" in answer) return answer;
  const key = wordsKey(result);
  if (answer.indexes.length > 0 && searches.get(key)?.result.id === result.id) {
    update(key, (t) => ({
      ...t,
      result: {
        ...t.result,
        wanted: [...wantedIndexes(t.result), ...answer.indexes],
      },
    }));
    queueUnread(key);
    pump();
  }
  return { added: answer.indexes.length };
}

/** Stops reading a deleted search. Reads already sent still finish on the server. */
export function forgetSearch(s: { business: string; city: string }) {
  const key = wordsKey(s);
  for (let i = jobs.length - 1; i >= 0; i--)
    if (jobs[i].key === key) jobs.splice(i, 1);
  searches.delete(key);
  emit();
}

/** Fired on window when the last business being read in this tab finishes. The account line then reads the balance. */
export const READS_DONE = "osl:reads-done";

/** True while this tab is reading businesses. A balance read then waits: it times out behind the review calls. */
export const readingNow = () => running > 0 || jobs.length > 0;

function pump() {
  while (running < AT_ONCE && jobs.length) {
    // The search on screen goes first, like a chat app answering the chat you are in.
    const next = jobs.findIndex((j) => j.key === viewing);
    const job = jobs.splice(next >= 0 ? next : 0, 1)[0];
    const t = searches.get(job.key);
    if (!t || t.result.id !== job.searchId) continue;
    running++;
    update(job.key, (s) => ({ ...s, reading: [...s.reading, job.kept.index] }));
    void read(job).finally(() => {
      running--;
      update(job.key, (s) => ({
        ...s,
        reading: s.reading.filter((i) => i !== job.kept.index),
      }));
      pump();
      if (!readingNow()) window.dispatchEvent(new Event(READS_DONE));
    });
  }
}

async function read(job: Job): Promise<void> {
  const t = searches.get(job.key);
  if (!t) return;
  const fail = () =>
    update(job.key, (s) => ({
      ...s,
      result: { ...s.result, failed: [...s.result.failed, job.kept.index] },
    }));
  let answer: PullAnswer;
  try {
    const response = await fetch("/api/pull", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // The server stops a context.dev call at 90 s. This covers a server that never answers.
      signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({
        business: t.result.business,
        city: t.result.city,
        searchId: job.searchId,
        index: job.kept.index,
      }),
    });
    if (!response.ok)
      throw new Error(
        `Reading business ${job.kept.index} failed with status ${response.status}`,
      );
    answer = (await response.json()) as PullAnswer;
  } catch {
    // Not read on this page. A reload tries it again.
    fail();
    return;
  }
  if (searches.get(job.key)?.result.id !== job.searchId) return;
  if ("retryAfter" in answer) {
    // Being read by another tab or server copy: wait, then ask again. The slot is free meanwhile.
    if (job.waits >= MAX_WAITS) return fail();
    setTimeout(() => {
      jobs.unshift({ ...job, waits: job.waits + 1 });
      pump();
    }, answer.retryAfter * 1000);
    return;
  }
  if ("gone" in answer) {
    // The search expired or ran again. The page showing it reloads. Elsewhere, it stops.
    for (let i = jobs.length - 1; i >= 0; i--)
      if (jobs[i].key === job.key) jobs.splice(i, 1);
    reloads.get(job.key)?.();
    return;
  }
  if ("lead" in answer) {
    update(job.key, (s) => ({
      ...s,
      result: {
        ...s.result,
        leads: [
          ...s.result.leads.filter((l) => l.index !== job.kept.index),
          answer.lead,
        ],
      },
    }));
  } else fail();
}

/**
 * The search this page shows, with every business read so far, and the ones being read now. Opening it starts its
 * reading, and leaving it does not stop it. `reload` runs when the search turns out to have expired or run again.
 */
export function useLiveSearch(
  initial: SearchResult,
  reload: () => void,
): { result: SearchResult; reading: number[] } {
  useVersion();
  const key = wordsKey(initial);
  useEffect(() => {
    track(initial);
    viewing = key;
    pump();
    reloads.set(key, reload);
    update(key, (t) => ({ ...t, unseen: false }));
    return () => {
      if (viewing === key) viewing = null;
      reloads.delete(key);
    };
  }, [initial, key, reload]);
  const t = searches.get(key);
  return t && t.result.id === initial.id
    ? { result: t.result, reading: t.reading }
    : { result: initial, reading: [] };
}

export type SearchStatus = {
  total: number;
  done: number;
  reading: boolean;
  waiting: boolean;
  unseen: boolean;
};

/** A search's reading status for the sidebar, or null when this tab is not reading it. */
export function useSearchStatus(s: {
  business: string;
  city: string;
}): SearchStatus | null {
  useVersion();
  const t = searches.get(wordsKey(s));
  if (!t) return null;
  const total = wantedIndexes(t.result).length;
  const pending = pendingBusinesses(t.result).length;
  return {
    total,
    done: total - pending,
    reading: t.reading.length > 0,
    waiting: pending > 0 && t.reading.length === 0,
    unseen: t.unseen,
  };
}
