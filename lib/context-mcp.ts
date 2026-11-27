/**
 * Scrape calls through context.dev's MCP server, for visitors who signed in with context.dev (CONTEXT_SIGN_IN=true).
 * The sign-in token works only there: the regular API answers it with 401 (tested 27 Nov 2026). The MCP server cuts
 * each response at about 80,000 characters ("the MCP client response limit", context.dev's get-batch-results tool), so
 * a reviews call returns roughly 65 reviews whatever the limit. `capped` tells the caller to expect that.
 * Same interface as the regular API client (lib/context.ts), so parsing and everything after it are unchanged.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { WebScrapeParams } from "context.dev/resources";
import type { ParsedOutput } from "./adapter";
import { SAVED_RESPONSES_DIR, savedResponseName, savingResponsesOn, type ScrapeApi } from "./context";
import { RetryLater } from "./queue";

export const MCP_URL = "https://mcp.context.dev/mcp";
/** A response at least this long was most likely cut by the server's limit. */
export const MCP_CUT_CHARS = 75_000;
const PROTOCOL = "2025-06-18";

/** The sign-in token was refused: it expired and could not be refreshed, or the visitor removed the connection. */
export class SignInExpired extends Error {}

type Fetch = typeof fetch;

/** One JSON-RPC exchange. The server answers as JSON or as a server-sent event stream. */
async function rpc(
  fetchFn: Fetch,
  token: string,
  session: { id: string | null },
  method: string,
  params: unknown,
  id: number | null,
  signal?: AbortSignal,
): Promise<{
  result?: Record<string, unknown>;
  error?: { message?: string };
  chars: number;
}> {
  const res = await fetchFn(MCP_URL, {
    method: "POST",
    signal,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "user-agent": "one-star-lead",
      ...(session.id ? { "mcp-session-id": session.id } : {}),
    },
    body: JSON.stringify(
      id === null
        ? { jsonrpc: "2.0", method, params }
        : { jsonrpc: "2.0", id, method, params },
    ),
  });
  session.id = res.headers.get("mcp-session-id") ?? session.id;
  if (res.status === 401 || res.status === 403)
    throw new SignInExpired(`context.dev MCP answered ${res.status}`);
  if (res.status === 429)
    throw new RetryLater(Number(res.headers.get("retry-after")) || 5);
  const raw = await res.text();
  if (id === null) return { chars: raw.length };
  if (!res.ok)
    throw new Error(
      `context.dev MCP ${method} failed with status ${res.status}`,
    );
  const message = res.headers.get("content-type")?.includes("event-stream")
    ? raw
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => JSON.parse(l.slice(5).trim()))
        .find((m) => m.id === id)
    : JSON.parse(raw);
  return { result: message?.result, error: message?.error, chars: raw.length };
}

/** The scrape tool's answer as the regular API gives it: `parsed` plus whether the server cut the response. */
export function readScrapeResult(result: Record<string, unknown> | undefined): {
  parsed: ParsedOutput;
  cut: boolean;
} {
  if (!result) throw new Error("context.dev MCP returned no result");
  const content =
    (result.content as { type: string; text?: string }[] | undefined) ?? [];
  const text = content.find((c) => c.type === "text")?.text ?? "";
  if (result.isError)
    throw new Error(`context.dev MCP scrape failed: ${text.slice(0, 200)}`);
  const body =
    (result.structuredContent as Record<string, unknown> | undefined) ??
    (text ? JSON.parse(text) : null);
  const raw = body?.parsed as (ParsedOutput & Record<string, unknown>) | undefined;
  if (!raw) throw new Error("context.dev MCP scrape returned no parsed data");
  const marker = body?._context_mcp as { truncated?: boolean } | undefined;
  return { parsed: asRegularParsed(raw), cut: marker?.truncated === true || text.length >= MCP_CUT_CHARS };
}

/** The text the MCP server puts in place of a field it shortened. */
const SHORTENED = "[truncated by Context MCP]";

/**
 * The MCP answer's `parsed` block in the regular API's shape, `{success, data}`, so lib/adapter.ts reads both alike.
 * Compact answers leave out `success`. A shortened answer also drops the `data` wrapper: a Maps search came back as
 * `parsed.results` with 40 of 173 businesses (27 Nov 2026). The last record kept can have fields replaced by
 * SHORTENED, so records with that text are dropped rather than shown with a broken link or address.
 */
function asRegularParsed(raw: ParsedOutput & Record<string, unknown>): ParsedOutput {
  if (raw.error_code || raw.success === false) return raw;
  const data = raw.data ?? (raw.success == null ? withoutKeys(raw, ["success", "type", "message"]) : null);
  if (!data) return raw;
  const clean = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.filter((item) => !JSON.stringify(item).includes(SHORTENED)) : value,
    ]),
  );
  return { ...raw, success: true, data: clean };
}

function withoutKeys(o: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
}

/**
 * Development only, with SAVE_RESPONSES=true: the raw MCP answer, saved once to tests/fixtures/local/ (git ignores it),
 * so the reader can be fixed offline without paying for the same call again.
 */
function saveRawAnswer(body: WebScrapeParams, result: unknown) {
  const path = join(SAVED_RESPONSES_DIR, `mcp-${savedResponseName(body)}`);
  try {
    if (existsSync(path)) return;
    mkdirSync(SAVED_RESPONSES_DIR, { recursive: true });
    writeFileSync(path, JSON.stringify({ savedAt: new Date().toISOString(), request: body, result }, null, 2));
    console.info(`Saved the raw MCP answer to ${path}.`);
  } catch (error) {
    console.error(`Could not save the raw MCP answer to ${path}.`, error);
  }
}

/** Field names of an MCP answer, two levels into its JSON text, with no values. For the development log. */
function describeShape(result: Record<string, unknown> | undefined): string {
  if (!result) return "no result";
  const keysOf = (v: unknown) => (v && typeof v === "object" ? Object.keys(v).join(",") : typeof v);
  const text = ((result.content as { type: string; text?: string }[] | undefined) ?? []).find((c) => c.type === "text")?.text ?? "";
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    return `result: ${keysOf(result)}; text is not JSON (${text.length} chars)`;
  }
  const parsed = body?.parsed as Record<string, unknown> | undefined;
  return [
    `result: ${keysOf(result)}`,
    `structuredContent: ${keysOf(result.structuredContent)}`,
    `text (${text.length} chars): ${keysOf(body)}`,
    `parsed: ${keysOf(parsed)}`,
    `parsed.data: ${keysOf(parsed?.data)}`,
    `_context_mcp: ${keysOf(body?._context_mcp)}`,
  ].join("; ");
}

/** A ScrapeApi for one signed-in visitor. Each call opens a session, then calls the `web-scrape` tool. */
export function createMcpScrapeApi(
  accessToken: string,
  fetchFn: Fetch = fetch,
  timeoutMs = 90_000,
): ScrapeApi {
  return {
    capped: true,
    async scrape(body: WebScrapeParams) {
      const signal = AbortSignal.timeout(timeoutMs);
      const session = { id: null as string | null };
      const init = await rpc(
        fetchFn,
        accessToken,
        session,
        "initialize",
        {
          protocolVersion: PROTOCOL,
          capabilities: {},
          clientInfo: { name: "one-star-lead", version: "1" },
        },
        1,
        signal,
      );
      if (init.error)
        throw new Error(
          `context.dev MCP initialize failed: ${init.error.message ?? "unknown"}`,
        );
      await rpc(
        fetchFn,
        accessToken,
        session,
        "notifications/initialized",
        {},
        null,
        signal,
      );
      const call = await rpc(
        fetchFn,
        accessToken,
        session,
        "tools/call",
        {
          name: "web-scrape",
          // Compact drops page formats this app never asks for. Parsed data is kept whole, up to the server's limit.
          arguments: { ...body, responseMode: "compact" },
        },
        2,
        signal,
      );
      if (call.error)
        throw new Error(
          `context.dev MCP scrape failed: ${call.error.message ?? "unknown"}`,
        );
      if (savingResponsesOn()) saveRawAnswer(body, call.result);
      const { parsed, cut } = readScrapeResult(call.result);
      if (process.env.NODE_ENV !== "production" && (parsed.success !== true || !parsed.data))
        console.info(`[one-star-lead] MCP scrape answer fields: ${describeShape(call.result)}`);
      return { parsed, cut };
    },
  };
}

/**
 * The signed-in visitor's remaining context.dev credits, from the MCP server's `get-usage` tool, which costs nothing.
 * Null when the balance cannot be read; the page then shows the account without a number.
 */
export async function fetchCredits(
  accessToken: string,
  fetchFn: Fetch = fetch,
): Promise<number | null> {
  try {
    const signal = AbortSignal.timeout(15_000);
    const session = { id: null as string | null };
    await rpc(
      fetchFn,
      accessToken,
      session,
      "initialize",
      {
        protocolVersion: PROTOCOL,
        capabilities: {},
        clientInfo: { name: "one-star-lead", version: "1" },
      },
      1,
      signal,
    );
    await rpc(
      fetchFn,
      accessToken,
      session,
      "notifications/initialized",
      {},
      null,
      signal,
    );
    const call = await rpc(
      fetchFn,
      accessToken,
      session,
      "tools/call",
      { name: "get-usage", arguments: {} },
      2,
      signal,
    );
    const result = call.result;
    if (!result || result.isError) {
      const said = ((result?.content as { type: string; text?: string }[] | undefined) ?? []).find((c) => c.type === "text")?.text;
      console.error(`[one-star-lead] context.dev balance read failed: ${call.error?.message ?? said?.slice(0, 200) ?? "no result"}`);
      return null;
    }
    const body =
      (result.structuredContent as Record<string, unknown> | undefined) ??
      JSON.parse(
        (
          (result.content as { type: string; text?: string }[] | undefined) ??
          []
        ).find((c) => c.type === "text")?.text ?? "null",
      );
    const credits = body?.credits_remaining;
    return typeof credits === "number" ? credits : null;
  } catch (error) {
    if (error instanceof SignInExpired) throw error;
    // The cause goes to the server log. A busy account (429) is the likely one while a search runs: unverified.
    console.error("[one-star-lead] context.dev balance read failed", error instanceof RetryLater ? `busy, retry after ${error.seconds} s` : error);
    return null;
  }
}
