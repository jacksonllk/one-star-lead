import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { parseRecent, RECENT_COOKIE } from "@/lib/recent";
import { parseSidebar, SIDEBAR_COOKIE } from "@/lib/sidebar-prefs";
import { FindLeadsDialog } from "./find-leads";
import { Footer } from "./footer";
import { PhoneBar, Sidebar } from "./nav";

/** The viewer's own recent searches, from their cookie. */
export async function loadRecent() {
  return parseRecent((await cookies()).get(RECENT_COOKIE)?.value);
}

/** The app shell: the sidebar on wide screens, the top bar on phones, the page, the footer, and the Find leads box. */
export function ToolShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Suspense
        fallback={<Sidebar recent={null} initial={parseSidebar(undefined)} />}
      >
        <LoadedSidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<PhoneBar recent={null} />}>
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

async function LoadedSidebar() {
  const initial = parseSidebar((await cookies()).get(SIDEBAR_COOKIE)?.value);
  return <Sidebar recent={await loadRecent()} initial={initial} />;
}

async function LoadedPhoneBar() {
  return <PhoneBar recent={await loadRecent()} />;
}
