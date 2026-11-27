/**
 * Signs the visitor out of context.dev in this browser (CONTEXT_SIGN_IN=true only): deletes the encrypted cookie. To
 * revoke the access itself, the visitor removes the connection in their context.dev dashboard.
 */
import { NextResponse } from "next/server";
import { sameOrigin, SESSION_COOKIE, signInOn } from "@/lib/context-sign-in";

export async function POST(request: Request) {
  if (!signInOn()) return new NextResponse(null, { status: 404 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
