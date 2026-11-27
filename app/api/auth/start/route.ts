/**
 * Starts "Sign in with context.dev" (CONTEXT_SIGN_IN=true only): registers this site once, then sends the visitor to
 * context.dev to sign in or sign up and approve read access. `returnTo` is the page to come back to.
 */
import { NextResponse, type NextRequest } from "next/server";
import {
  clientIdFor,
  cookieOptions,
  FLOW_COOKIE,
  FLOW_SECONDS,
  safeReturnTo,
  seal,
  secret,
  signInOn,
  startSignIn,
} from "@/lib/context-sign-in";
import { getStore } from "@/lib/store";

export async function GET(request: NextRequest) {
  if (!signInOn()) return new NextResponse(null, { status: 404 });
  const redirect = `${request.nextUrl.origin}/api/auth/callback`;
  try {
    const clientId = await clientIdFor(redirect, getStore().store);
    const { url, flow } = startSignIn(
      clientId,
      redirect,
      safeReturnTo(request.nextUrl.searchParams.get("returnTo")),
    );
    const response = NextResponse.redirect(url);
    response.cookies.set(
      FLOW_COOKIE,
      seal(flow, secret()),
      cookieOptions(request.nextUrl.protocol === "https:", FLOW_SECONDS),
    );
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    // The cause goes to the server log for the developer. The visitor sees only that sign-in could not start.
    console.error("[one-star-lead] context.dev sign-in could not start", error);
    return NextResponse.redirect(new URL("/?signin=failed", request.url));
  }
}
