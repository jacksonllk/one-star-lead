"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "./modal";
import { SearchForm } from "./search-form";

/**
 * "Find leads" inside the app: a search box over the current page instead of a page of its own (Jackson, 24 Nov).
 * It opens filled with the search on screen, with the business selected, because the next search usually keeps the
 * city or the trade. Opened by the Find leads buttons (sidebar, collapsed sidebar, phone menu) or Cmd/Ctrl+K.
 * Escape, the X or a click outside closes it. A search that runs moves to its results page, which closes it.
 */
const OPEN_EVENT = "osl:find-leads";

export function openFindLeads() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function FindLeadsDialog() {
  const pathname = usePathname();
  // The page it was opened on. It shows only while that page is still the one on screen.
  const [openOn, setOpenOn] = useState<string | null>(null);

  useEffect(() => {
    const open = () => setOpenOn(window.location.pathname);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener(OPEN_EVENT, open);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(OPEN_EVENT, open);
      window.removeEventListener("keydown", key);
    };
  }, []);

  if (openOn === null || openOn !== pathname) return null;
  const current = currentSearch(pathname);
  return (
    <Modal title="Find leads" width={640} onClose={() => setOpenOn(null)}>
      <SearchForm business={current?.business} city={current?.city} autoFocus />
    </Modal>
  );
}

/** The search on screen, from a results or business page address (/s/{business}/{city}/…). */
function currentSearch(
  pathname: string,
): { business: string; city: string } | null {
  const [, s, business, city] = pathname.split("/");
  if (s !== "s" || !business || !city) return null;
  try {
    return {
      business: decodeURIComponent(business),
      city: decodeURIComponent(city),
    };
  } catch {
    return null;
  }
}
