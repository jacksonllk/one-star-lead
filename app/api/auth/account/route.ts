/**
 * The visitor's sign-in state and remaining context.dev credits, for the account line in the top bar and the sidebar
 * (CONTEXT_SIGN_IN=true only). The balance is read from context.dev at no cost. Refreshes an expiring token first.
 */
import { NextResponse, type NextRequest } from "next/server";
import { fetchCredits, SignInExpired } from "@/lib/context-mcp";
import {
  cookieOptions,
  freshSession,
  seal,
  secret,
  SESSION_COOKIE,
  SESSION_SECONDS,
  signInOn,
  unseal,
  type Session,
} from "@/lib/context-sign-in";

export type AccountAnswer =
  { signedIn: false } | { signedIn: true; credits: number | null };

export async function GET(request: NextRequest) {
  if (!signInOn()) return new NextResponse(null, { status: 404 });
  const key = secret();
  const signedOut = () => {
    const response = NextResponse.json<AccountAnswer>({ signedIn: false });
    response.cookies.delete(SESSION_COOKIE);
    return response;
  };
  const session = unseal<Session>(
    request.cookies.get(SESSION_COOKIE)?.value,
    key,
  );
  if (!session) return NextResponse.json<AccountAnswer>({ signedIn: false });
  const fresh = await freshSession(session);
  if (!fresh) return signedOut();
  try {
    const credits = await fetchCredits(fresh.session.access);
    const response = NextResponse.json<AccountAnswer>({
      signedIn: true,
      credits,
    });
    if (fresh.changed)
      response.cookies.set(
        SESSION_COOKIE,
        seal(fresh.session, key),
        cookieOptions(request.nextUrl.protocol === "https:", SESSION_SECONDS),
      );
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof SignInExpired) return signedOut();
    // Any other failure: still signed in, just without the balance. The cause goes to the server log.
    console.error(
      "[one-star-lead] reading the visitor's context.dev balance failed",
      error,
    );
    return NextResponse.json<AccountAnswer>({ signedIn: true, credits: null });
  }
}
