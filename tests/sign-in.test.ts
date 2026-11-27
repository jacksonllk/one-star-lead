// "Sign in with context.dev" mode: the cookie, the sign-in address, token refresh, the MCP client and the two-call review fetch.
// No live calls: every request goes to a fake fetch.
import { describe, expect, it } from "vitest";
import { pullReviews, type ScrapeApi } from "@/lib/context";
import { createMcpScrapeApi, MCP_CUT_CHARS, readScrapeResult, SignInExpired } from "@/lib/context-mcp";
import {
  freshSession,
  ownerFromToken,
  safeReturnTo,
  sameOrigin,
  seal,
  signInOn,
  startSignIn,
  unseal,
  type Session,
} from "@/lib/context-sign-in";
import type { Business } from "@/lib/types";

const SECRET = "x".repeat(40);
const session: Session = { access: "a-token", refresh: "r-token", expiresAt: 10_000_000, clientId: "ctxc_test", owner: "o1" };

describe("sign-in mode", () => {
  it("is off unless CONTEXT_SIGN_IN is true", () => {
    expect(signInOn({})).toBe(false);
    expect(signInOn({ CONTEXT_SIGN_IN: "true" })).toBe(true);
  });

  it("seals the session so only this server can read it, and rejects a tampered cookie", () => {
    const sealed = seal(session, SECRET);
    expect(sealed).not.toContain("a-token");
    expect(unseal<Session>(sealed, SECRET)).toEqual(session);
    expect(unseal<Session>(sealed, "y".repeat(40))).toBeNull();
    expect(unseal<Session>(sealed.slice(0, -2) + "AA", SECRET)).toBeNull();
  });

  it("files searches under the account in the token, the same in any browser", () => {
    const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
    const a = ownerFromToken(jwt({ sub: "user_1", org_id: "org_1" }));
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(ownerFromToken(jwt({ sub: "user_1", org_id: "org_1", iat: 5 }))).toBe(a);
    expect(ownerFromToken(jwt({ sub: "user_2", org_id: "org_1" }))).not.toBe(a);
    expect(ownerFromToken("not-a-jwt")).toMatch(/^[0-9a-f]{32}$/);
    expect(ownerFromToken("not-a-jwt")).not.toBe(ownerFromToken("not-a-jwt"));
  });

  it("keeps the owner when a token is refreshed", async () => {
    const fake = (async () => Response.json({ access_token: "new", expires_in: 3600 })) as typeof fetch;
    expect((await freshSession(session, fake, 9_999_000))?.session.owner).toBe("o1");
  });

  it("only returns to a page on this site", () => {
    expect(safeReturnTo("/search/plumbers/Austin")).toBe("/search/plumbers/Austin");
    expect(safeReturnTo("https://evil.example")).toBe("/");
    expect(safeReturnTo("//evil.example")).toBe("/");
    expect(safeReturnTo(null)).toBe("/");
  });

  it("builds the sign-in address with PKCE, read-only scope and the MCP resource", () => {
    const { url, flow } = startSignIn("ctxc_test", "https://demo.example/api/auth/callback", "/");
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("https://mcp.context.dev/authorize");
    expect(u.searchParams.get("scope")).toBe("api.read");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("state")).toBe(flow.state);
    expect(u.searchParams.get("resource")).toBe("https://mcp.context.dev");
    expect(url).not.toContain(flow.verifier);
  });

  it("keeps a token with time left, and refreshes one about to expire", async () => {
    expect(await freshSession(session, fetch, 1_000)).toEqual({ session, changed: false });
    const fake = (async () => Response.json({ access_token: "new", expires_in: 3600 })) as typeof fetch;
    const fresh = await freshSession(session, fake, 9_999_000);
    expect(fresh?.changed).toBe(true);
    expect(fresh?.session.access).toBe("new");
    expect(fresh?.session.refresh).toBe("r-token");
    const refused = (async () => new Response("{}", { status: 400 })) as typeof fetch;
    expect(await freshSession(session, refused, 9_999_000)).toBeNull();
  });

  it("accepts a request only from this site", () => {
    const from = (origin: string | null) =>
      new Request("https://demo.example/api/pull", { method: "POST", headers: origin ? { origin } : {} });
    expect(sameOrigin(from("https://demo.example"))).toBe(true);
    expect(sameOrigin(from("https://evil.example"))).toBe(false);
    expect(sameOrigin(from(null))).toBe(false);
  });
});

describe("MCP scrape client", () => {
  const toolResult = (parsed: unknown, pad = 0) => ({
    content: [{ type: "text", text: JSON.stringify({ parsed, pad: "p".repeat(pad) }) }],
  });

  it("reads parsed data and notices a response cut at the server's limit", () => {
    const small = readScrapeResult(toolResult({ type: "google-maps-reviews", data: { reviews: [] } }));
    expect(small.cut).toBe(false);
    const big = readScrapeResult(toolResult({ data: {} }, MCP_CUT_CHARS));
    expect(big.cut).toBe(true);
    expect(() => readScrapeResult({ isError: true, content: [{ type: "text", text: "boom" }] })).toThrow(/boom/);
    // Compact responses leave out `success`: data with no error counts as a success, as on the regular API.
    expect(readScrapeResult(toolResult({ type: "google-maps", data: { results: [] } })).parsed.success).toBe(true);
    expect(readScrapeResult(toolResult({ type: "google-maps", success: false, error_code: "X" })).parsed.success).toBe(false);
  });

  it("reads a shortened answer, whose list has no data wrapper, and drops the record with shortened fields", () => {
    const whole = { place_id: "p1", name: "Example Plumbing", google_reviews_url: "https://search.google.com/local/reviews?placeid=p1" };
    const shortened = { place_id: "p2", name: "Sample Drains", google_reviews_url: "[truncated by Context MCP]" };
    const result = {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            parsed: { results: [whole, shortened] },
            _context_mcp: { truncated: true, original_chars: 300000, truncated_fields: ["parsed.results"] },
          }),
        },
      ],
    };
    const { parsed, cut } = readScrapeResult(result);
    expect(cut).toBe(true);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ results: [whole] });
  });

  it("opens a session, calls web-scrape in compact mode, and reads an event-stream answer", async () => {
    const calls: { method: string; args?: unknown }[] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      const msg = JSON.parse(String(init.body));
      calls.push({ method: msg.method, args: msg.params?.arguments });
      if (msg.method === "initialize") return Response.json({ jsonrpc: "2.0", id: msg.id, result: {} }, { headers: { "mcp-session-id": "s1" } });
      if (!("id" in msg)) return new Response(null, { status: 202 });
      const result = toolResult({ type: "google-maps", data: { results: [] } });
      return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result })}\n\n`, {
        headers: { "content-type": "text/event-stream" },
      });
    }) as unknown as typeof fetch;
    const api = createMcpScrapeApi("tok", fake);
    expect(api.capped).toBe(true);
    const out = await api.scrape({ url: "https://www.google.com/maps/search/x/", formats: { parse: true } });
    expect(out.parsed).toEqual({ type: "google-maps", data: { results: [] }, success: true });
    expect(calls.map((c) => c.method)).toEqual(["initialize", "notifications/initialized", "tools/call"]);
    expect(calls[2].args).toMatchObject({ responseMode: "compact" });
  });

  it("reports a refused token as an ended sign-in", async () => {
    const refused = (async () => new Response("{}", { status: 401 })) as typeof fetch;
    await expect(createMcpScrapeApi("tok", refused).scrape({ url: "https://x.example", formats: { parse: true } })).rejects.toBeInstanceOf(SignInExpired);
  });
});

describe("reviews on a capped connection", () => {
  const business = { reviewsUrl: "https://search.google.com/local/reviews?placeid=x" } as Business;
  const review = (id: string, rating: number, day: string) => ({ id, rating, isoDate: `${day}T00:00:00Z`, snippet: "text" });
  const parsedReviews = (list: unknown[]) => ({ type: "google-maps-reviews", success: true, data: { reviews: list } });

  function fakeApi(capped: boolean, cut: boolean) {
    const sorts: string[] = [];
    const api: ScrapeApi = {
      capped,
      async scrape(body) {
        const sort = (body.parseParams as { sort: string }).sort;
        sorts.push(sort);
        return sort === "newest"
          ? { parsed: parsedReviews([review("n1", 5, "2026-11-20"), review("n2", 1, "2026-10-01")]) as never, cut }
          : { parsed: parsedReviews([review("n2", 1, "2026-10-01"), review("old", 1, "2025-03-01")]) as never };
      },
    };
    return { api, sorts };
  }

  it("adds the lowest-rated reviews only when the newest were cut, and keeps coverage from the newest", async () => {
    const { api, sorts } = fakeApi(true, true);
    const { reviews, coveredSince } = await pullReviews(api, business, 1000);
    expect(sorts).toEqual(["newest", "lowest"]);
    expect(reviews.map((r) => r.id)).toEqual(["n1", "n2", "old"]);
    expect(coveredSince).toBe("2026-10-01T00:00:00Z");
  });

  it("makes one call when nothing was cut", async () => {
    const { api, sorts } = fakeApi(true, false);
    const { coveredSince } = await pullReviews(api, business, 1000);
    expect(sorts).toEqual(["newest"]);
    expect(coveredSince).toBeNull();
  });

  it("makes one call on the regular API", async () => {
    const { api, sorts } = fakeApi(false, false);
    await pullReviews(api, business, 1000);
    expect(sorts).toEqual(["newest"]);
  });
});
