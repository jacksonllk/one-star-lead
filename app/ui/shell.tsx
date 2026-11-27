import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { currentOwner } from "@/lib/owner";
import { loadEntries } from "@/lib/search-store";
import { getStore } from "@/lib/store";
import { parseSidebar, SIDEBAR_COOKIE } from "@/lib/sidebar-prefs";
import { FindLeadsDialog } from "./find-leads";
import { Footer } from "./footer";
import {
  secret,
  SESSION_COOKIE,
  signInOn,
  unseal,
  type Session,
} from "@/lib/context-sign-in";
import { PhoneBar, Sidebar, type Account } from "./nav";

/** The owner's searches for the sidebar: every one on a self-hosted copy, this visitor's own on a public demo. */
export async function loadSearches() {
  // Read on every request: the list changes with each search, so it must never be built ahead of time.
  await connection();
  const store = getStore().store;
  const owner = await currentOwner();
  return store && owner ? loadEntries(store, owner) : [];
}

/** The app shell: the sidebar on wide screens, the top bar on phones, the page, the footer, and the Find leads box. */
export function ToolShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Suspense
        fallback={<Sidebar searches={null} initial={parseSidebar(undefined)} />}
      >
        <LoadedSidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<PhoneBar searches={null} />}>
          <LoadedPhoneBar />
        </Suspense>
        <main className="flex flex-1 flex-col">{children}</main>
        <Footer />
      </div>
      <Suspense fallback={null}>
        <FindLeadsDialog />
      </Suspense>
    </div>
  );
}

/** Sign-in mode only: whether the encrypted sign-in cookie opens. Null on a self-hosted copy. */
async function loadAccount(): Promise<Account> {
  if (!signInOn()) return null;
  const sealed = (await cookies()).get(SESSION_COOKIE)?.value;
  return { signedIn: unseal<Session>(sealed, secret()) !== null };
}

async function LoadedSidebar() {
  const initial = parseSidebar((await cookies()).get(SIDEBAR_COOKIE)?.value);
  return (
    <Sidebar
      searches={await loadSearches()}
      initial={initial}
      account={await loadAccount()}
    />
  );
}

async function LoadedPhoneBar() {
  return (
    <PhoneBar searches={await loadSearches()} account={await loadAccount()} />
  );
}
