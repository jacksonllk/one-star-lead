/**
 * The sidebar's width and whether it is collapsed, kept in a cookie so the server renders it the way the viewer left it
 * (no jump on load). A per-viewer convenience only: losing it just restores the default.
 */
export const SIDEBAR_COOKIE = "osl_sidebar";
export const SIDEBAR_DEFAULT = 216;
export const SIDEBAR_MIN = 184;
export const SIDEBAR_MAX = 320;
/** Width of the collapsed icon rail. */
export const SIDEBAR_RAIL = 56;

export type SidebarPrefs = { width: number; collapsed: boolean };

export const clampWidth = (w: number) => Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)));

/** "216" is open at 216px, "c216" is collapsed (and reopens at 216px). Anything else gives the default. */
export function parseSidebar(value: string | undefined): SidebarPrefs {
  const match = /^(c?)(\d{2,3})$/.exec(value ?? "");
  if (!match) return { width: SIDEBAR_DEFAULT, collapsed: false };
  return { width: clampWidth(Number(match[2])), collapsed: match[1] === "c" };
}

export function formatSidebar(prefs: SidebarPrefs): string {
  return `${prefs.collapsed ? "c" : ""}${clampWidth(prefs.width)}`;
}
