/**
 * Whose searches these are. A self-hosted copy has one owner, so every search is "local" and kept until deleted.
 * A public demo (PUBLIC_DEMO=true) gives each visitor a random ID in their own cookie, so visitors never see each
 * other's searches, and keeps their searches for a day only. No accounts either way.
 */
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const OWNER_COOKIE = "osl_owner";
const LOCAL = "local";
const DAY = 24 * 60 * 60;

export function publicDemo(env: Record<string, string | undefined> = process.env): boolean {
  return env.PUBLIC_DEMO === "true";
}

/** How long saved searches and their businesses are kept: until deleted on a self-hosted copy, a day on a public demo. */
export function keepFor(env: Record<string, string | undefined> = process.env): { ttlSeconds?: number } {
  return publicDemo(env) ? { ttlSeconds: DAY } : {};
}

/** How long a business read by one search is reused by another search of the same owner. */
export const SHARE_READS_SECONDS = 7 * DAY;

const validId = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);

/** The owner of this request's searches, or null for a demo visitor who has not searched yet. Pages only read it. */
export async function currentOwner(): Promise<string | null> {
  if (!publicDemo()) return LOCAL;
  return validId((await cookies()).get(OWNER_COOKIE)?.value);
}

/** The owner, giving a demo visitor an ID on their first search. Only for server actions and routes, which can set cookies. */
export async function ownerForWrite(): Promise<string> {
  if (!publicDemo()) return LOCAL;
  const jar = await cookies();
  const existing = validId(jar.get(OWNER_COOKIE)?.value);
  if (existing) return existing;
  const id = randomUUID();
  jar.set(OWNER_COOKIE, id, { path: "/", maxAge: DAY, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return id;
}
