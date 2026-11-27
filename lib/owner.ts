/**
 * Whose searches these are. A self-hosted copy has one owner, so every search is "local" and kept until deleted.
 * With CONTEXT_SIGN_IN=true, the owner is the ID in the sign-in cookie. context.dev's token names no account, so that ID
 * is the browser's own (OWNER_COOKIE), kept across sign-out and sign-in. A visitor who has not signed in has none: they
 * see no searches until they sign in. Otherwise a public demo (PUBLIC_DEMO=true)
 * gives each visitor a random ID in their own cookie, so visitors never see each other's searches.
 *
 * How long searches are kept (keepDays): until deleted on a self-hosted copy, 30 days with sign-in (the host's database
 * holds Google review text for visitors who may never come back), a day on a public demo.
 */
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { secret, SESSION_COOKIE, signInOn, unseal, type Session } from "./context-sign-in";
import { SIGN_IN_KEEP_DAYS } from "./recent";

/** Sign-in mode: a write was attempted by a visitor who has not signed in. */
export class NotSignedIn extends Error {}

export const OWNER_COOKIE = "osl_owner";
const LOCAL = "local";
const DAY = 24 * 60 * 60;

export function publicDemo(env: Record<string, string | undefined> = process.env): boolean {
  return env.PUBLIC_DEMO === "true";
}

/** Days a saved search is kept, or null for until deleted (a self-hosted copy). */
export function keepDays(env: Record<string, string | undefined> = process.env): number | null {
  if (signInOn(env)) return SIGN_IN_KEEP_DAYS;
  if (publicDemo(env)) return 1;
  return null;
}

/**
 * When a search that ran at `ranAt` is deleted, or null when it is kept until deleted. Counted from the run, so the
 * search, its businesses and its sidebar entry all go at the same moment. A business that expired before its search
 * would look unread, and the page would check it again on the visitor's credits without a click.
 */
export function expiresAt(ranAt: string, env: Record<string, string | undefined> = process.env): string | null {
  const days = keepDays(env);
  const start = Date.parse(ranAt);
  if (days === null || !Number.isFinite(start)) return null;
  return new Date(start + days * DAY * 1000).toISOString();
}

/** The store expiry for data of a search that ran at `ranAt` (now when left out). Never under a minute. */
export function keepFor(
  ranAt?: string,
  env: Record<string, string | undefined> = process.env,
  now = Date.now(),
): { ttlSeconds?: number } {
  const end = expiresAt(ranAt ?? new Date(now).toISOString(), env);
  return end === null ? {} : { ttlSeconds: Math.max(60, Math.ceil((Date.parse(end) - now) / 1000)) };
}

/** How long a business read by one search is reused by another search of the same owner. */
export const SHARE_READS_SECONDS = 7 * DAY;

const validId = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);

/** The signed-in visitor's account owner, or null when they have not signed in. */
async function signedInOwner(): Promise<string | null> {
  const session = unseal<Session>((await cookies()).get(SESSION_COOKIE)?.value, secret());
  return session?.owner ?? null;
}

/**
 * The owner of this request's searches, or null for a visitor who has not signed in (sign-in mode) or not searched
 * yet (a demo). Pages only read it.
 */
export async function currentOwner(): Promise<string | null> {
  if (signInOn()) return signedInOwner();
  if (!publicDemo()) return LOCAL;
  return validId((await cookies()).get(OWNER_COOKIE)?.value);
}

/** The owner, giving a demo visitor an ID on their first search. Only for server actions and routes, which can set cookies. */
export async function ownerForWrite(): Promise<string> {
  if (signInOn()) {
    const owner = await signedInOwner();
    if (!owner) throw new NotSignedIn();
    return owner;
  }
  if (!publicDemo()) return LOCAL;
  const jar = await cookies();
  const existing = validId(jar.get(OWNER_COOKIE)?.value);
  if (existing) return existing;
  const id = randomUUID();
  jar.set(OWNER_COOKIE, id, { path: "/", maxAge: DAY, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return id;
}
