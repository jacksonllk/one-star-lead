"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { AccountAnswer } from "@/app/api/auth/account/route";
import { HoverCard } from "./hover-card";
import { LocalTime } from "./local-time";
import { READS_DONE, readingNow } from "./reading";
import { button, text } from "./styles";

/**
 * Sign-in mode only (CONTEXT_SIGN_IN=true): the visitor's context.dev account. Signed out, "Sign in with context.dev".
 * Signed in, their remaining credits (their own balance, read at no cost) and Sign out. `place` sets the size: the
 * home page's top bar or the app's sidebar.
 *
 * A balance read makes three requests to context.dev (1.3 to 1.6 s on 27 Nov 2026), and it timed out at 15 s while
 * this tab was reading reviews on the same account. So the last balance read in this tab is kept (sessionStorage) and
 * shows at once on every page. A new read runs after the page shows, never while this tab is reading businesses, and
 * again when that reading finishes. Sign out clears the kept balance.
 */
const LAST_BALANCE = "osl_balance";
const BALANCE_KEPT = "osl:balance-kept";
type Balance = { credits: number; at: string };

function keptText(): string | null {
  try {
    return sessionStorage.getItem(LAST_BALANCE);
  } catch {
    return null;
  }
}

function parseBalance(raw: string | null): Balance | null {
  try {
    const saved = JSON.parse(raw ?? "null") as Balance | null;
    return saved && typeof saved.credits === "number" && typeof saved.at === "string" ? saved : null;
  } catch {
    return null;
  }
}

function keepBalance(balance: Balance | null) {
  try {
    if (balance) sessionStorage.setItem(LAST_BALANCE, JSON.stringify(balance));
    else sessionStorage.removeItem(LAST_BALANCE);
  } catch {
    // Storage blocked: the next read shows the balance again.
  }
  window.dispatchEvent(new Event(BALANCE_KEPT));
}

const onKept = (change: () => void) => {
  window.addEventListener(BALANCE_KEPT, change);
  return () => window.removeEventListener(BALANCE_KEPT, change);
};

/** The kept balance. The server has none, so the first render matches it and the browser fills it in. */
function useKeptBalance(): Balance | null {
  return parseBalance(useSyncExternalStore(onKept, keptText, () => null));
}

export function AccountStatus({ place }: { place: "bar" | "sidebar" }) {
  const pathname = usePathname();
  const kept = useKeptBalance();
  const [answer, setAnswer] = useState<AccountAnswer | null>(null);
  const [reads, setReads] = useState(0);

  // Read again when this tab finishes reading businesses: the account is free then.
  useEffect(() => {
    const again = () => setReads((n) => n + 1);
    window.addEventListener(READS_DONE, again);
    return () => window.removeEventListener(READS_DONE, again);
  }, []);

  useEffect(() => {
    // While businesses are being read, the kept balance stands. READS_DONE starts the next read.
    if (readingNow() && parseBalance(keptText())) return;
    let live = true;
    fetch("/api/auth/account")
      .then((r) =>
        r.ok
          ? (r.json() as Promise<AccountAnswer>)
          : ({ signedIn: false } as AccountAnswer),
      )
      .then((a) => {
        if (!live) return;
        setAnswer(a);
        if (!a.signedIn) keepBalance(null);
        else if (a.credits !== null)
          keepBalance({ credits: a.credits, at: new Date().toISOString() });
      })
      .catch(() => live && setAnswer({ signedIn: false }));
    return () => {
      live = false;
    };
  }, [reads]);
  const signIn = `/api/auth/start?returnTo=${encodeURIComponent(pathname)}`;

  if (!answer && !kept)
    return (
      <span
        className={`ui-skeleton block h-8 rounded-[6px] ${place === "bar" ? "w-40" : "mb-2 w-full"}`}
      />
    );
  if (answer && !answer.signedIn)
    return (
      <a
        href={signIn}
        className={`${place === "bar" ? button.primarySm : `${button.secondary} mb-2 w-full`}`}
      >
        <span className="btn-label">Sign in with context.dev</span>
      </a>
    );
  // True when the number on screen came from an earlier read, not this page's.
  const earlier = !(answer?.signedIn && answer.credits !== null);
  return (
    <form
      action="/api/auth/signout"
      method="post"
      onSubmit={() => keepBalance(null)}
      className={`${text.meta} flex items-center gap-3 ${place === "bar" ? "" : "mb-2 justify-between"}`}
    >
      <HoverCard
        className="min-w-0"
        width={240}
        card={
          <p className="text-small text-copy">
            Signed in with context.dev. Your searches use the credits on your
            own context.dev account.
            {kept && (
              <span className="mt-1 block text-muted">
                {earlier ? "Last read" : "Read"} <LocalTime iso={kept.at} />.
              </span>
            )}
          </p>
        }
      >
        <span className="figures block truncate text-copy">
          {kept
            ? `${kept.credits.toLocaleString("en-US")} credits left`
            : "Signed in with context.dev"}
        </span>
      </HoverCard>
      <button type="submit" className={`${button.text} shrink-0 whitespace-nowrap`}>
        Sign out
      </button>
    </form>
  );
}
