/**
 * The sidebar's list of searches, like a chat app's history: one list per owner (lib/owner.ts), saved in the store.
 * Pinned searches sit in their own group at the top. Everything else is newest first. Each search has a name the
 * owner can change. No server code here: the sidebar uses the same rules in the browser to update at once.
 */
import { sameSearch } from "./search-words";

export type SearchEntry = {
  /** As the owner typed them. */
  business: string;
  city: string;
  /** The owner's own name for the search, or null for the default ("Plumbers in Austin, TX"). */
  title: string | null;
  pinned: boolean;
  /** When it was last searched or refreshed. */
  createdAt: string;
  /** Set by Delete. The search hides at once. Its data goes UNDO_SECONDS later, so Undo can bring it back. */
  deletedAt: string | null;
  /** When the store deletes the search (lib/owner.ts, expiresAt). Missing or null: kept until deleted. */
  expiresAt?: string | null;
};

/** True once the search behind this entry has been deleted by the store. */
export const expired = (e: SearchEntry, now = new Date()) => !!e.expiresAt && Date.parse(e.expiresAt) <= now.getTime();

/** Days a signed-in visitor's search is kept (CONTEXT_SIGN_IN=true). Here so the sidebar can say it. */
export const SIGN_IN_KEEP_DAYS = 30;

/** The search boxes take 80 characters, and so does a name. */
export const TITLE_MAX = 80;

/** How long a deleted search can be brought back with Undo. Its data is removed on a later change after this. */
export const UNDO_SECONDS = 60;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The name the sidebar and the top bar show. */
export function entryTitle(e: Pick<SearchEntry, "business" | "city" | "title">): string {
  return e.title ?? `${capitalize(e.business.trim())} in ${e.city.trim()}`;
}

const newestFirst = (a: SearchEntry, b: SearchEntry) => b.createdAt.localeCompare(a.createdAt);

/** The list as the sidebar shows it: pinned first, then the rest, each newest first. Deleted searches are left out. */
export function visibleEntries(list: SearchEntry[], now = new Date()): { pinned: SearchEntry[]; others: SearchEntry[] } {
  const live = list.filter((e) => !e.deletedAt && !expired(e, now)).sort(newestFirst);
  return { pinned: live.filter((e) => e.pinned), others: live.filter((e) => !e.pinned) };
}

type Target = { business: string; city: string };
const change = (list: SearchEntry[], target: Target, edit: (e: SearchEntry) => SearchEntry) =>
  list.map((e) => (sameSearch(e, target) ? edit(e) : e));

/**
 * Adds a search, or moves it to the top when the same search (in any wording) is listed. A listed search keeps its
 * name and pin. A deleted one comes back as new.
 */
export function addEntry(
  list: SearchEntry[],
  search: Target & { createdAt: string; expiresAt?: string | null },
): SearchEntry[] {
  const existing = list.find((e) => sameSearch(e, search));
  const fresh: SearchEntry = {
    business: search.business.slice(0, TITLE_MAX),
    city: search.city.slice(0, TITLE_MAX),
    title: existing && !existing.deletedAt ? existing.title : null,
    pinned: existing && !existing.deletedAt ? existing.pinned : false,
    createdAt: search.createdAt,
    deletedAt: null,
    expiresAt: search.expiresAt ?? null,
  };
  return [fresh, ...list.filter((e) => !sameSearch(e, search))];
}

/** Renames a search. An empty name goes back to the default. */
export function renameEntry(list: SearchEntry[], target: Target, title: string): SearchEntry[] {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);
  return change(list, target, (e) => ({ ...e, title: clean === "" || clean === entryTitle({ ...e, title: null }) ? null : clean }));
}

export function pinEntry(list: SearchEntry[], target: Target, pinned: boolean): SearchEntry[] {
  return change(list, target, (e) => ({ ...e, pinned }));
}

export function deleteEntry(list: SearchEntry[], target: Target, now: Date): SearchEntry[] {
  return change(list, target, (e) => ({ ...e, deletedAt: now.toISOString() }));
}

export function restoreEntry(list: SearchEntry[], target: Target): SearchEntry[] {
  return change(list, target, (e) => ({ ...e, deletedAt: null }));
}

/** Splits off searches deleted more than UNDO_SECONDS ago: their data can now be removed for good. */
export function dueForRemoval(list: SearchEntry[], now: Date): { keep: SearchEntry[]; remove: SearchEntry[] } {
  const due = (e: SearchEntry) => !!e.deletedAt && now.getTime() - Date.parse(e.deletedAt) > UNDO_SECONDS * 1000;
  return { keep: list.filter((e) => !due(e)), remove: list.filter(due) };
}

const isEntry = (v: unknown): v is SearchEntry => {
  const e = v as SearchEntry;
  return (
    typeof v === "object" &&
    v !== null &&
    typeof e.business === "string" &&
    typeof e.city === "string" &&
    typeof e.createdAt === "string" &&
    (e.title === null || typeof e.title === "string") &&
    typeof e.pinned === "boolean" &&
    (e.deletedAt === null || typeof e.deletedAt === "string") &&
    (e.expiresAt === undefined || e.expiresAt === null || typeof e.expiresAt === "string")
  );
};

/** The list as saved. Anything damaged is dropped, never an error. */
export function parseEntries(value: unknown): SearchEntry[] {
  return Array.isArray(value) ? value.filter(isEntry) : [];
}
