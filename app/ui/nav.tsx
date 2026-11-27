"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { REPO_URL, resultsPath, searchFromPath } from "@/lib/links";
import { sameSearch } from "@/lib/search-words";
import {
  deleteEntry,
  entryTitle,
  pinEntry,
  renameEntry,
  restoreEntry,
  SIGN_IN_KEEP_DAYS,
  TITLE_MAX,
  visibleEntries,
  type SearchEntry,
} from "@/lib/recent";
import {
  deleteSearch,
  pinSearch,
  renameSearch,
  restoreSearch,
} from "@/app/actions";
import {
  clampWidth,
  formatSidebar,
  SIDEBAR_COOKIE,
  SIDEBAR_DEFAULT,
  SIDEBAR_RAIL,
  type SidebarPrefs,
} from "@/lib/sidebar-prefs";
import { AccountStatus } from "./account";
import { openFindLeads } from "./find-leads";
import { HoverCard } from "./hover-card";
import { Menu } from "./menu";
import { Modal } from "./modal";
import { forgetSearch, useSearchStatus, type SearchStatus } from "./reading";
import { SoftLink } from "./soft-link";
import { Sheet, useSheet } from "./sheet";
import { sidebarState, useSidebarCollapsed } from "./sidebar-state";
import { button, hover, link } from "./styles";
import { Toast, useToast } from "./toast";

const LOGO = "/one-star-lead-logo.png";

/**
 * The logo and the name in Outfit semibold at the heading size (Jackson, 24 Nov: smaller, lighter, compact).
 * The logo is loaded as is (unoptimized), so a replaced logo file shows on the next reload instead of a cached copy.
 */
export function Brand({ large = false }: { large?: boolean }) {
  // The home page's top bar shows it larger: 36px logo and the name at the readout size (18 to 22px).
  const size = large ? 36 : 28;
  return (
    <Link
      href="/"
      className={`flex min-w-0 items-center text-ink ${large ? "gap-2" : "gap-1.5"}`}
    >
      <Image
        src={LOGO}
        alt=""
        width={size}
        height={size}
        priority
        unoptimized
        className="shrink-0"
        style={{ width: size, height: size }}
      />
      <span
        className={`font-brand truncate leading-none font-semibold tracking-[-0.01em] ${large ? "text-value" : "text-heading"}`}
      >
        One Star Lead
      </span>
    </Link>
  );
}

/** True when the address shows this search, its list or one of its businesses, in any wording. */
function onPath(pathname: string, entry: SearchEntry): boolean {
  const shown = searchFromPath(pathname);
  return shown !== null && sameSearch(shown, entry);
}

/** True when the page open now shows this search. Read from the address bar, for actions taken outside rendering. */
const isOpen = (entry: SearchEntry) => onPath(window.location.pathname, entry);

/** A search's status line while this tab reads it: a spinner while reading, then nothing. */
function StatusLine({ status }: { status: SearchStatus | null }) {
  if (!status || (!status.reading && !status.waiting)) return null;
  return (
    <span className="text-small mt-0.5 flex items-center gap-1.5 text-muted">
      {status.reading ? (
        <span className="ui-spinner shrink-0" aria-hidden />
      ) : (
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full bg-muted/60"
        />
      )}
      <span className="figures truncate">
        {status.reading ? "Checking" : "In line"} · {status.done} of{" "}
        {status.total}
      </span>
    </span>
  );
}

/**
 * One search in the sidebar, like a chat in a chat app: its name, a status line while its businesses are read,
 * an unread dot when it finished while another search was open, and a "⋯" menu with Rename, Pin and Delete.
 */
function SearchItem({
  entry,
  onNavigate,
  onRename,
  onPin,
  onDelete,
}: {
  entry: SearchEntry;
  onNavigate?: () => void;
  onRename: (title: string) => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const pathname = usePathname();
  const href = resultsPath(entry.business, entry.city);
  const active = onPath(pathname, entry);
  const title = entryTitle(entry);
  const status = useSearchStatus(entry);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  if (editing) {
    const finish = (save: boolean) => {
      if (save) onRename(input.current?.value ?? "");
      setEditing(false);
    };
    return (
      <li className="px-1 py-0.5">
        <input
          ref={input}
          defaultValue={title}
          maxLength={TITLE_MAX}
          aria-label="Search name"
          onKeyDown={(e) => {
            if (e.key === "Enter") finish(true);
            if (e.key === "Escape") finish(false);
          }}
          onBlur={() => finish(true)}
          className="ui-field text-body h-8 w-full rounded-[6px] px-2"
        />
      </li>
    );
  }

  return (
    <li className="group relative">
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`relative block rounded-[6px] py-1.5 pr-9 pl-3 ${active ? "bg-ink/[0.05]" : hover}`}
      >
        {active && (
          <span
            aria-hidden
            className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-ink"
          />
        )}
        <span
          className={`text-body block truncate ${active ? "font-semibold text-ink" : "text-copy"}`}
        >
          {title}
        </span>
        <StatusLine status={status} />
      </Link>
      {status?.unseen && !active && !menuOpen && (
        <span
          aria-label="New results"
          className="pointer-events-none absolute top-1/2 right-3 size-2 -translate-y-1/2 rounded-full bg-[#1F9D74] group-hover:opacity-0"
        />
      )}
      <Menu
        label={`Options for ${title}`}
        onOpenChange={setMenuOpen}
        // Inside the row: a 28px button 2px from the top fits the 32px one-line row and lines up with the name.
        className={`absolute top-0.5 right-1 ${menuOpen ? "" : "md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"}`}
        items={[
          { label: "Rename", onSelect: () => setEditing(true) },
          { label: entry.pinned ? "Unpin" : "Pin to top", onSelect: onPin },
          { label: "Delete", onSelect: onDelete, danger: true },
        ]}
      />
    </li>
  );
}

/**
 * The owner's searches: pinned ones first, then the rest, each newest first. Changes show at once and are saved in
 * the background. Delete asks first, then can be undone from the toast for a few seconds.
 */
function SearchList({
  searches,
  onNavigate,
}: {
  searches: SearchEntry[] | null;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [list, setList] = useState(searches);
  const [from, setFrom] = useState(searches);
  if (from !== searches) {
    setFrom(searches);
    setList(searches);
  }
  const { toast, notify, dismiss } = useToast();
  const [confirming, setConfirming] = useState<SearchEntry | null>(null);

  if (list === null) {
    return (
      <div className="space-y-3 px-2.5 pt-1" aria-busy="true">
        <div className="ui-skeleton h-3 w-28" />
        <div className="ui-skeleton h-3 w-20" />
      </div>
    );
  }
  const { pinned, others } = visibleEntries(list);
  if (pinned.length + others.length === 0)
    return (
      <p className="text-small px-2.5 text-muted">
        Your searches will show here.
      </p>
    );

  const save = (next: SearchEntry[], action: () => Promise<void>) => {
    setList(next);
    void action();
  };
  const remove = (entry: SearchEntry) => {
    const target = { business: entry.business, city: entry.city };
    forgetSearch(target);
    save(deleteEntry(list, target, new Date()), () => deleteSearch(target));
    if (isOpen(entry)) router.push("/");
    notify("Search deleted.", {
      label: "Undo",
      onClick: () =>
        save(restoreEntry(list, target), () => restoreSearch(target)),
    });
  };
  const item = (entry: SearchEntry) => {
    const target = { business: entry.business, city: entry.city };
    return (
      <SearchItem
        key={`${entry.business}|${entry.city}`}
        entry={entry}
        onNavigate={onNavigate}
        onRename={(title) =>
          save(renameEntry(list, target, title), () =>
            renameSearch(target, title),
          )
        }
        onPin={() =>
          save(pinEntry(list, target, !entry.pinned), () =>
            pinSearch(target, !entry.pinned),
          )
        }
        onDelete={() => setConfirming(entry)}
      />
    );
  };

  return (
    <>
      {pinned.length > 0 && (
        <>
          <p className="label px-2.5 pt-1 pb-1.5">Pinned</p>
          <ul className="space-y-px pb-3">{pinned.map(item)}</ul>
        </>
      )}
      {others.length > 0 && (
        <>
          <p className="label px-2.5 pt-1 pb-1.5">Searches</p>
          <ul className="space-y-px">{others.map(item)}</ul>
        </>
      )}
      <Toast toast={toast} onDismiss={dismiss} />
      {confirming && (
        <Modal
          title="Delete this search?"
          width={420}
          onClose={() => setConfirming(null)}
          footer={(close) => (
            <>
              {/* Cancel has focus, so a stray Enter keeps the search. */}
              <button
                type="button"
                autoFocus
                onClick={close}
                className={button.secondary}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  remove(confirming);
                  close();
                }}
                className={button.danger}
              >
                Delete
              </button>
            </>
          )}
        >
          <p className="text-body text-copy">
            This removes &ldquo;{entryTitle(confirming)}&rdquo; and its saved
            results.
          </p>
        </Modal>
      )}
    </>
  );
}

/**
 * The searches, then Find leads at the bottom: the open sidebar and the phone menu show the same content.
 * Find leads opens the search box over the page. The phone menu closes first.
 */
/** Sign-in mode only (CONTEXT_SIGN_IN=true): whether this visitor is signed in with context.dev. Null otherwise. */
export type Account = { signedIn: boolean } | null;

/** Above Find leads in sign-in mode: the visitor's context.dev account (AccountStatus). Nothing on a self-hosted copy. */
function AccountLine({ account }: { account: Account }) {
  if (!account) return null;
  return <AccountStatus place="sidebar" />;
}

function NavBody({
  searches,
  account = null,
  onNavigate,
}: {
  searches: SearchEntry[] | null;
  account?: Account;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav className="min-h-0 flex-1 overflow-y-auto px-1.5 pt-3 pb-4">
        <SearchList searches={searches} onNavigate={onNavigate} />
        {/* Sign-in mode only: the demo's database deletes searches (lib/owner.ts, keepDays). */}
        {account && (
          <p className="text-small px-2.5 pt-4 text-muted">
            Searches are deleted {SIGN_IN_KEEP_DAYS} days after they run. To
            keep them longer,{" "}
            <a href={REPO_URL} className={link}>
              host your own copy
            </a>
            .
          </p>
        )}
      </nav>
      <div className="border-t border-rule p-3">
        <AccountLine account={account} />
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            openFindLeads();
          }}
          className={`${button.primary} w-full`}
        >
          <span className="btn-label">Find leads</span>
        </button>
      </div>
    </div>
  );
}

function saveSidebar(prefs: SidebarPrefs) {
  document.cookie = `${SIDEBAR_COOKIE}=${formatSidebar(prefs)}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The sidebar on wide screens. Drag its right edge to resize it (double-click resets), or collapse it to a 56px icon
 * rail. The collapse button sits beside Find leads at the bottom, so the name has
 * the whole top row. The width and the collapsed state are saved in a cookie.
 */
export function Sidebar({
  searches,
  initial,
  account = null,
}: {
  searches: SearchEntry[] | null;
  initial: SidebarPrefs;
  account?: Account;
}) {
  const [prefs, setPrefs] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; width: number } | null>(null);

  const update = (next: SidebarPrefs) => {
    setPrefs(next);
    saveSidebar(next);
  };

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      if (!start.current) return;
      setPrefs((p) => ({
        ...p,
        width: clampWidth(start.current!.width + e.clientX - start.current!.x),
      }));
    };
    const up = () => {
      setDragging(false);
      document.documentElement.classList.remove("ui-resizing");
      setPrefs((p) => {
        saveSidebar(p);
        return p;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging]);

  // The toggle lives in the page bar, outside the sidebar: publish the state to it and take its clicks.
  useEffect(() => sidebarState.publish(prefs.collapsed), [prefs.collapsed]);
  useEffect(
    () =>
      sidebarState.register(() =>
        setPrefs((p) => {
          const next = { ...p, collapsed: !p.collapsed };
          saveSidebar(next);
          return next;
        }),
      ),
    [],
  );

  const width = prefs.collapsed ? SIDEBAR_RAIL : prefs.width;

  return (
    <aside
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-rule bg-panel md:flex ${dragging ? "" : "transition-[width] duration-200 ease-out"}`}
      style={{ width }}
      aria-label="Sidebar"
    >
      {prefs.collapsed ? (
        <Rail />
      ) : (
        <>
          <div className="flex h-14 shrink-0 items-center px-3">
            <Brand />
          </div>
          <NavBody searches={searches} account={account} />
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            onPointerDown={(e) => {
              e.preventDefault();
              start.current = { x: e.clientX, width: prefs.width };
              document.documentElement.classList.add("ui-resizing");
              setDragging(true);
            }}
            onDoubleClick={() => update({ ...prefs, width: SIDEBAR_DEFAULT })}
            className="group absolute inset-y-0 -right-1.5 z-10 w-3 cursor-ew-resize"
          >
            <span
              className={`absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors ${dragging ? "bg-ink/30" : "group-hover:bg-ink/20"}`}
            />
          </div>
        </>
      )}
    </aside>
  );
}

/**
 * The collapsed sidebar: the logo at the top and Find leads at the bottom. Recent searches show only in the open
 * sidebar, as in shadcn's icon sidebar, which hides its lists when collapsed. The toggle stays in the page bar.
 */
function Rail() {
  return (
    <div className="flex h-full flex-col items-center pt-3.5 pb-3">
      <Link href="/" aria-label="One Star Lead, home">
        <Image
          src={LOGO}
          alt=""
          width={28}
          height={28}
          priority
          unoptimized
          style={{ width: 28, height: 28 }}
        />
      </Link>
      <HoverCard compact card="Find leads" className="mt-auto">
        <button
          type="button"
          onClick={openFindLeads}
          aria-label="Find leads"
          className={`${button.primary} size-11 px-0`}
        >
          <SearchIcon />
        </button>
      </HoverCard>
    </div>
  );
}

/**
 * The sidebar toggle, at the top left of the page, in the same place whether the sidebar is open or collapsed
 * (shadcn's sidebar puts its trigger there). Wide screens only: phones use the menu in the top bar.
 */
export function SidebarToggle() {
  const collapsed = useSidebarCollapsed();
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <HoverCard compact card={label} className="-ml-1.5 hidden md:block">
      <IconButton label={label} onClick={() => sidebarState.toggle()}>
        <PanelIcon open={collapsed === true} />
      </IconButton>
    </HoverCard>
  );
}

/**
 * The bar at the top of a search page: the sidebar toggle, then where you are. A crumb with an address links back
 * (`soft`: within one search, switched in the browser). The last crumb is the current page.
 */
export function PageBar({
  crumbs,
}: {
  crumbs: { label: string; href?: string; soft?: boolean }[];
}) {
  return (
    <div className="flex h-12 min-w-0 items-center gap-2 px-(--gutter)">
      <SidebarToggle />
      <span aria-hidden className="hidden h-4 w-px bg-rule md:block" />
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="text-body flex min-w-0 items-center gap-1.5">
          {crumbs.map((c, i) => (
            <li key={i} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && (
                <span aria-hidden className="text-muted">
                  /
                </span>
              )}
              {c.href && c.soft ? (
                <SoftLink
                  href={c.href}
                  className="truncate text-muted hover:text-ink"
                >
                  {c.label}
                </SoftLink>
              ) : c.href ? (
                <Link
                  href={c.href}
                  className="truncate text-muted hover:text-ink"
                >
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="truncate text-ink">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
  className = "",
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${button.icon} ${className}`}
    >
      {children}
    </button>
  );
}

/** On phones: a 48px top bar with the logo and a menu button that opens the same content as a side panel. */
export function PhoneBar({
  searches,
  account = null,
}: {
  searches: SearchEntry[] | null;
  account?: Account;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-40 flex h-12 items-center border-b border-rule bg-white/90 px-(--gutter) backdrop-blur md:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className={`${button.icon} -mr-1.5 ml-auto size-9 text-ink`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>
      {open && (
        <PhoneMenu
          searches={searches}
          account={account}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function PhoneMenu({
  searches,
  account,
  onClose,
}: {
  searches: SearchEntry[] | null;
  account: Account;
  onClose: () => void;
}) {
  const { shown, close } = useSheet(onClose);
  return (
    <Sheet title="Menu" shown={shown} onClose={close}>
      <div className="flex h-full flex-col">
        <NavBody searches={searches} account={account} onNavigate={close} />
      </div>
    </Sheet>
  );
}

/* Lucide-style line icons (ISC), only for function, in icon buttons. */
function SearchIcon() {
  return (
    // Cropped to the glass itself: about 32px across in the 44px button, with a line about 3.5px thick.
    <svg
      width="32"
      height="32"
      viewBox="2.75 2.75 18.5 18.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function PanelIcon({ open = false }: { open?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d={open ? "m13 10 2 2-2 2" : "m16 10-2 2 2 2"} />
    </svg>
  );
}
