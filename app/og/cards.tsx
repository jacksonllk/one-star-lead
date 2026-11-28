import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The preview image for links to the app (X, Slack, LinkedIn) and the GitHub social preview, from watch-competitor's
// card. Drawn with next/og, which supports flexbox only.
// Rules: light theme, no text under 28px (feeds show cards at about 40% size), no addresses or dates.
// Fonts: Inter, and Outfit for the name as in the app (both SIL Open Font License, see fonts/OFL-*.txt), read once
// when the module loads.

const root = process.cwd();
const [regular, semibold, brand, logo, product] = await Promise.all([
  readFile(join(root, "app/og/fonts/Inter-Regular.ttf")),
  readFile(join(root, "app/og/fonts/Inter-SemiBold.ttf")),
  readFile(join(root, "app/og/fonts/Outfit-SemiBold.ttf")),
  readFile(join(root, "public/one-star-lead-logo.png")),
  // A made-up search's results (plumbers in Austin, TX, SAMPLE_DATA=true), 960px wide at 2x, without the sidebar,
  // footer and sample-data note, captured on 28 Nov 2026. Made-up, like the README GIFs: a real search would show
  // real businesses' bad reviews. Retake it when the results page changes.
  readFile(join(root, "app/og/product.png")),
]);

export const OG_FONTS = [
  { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
  { name: "Inter", data: semibold, weight: 600 as const, style: "normal" as const },
  { name: "Outfit", data: brand, weight: 600 as const, style: "normal" as const },
];

const LOGO = `data:image/png;base64,${logo.toString("base64")}`;
const PRODUCT = `data:image/png;base64,${product.toString("base64")}`;

// The app's colour tokens (app/globals.css), and the home headline's red (app/page.tsx).
const C = { bg: "#ffffff", ink: "#1b2430", muted: "#6b7686", rule: "#e6e9ee", accent: "#0047ff", bad: "#c8372d" };

// The product shot's size in pixels (1920 × 1372), for its height at any width.
const SHOT = { width: 1920, height: 1372 };

// Name, the home page's headline and subline, three facts, and the made-up results list, fitted inside the card.
/**
 * `button`: the link-preview card shows "Try the demo →" beside "Open source", because a click on it opens the demo.
 * The GitHub card keeps the three facts: a click there stays on the repo.
 */
export function HomeCard({ shot = { width: 600 }, button = false }: { shot?: { width: number }; button?: boolean }) {
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: C.bg, color: C.ink, fontFamily: "Inter", overflow: "hidden" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 580, flexShrink: 0, padding: "52px 0 56px 64px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img elements only */}
          <img src={LOGO} width={60} height={60} alt="" />
          {/* ui-check-ignore: a 1200px image, not a page: sizes in pixels, none under 28px */}
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 40, fontWeight: 600, letterSpacing: -0.4 }}>One Star Lead</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          {/* ui-check-ignore: a 1200px image, not a page: sizes in pixels, none under 28px */}
          <div style={{ display: "flex", flexDirection: "column", fontSize: 54, fontWeight: 600, letterSpacing: -2, lineHeight: 1.08 }}>
            <div style={{ display: "flex" }}>Find local</div>
            <div style={{ display: "flex" }}>businesses with</div>
            <div style={{ display: "flex", color: C.bad }}>unhappy customers</div>
          </div>
          {/* ui-check-ignore: a 1200px image, not a page: sizes in pixels, none under 28px */}
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, fontSize: 30, color: C.muted, lineHeight: 1.3 }}>
            {/* One sentence a line, so neither breaks in the middle. */}
            <div style={{ display: "flex" }}>Their customers left one star.</div>
            <div style={{ display: "flex" }}>You are left with the lead.</div>
          </div>
          {button ? (
            // ui-check-ignore: a 1200px image, not a page: sizes in pixels, none under 28px
            <div style={{ display: "flex", alignItems: "center", marginTop: 30, gap: 18, fontSize: 28 }}>
              <div
                style={{ display: "flex", alignItems: "center", background: C.ink, color: C.bg, fontWeight: 600, borderRadius: 12, padding: "12px 22px", whiteSpace: "nowrap" }}
              >
                Try the demo →
              </div>
              <div style={{ display: "flex", color: C.muted, whiteSpace: "nowrap" }}>Open source</div>
            </div>
          ) : (
            // ui-check-ignore: a 1200px image, not a page: sizes in pixels, none under 28px
            <div style={{ display: "flex", marginTop: 30, gap: 16, fontSize: 28 }}>
              {["Free", "Open source", "Customizable"].map((item) => (
                <div key={item} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: C.accent }} />
                  {item}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", paddingRight: 12 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img elements only */}
        <img
          src={PRODUCT}
          width={shot.width}
          height={Math.round((shot.width * SHOT.height) / SHOT.width)}
          style={{ borderRadius: 18, border: `2px solid ${C.rule}`, boxShadow: "0 24px 60px rgba(27,36,48,0.12)" }}
          alt=""
        />
      </div>
    </div>
  );
}
