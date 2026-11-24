"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { resultsPath } from "@/lib/links";
import type { RecentSearch } from "@/lib/recent";
import {
  clampWidth,
  formatSidebar,
  SIDEBAR_COOKIE,
  SIDEBAR_DEFAULT,
  SIDEBAR_RAIL,
  type SidebarPrefs,
} from "@/lib/sidebar-prefs";
import { openFindLeads } from "./find-leads";
import { HoverCard } from "./hover-card";
import { SoftLink } from "./soft-link";
import { Sheet, useSheet } from "./sheet";
import { sidebarState, useSidebarCollapsed } from "./sidebar-state";
import { button, hover } from "./styles";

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

/** The recent searches, the current one marked. Reads the address, so it renders only once the list has loaded. */
function RecentLinks({
  recent,
  onNavigate,
}: {
  recent: RecentSearch[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <ul className="space-y-px">
      {recent.map((s) => {
        const href = resultsPath(s.business, s.city);
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`relative block rounded-[6px] py-1.5 pr-2.5 pl-3 ${active ? "bg-ink/[0.05]" : hover}`}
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
                {s.business}
              </span>
              <span className="text-small block truncate text-muted">
                {s.city}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RecentList({
  recent,
  onNavigate,
}: {
  recent: RecentSearch[] | null;
  onNavigate?: () => void;
}) {
  if (recent === null) {
    return (
      <div className="space-y-3 px-2.5 pt-1" aria-busy="true">
        <div className="ui-skeleton h-3 w-28" />
        <div className="ui-skeleton h-3 w-20" />
      </div>
    );
  }
  if (recent.length === 0)
    return (
      <p className="text-small px-2.5 text-muted">
        Your searches will show here.
      </p>
    );
  return <RecentLinks recent={recent} onNavigate={onNavigate} />;
}

/**
 * The recent searches, then Find leads at the bottom: the open sidebar and the phone menu show the same content.
 * Find leads opens the search box over the page. The phone menu closes first.
 */
function NavBody({
  recent,
  onNavigate,
}: {
  recent: RecentSearch[] | null;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="label px-4 pt-3 pb-1.5">Recent searches</p>
      <nav className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-4">
        <RecentList recent={recent} onNavigate={onNavigate} />
      </nav>
      <div className="border-t border-rule p-3">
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
  recent,
  initial,
}: {
  recent: RecentSearch[] | null;
  initial: SidebarPrefs;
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
          <NavBody recent={recent} />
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
export function PhoneBar({ recent }: { recent: RecentSearch[] | null }) {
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
      {open && <PhoneMenu recent={recent} onClose={() => setOpen(false)} />}
    </>
  );
}

function PhoneMenu({
  recent,
  onClose,
}: {
  recent: RecentSearch[] | null;
  onClose: () => void;
}) {
  const { shown, close } = useSheet(onClose);
  return (
    <Sheet title="Menu" shown={shown} onClose={close}>
      <div className="flex h-full flex-col">
        <NavBody recent={recent} onNavigate={close} />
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
