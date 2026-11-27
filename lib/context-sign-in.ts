/**
 * "Sign in with context.dev" for a public copy (CONTEXT_SIGN_IN=true): each visitor signs in or signs up at
 * context.dev and approves read access, and their searches run on their own account and credits. Off by default:
 * a self-hosted copy uses its own key (CONTEXT_DEV_API_KEY) and never shows these screens.
 *
 * It uses the OAuth server of context.dev's MCP server (authorization code with PKCE, dynamic client registration),
 * the only context.dev sign-in open to any app (27 Nov 2026). Its token works on the MCP server only, so signed-in
 * searches go through lib/context-mcp.ts. No API key changes hands: the visitor grants a read-only token they can
 * revoke at context.dev.
 *
 * The tokens live only in an encrypted, HTTP-only cookie (AES-256-GCM with SESSION_SECRET). Nothing is stored on the
 * server and nothing is logged.
 */
import { createHash, randomBytes } from "node:crypto";
import { openKey, sealKey } from "./visitor-key";
import type { Store } from "./store/types";

export const AUTH_SERVER = "https://mcp.context.dev";
const AUTHORIZE = `${AUTH_SERVER}/authorize`;
const TOKEN = `${AUTH_SERVER}/token`;
const REGISTER = `${AUTH_SERVER}/register`;
const SCOPE = "api.read";

/** The tokens' cookie. Lax, because the sign-in returns from context.dev with a top-level navigation. */
export const SESSION_COOKIE = "osl_ctx";
/** The state and PKCE verifier of one sign-in, for 10 minutes. */
export const FLOW_COOKIE = "osl_flow";
export const FLOW_SECONDS = 600;
/** How long a sign-in lasts in this browser. Each refresh writes the cookie again. */
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

type Env = Record<string, string | undefined>;

export function signInOn(env: Env = process.env): boolean {
  return env.CONTEXT_SIGN_IN === "true";
}

/**
 * True while signed-in searches read through context.dev's MCP server, which cuts each answer short (lib/context-mcp.ts):
 * about 40 businesses per search and under 100 reviews per call. The one switch for everything the demo does about it:
 * the periods offered (3 and 6 months), the demo line under a results title and the note on a busy business. The second,
 * lowest-rated reviews call follows the client's own `capped` flag instead.
 *
 * Every sign-in goes through the MCP server today, so this is the same as signInOn(). When context.dev registers a
 * client for their main OAuth, whose token works on the regular API, sign-in moves there and this returns false.
 */
export function readsLimited(env: Env = process.env): boolean {
  return signInOn(env);
}

export function secret(env: Env = process.env): string {
  const s = env.SESSION_SECRET ?? "";
  if (s.length < 32)
    throw new Error(
      "SESSION_SECRET must be at least 32 characters for CONTEXT_SIGN_IN",
    );
  return s;
}

export const cookieOptions = (secure: boolean, maxAge: number) => ({
  httpOnly: true,
  secure,
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** `owner` files the visitor's searches under their context.dev account (ownerFromToken). */
export type Session = {
  access: string;
  refresh: string | null;
  expiresAt: number;
  clientId: string;
  owner: string;
};
export type Flow = {
  state: string;
  verifier: string;
  returnTo: string;
  clientId: string;
  redirect: string;
};

export const seal = (value: Session | Flow, key: string) =>
  sealKey(JSON.stringify(value), key);
export function unseal<T>(sealed: string | undefined, key: string): T | null {
  const text = openKey(sealed, key);
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Only a path on this site, so the sign-in can never send a visitor elsewhere. */
export function safeReturnTo(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

/**
 * The app's client ID for this callback address, registered once with context.dev and kept in the store. Registration
 * is open and needs no approval (dynamic client registration).
 */
export async function clientIdFor(
  redirect: string,
  store: Store | null,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const key = `signin:client:${redirect}`;
  const saved = store ? await store.get<string>(key) : null;
  if (saved) return saved;
  const res = await fetchFn(REGISTER, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "one-star-lead",
    },
    body: JSON.stringify({
      client_name: "One Star Lead",
      redirect_uris: [redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { client_id?: string };
  if (!res.ok || !body.client_id)
    throw new Error(
      `context.dev sign-in registration failed with status ${res.status}`,
    );
  if (store) await store.set(key, body.client_id);
  return body.client_id;
}

/** The address that starts the sign-in at context.dev, and the flow to keep in its cookie. */
export function startSignIn(
  clientId: string,
  redirect: string,
  returnTo: string,
): { url: string; flow: Flow } {
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(16).toString("base64url");
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    scope: SCOPE,
    state,
    resource: AUTH_SERVER,
  }).toString();
  return {
    url: url.toString(),
    flow: { state, verifier, returnTo, clientId, redirect },
  };
}

type TokenAnswer = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
};

/**
 * The ID the visitor's searches are filed under, when the token names an account: a hash of its `sub` and
 * organisation claims, the same in any browser. context.dev's MCP tokens are opaque and the sign-in answer carries no
 * account ID (checked 27 Nov 2026), so in practice the callback keeps the browser's own owner ID instead
 * (OWNER_COOKIE), which survives sign-out: signing in again on the same browser brings the same searches back.
 */
export function ownerFromToken(token: string): string {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    const who = [
      payload.sub,
      payload.org_id ?? payload.org ?? payload.organization_id,
    ].filter((v) => typeof v === "string" && v);
    if (who.length > 0)
      return createHash("sha256")
        .update(`context.dev:${who.join(":")}`)
        .digest("hex")
        .slice(0, 32);
  } catch {
    // Not a JWT: fall through to a random owner.
  }
  return randomBytes(16).toString("hex");
}

function toSession(
  t: TokenAnswer,
  clientId: string,
  previous: Pick<Session, "refresh" | "owner"> | null,
  now: number,
): Session {
  if (!t.access_token)
    throw new Error("context.dev sign-in returned no access token");
  return {
    access: t.access_token,
    refresh: t.refresh_token ?? previous?.refresh ?? null,
    expiresAt: now + (t.expires_in ?? 3600) * 1000,
    clientId,
    owner: previous?.owner ?? ownerFromToken(t.access_token),
  };
}

async function tokenCall(
  params: Record<string, string>,
  fetchFn: typeof fetch,
): Promise<TokenAnswer> {
  const res = await fetchFn(TOKEN, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "one-star-lead",
    },
    body: new URLSearchParams({ ...params, resource: AUTH_SERVER }),
  });
  const body = (await res.json().catch(() => ({}))) as TokenAnswer;
  if (!res.ok)
    throw new Error(
      `context.dev sign-in token request failed with status ${res.status}`,
    );
  return body;
}

/** Swaps the code from the callback for tokens. */
export async function finishSignIn(
  flow: Flow,
  code: string,
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
): Promise<Session> {
  const t = await tokenCall(
    {
      grant_type: "authorization_code",
      code,
      redirect_uri: flow.redirect,
      client_id: flow.clientId,
      code_verifier: flow.verifier,
    },
    fetchFn,
  );
  return toSession(t, flow.clientId, null, now);
}

/** A session whose access token is still good for a minute, refreshing it first when it is not. Null when it cannot be refreshed. */
export async function freshSession(
  session: Session,
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
): Promise<{ session: Session; changed: boolean } | null> {
  if (session.expiresAt - 60_000 > now) return { session, changed: false };
  if (!session.refresh) return null;
  try {
    const t = await tokenCall(
      {
        grant_type: "refresh_token",
        refresh_token: session.refresh,
        client_id: session.clientId,
      },
      fetchFn,
    );
    return {
      session: toSession(t, session.clientId, session, now),
      changed: true,
    };
  } catch {
    return null;
  }
}

/**
 * True when a request that changes something comes from this site: its Origin, or failing that its Referer, has this
 * site's host. Blocks another site from making a signed-in visitor's browser run searches.
 */
export function sameOrigin(request: Request): boolean {
  const host = new URL(request.url).host;
  const from = request.headers.get("origin") ?? request.headers.get("referer");
  if (!from) return false;
  try {
    return new URL(from).host === host;
  } catch {
    return false;
  }
}
