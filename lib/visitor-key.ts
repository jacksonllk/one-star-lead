/**
 * The visitor's own context.dev key, kept only in an encrypted, HTTP-only session cookie (spec section 9).
 * The server never saves, logs or forwards it. AES-256-GCM with a key derived from SESSION_SECRET.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const KEY_COOKIE = "osl_key";

/** Session cookie: no maxAge, so it ends when the browser session ends. */
export function keyCookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
}

function cipherKey(secret: string): Buffer {
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return createHash("sha256").update(secret).digest();
}

/** Checks the shape of a pasted key before it is saved. The first search shows whether context.dev accepts it. */
export function cleanPastedKey(input: string): string | null {
  const key = input.trim();
  if (key.length < 16 || key.length > 200 || /\s/.test(key)) return null;
  return key;
}

export function sealKey(apiKey: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(secret), iv);
  const body = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** The key, or null when the cookie is missing, tampered with or sealed with another secret. */
export function openKey(sealed: string | undefined, secret: string): string | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", cipherKey(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
