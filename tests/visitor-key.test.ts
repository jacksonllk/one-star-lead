// Acceptance test 6, cookie half: the visitor's key is sealed, never readable without the secret, and never in the cookie text.
import { describe, expect, it } from "vitest";
import { cleanPastedKey, keyCookieOptions, openKey, sealKey } from "@/lib/visitor-key";

const SECRET = "a-test-session-secret-that-is-long-enough-0123";
const KEY = "synthetic_test_key_0123456789abcdef"; // gitleaks:allow (made-up test key)

describe("visitor key cookie (test 6)", () => {
  it("opens what it sealed", () => {
    expect(openKey(sealKey(KEY, SECRET), SECRET)).toBe(KEY);
  });

  it("never contains the key in readable form", () => {
    const sealed = sealKey(KEY, SECRET);
    expect(sealed).not.toContain(KEY);
    expect(Buffer.from(sealed, "base64url").toString("latin1")).not.toContain(KEY);
  });

  it("seals the same key differently each time", () => {
    expect(sealKey(KEY, SECRET)).not.toBe(sealKey(KEY, SECRET));
  });

  it("rejects a tampered cookie, another secret, and a missing cookie", () => {
    const sealed = sealKey(KEY, SECRET);
    const tampered = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
    expect(openKey(tampered, SECRET)).toBeNull();
    expect(openKey(sealed, SECRET + "x")).toBeNull();
    expect(openKey(undefined, SECRET)).toBeNull();
    expect(openKey("short", SECRET)).toBeNull();
  });

  it("refuses a short session secret", () => {
    expect(() => sealKey(KEY, "short")).toThrow(/SESSION_SECRET/);
  });

  it("is an HTTP-only session cookie", () => {
    const options = keyCookieOptions(true);
    expect(options.httpOnly).toBe(true);
    expect(options).not.toHaveProperty("maxAge");
    expect(options).not.toHaveProperty("expires");
  });

  it("trims a pasted key and refuses one with spaces or the wrong length", () => {
    expect(cleanPastedKey(`  ${KEY}\n`)).toBe(KEY);
    expect(cleanPastedKey("two words key here 123")).toBeNull();
    expect(cleanPastedKey("short")).toBeNull();
    expect(cleanPastedKey("x".repeat(201))).toBeNull();
  });
});
