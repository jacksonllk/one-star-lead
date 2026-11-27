/**
 * Where context.dev sends the visitor back after sign-in (CONTEXT_SIGN_IN=true only). Checks the state, swaps the code
 * for tokens and keeps them in the encrypted cookie, then returns to the page the sign-in started from.
 */
import { NextResponse, type NextRequest } from "next/server";
import {
  cookieOptions,
  finishSignIn,
  FLOW_COOKIE,
  seal,
  secret,
  SESSION_COOKIE,
  SESSION_SECONDS,
  signInOn,
  unseal,
  type Flow,
} from "@/lib/context-sign-in";
import { OWNER_COOKIE } from "@/lib/owner";

/** The browser keeps its owner ID for a year, through sign-outs, so its searches come back on the next sign-in. */
const OWNER_SECONDS = 365 * 24 * 60 * 60;

export async function GET(request: NextRequest) {
  if (!signInOn()) return new NextResponse(null, { status: 404 });
  const key = secret();
  const flow = unseal<Flow>(request.cookies.get(FLOW_COOKIE)?.value, key);
  const code = request.nextUrl.searchParams.get("code");
  const failed = (why: string) => {
    console.error(`[one-star-lead] context.dev sign-in failed: ${why}`);
    const response = NextResponse.redirect(
      new URL(`${flow?.returnTo ?? "/"}?signin=failed`, request.url),
    );
    response.cookies.delete(FLOW_COOKIE);
    return response;
  };
  if (!flow || flow.state !== request.nextUrl.searchParams.get("state"))
    return failed("the state did not match");
  if (!code)
    return failed(request.nextUrl.searchParams.get("error") ?? "no code");
  try {
    const signedIn = await finishSignIn(flow, code);
    // The token names no account, so the searches stay with this browser: reuse its owner ID, or start one.
    const kept = request.cookies.get(OWNER_COOKIE)?.value;
    const owner = kept && /^[0-9a-f]{32}$/.test(kept) ? kept : signedIn.owner;
    const session = { ...signedIn, owner };
    const response = NextResponse.redirect(new URL(flow.returnTo, request.url));
    const secure = request.nextUrl.protocol === "https:";
    response.cookies.set(
      SESSION_COOKIE,
      seal(session, key),
      cookieOptions(secure, SESSION_SECONDS),
    );
    response.cookies.set(
      OWNER_COOKIE,
      owner,
      cookieOptions(secure, OWNER_SECONDS),
    );
    response.cookies.delete(FLOW_COOKIE);
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    return failed(
      error instanceof Error ? error.message : "the token request failed",
    );
  }
}
