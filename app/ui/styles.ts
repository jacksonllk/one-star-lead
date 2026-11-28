/**
 * Text, button, chip, link and card classes for every app, from the Instrument style
 * (~/projects/oss-kitchen/design-styles/design-styles.md, "Signature details") and ui-base.md. Copy it to app/ui/ and
 * build every screen from it: no hand-written button or chip classes in a component. When a rule changes, change it
 * here first, then in the apps. From One Star Lead (24 Nov 2026).
 *
 * - Buttons: text only, never an icon beside the label, except Copy (copy-button.tsx). 32px in toolbars and top bars, 36px in panels, 44px for the
 *   search row. Primary = solid ink. Secondary = white with a 1px #CDD3DB border that darkens on hover. Radius 6px.
 * - Chips: radius 6px. Selected = 1.5px ink outline and a 4% ink tint, the same as a selected range window.
 * - Rows and list items that open something get a light hover background. Buttons and chips darken their border instead.
 * - Blue (#0047FF) only for text links and keyboard focus. Icons only for function (chevrons, close, copy), in icon buttons.
 * - Type: six sizes, two weights. Uppercase only for readout labels and table headers.
 */
export const text = {
  title: "text-display font-semibold text-ink",
  card: "text-heading font-semibold text-ink",
  section: "text-body font-semibold text-ink",
  body: "text-body text-copy",
  strong: "font-semibold text-ink",
  meta: "text-small text-muted",
  head: "text-label font-semibold tracking-[0.06em] text-muted uppercase",
} as const;

/** The light background for rows and list items that open something (ui-base.md, Feedback). */
export const hover = "hover:bg-panel-2";

const base =
  "inline-flex shrink-0 items-center justify-center rounded-[6px] whitespace-nowrap";
const primary = `${base} bg-ink font-semibold text-white hover:bg-[#2f3a48]`;
const secondary = `${base} border border-edge bg-white font-semibold text-ink hover:border-[#a3acb8]`;

export const button = {
  /** In panels and cards: 36px. */
  primary: `${primary} text-body h-9 px-3.5`,
  secondary: `${secondary} text-body h-9 px-3`,
  /** In toolbars and top bars: 32px. */
  primarySm: `${primary} text-body h-8 px-3`,
  secondarySm: `${secondary} text-body h-8 px-2.5`,
  /** Beside a small Select (28px) in a title row, so the pair lines up. */
  primaryXs: `${primary} text-small h-7 px-2.5`,
  secondaryXs: `${secondary} text-small h-7 px-2.5`,
  /** A destructive action, such as Delete in a confirm box: 36px. */
  danger: `${base} bg-[#b42318] font-semibold text-white hover:bg-[#912018] text-body h-9 px-3.5`,
  /** The search row only: 44px. */
  primaryLarge: `${primary} text-body h-11 px-5`,
  /** A small action under or beside the thing it acts on, such as Copy. */
  text: "text-small font-semibold text-ink underline-offset-2 hover:underline",
  /** An icon alone, for function only (collapse, menu, previous). */
  icon: `${base} size-8 text-muted hover:bg-panel-2 hover:text-ink`,
} as const;

/** Blue, for links that take you somewhere: back to the list, a business's website. */
export const link = "text-accent underline-offset-2 hover:underline";

/** One chip for every choice in a row: complaint filters, pitch angles, ready examples. */
export function chip(active: boolean): string {
  return `inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] text-small whitespace-nowrap ${
    active
      ? "border-[1.5px] border-ink bg-ink/[0.04] px-[9px] font-semibold text-ink"
      : "border border-edge bg-white px-2.5 text-copy hover:border-[#a3acb8] hover:text-ink"
  }`;
}

export const card = "min-w-0 rounded-[8px] border border-rule bg-white";

/** The results table's columns (app/ui/results-view.tsx), shared with the home page preview. Here, not in the
 * client component, so a server page gets the class names and not a client reference. */
export const GRID =
  "@xl:grid-cols-[1.5rem_minmax(0,1.1fr)_11.5rem_minmax(0,1fr)_1rem] @3xl:grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_11.5rem_minmax(0,1fr)_1rem] @4xl:grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_12rem_minmax(0,1fr)_5rem_1rem]";
