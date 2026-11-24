/**
 * How far a recent value moved from its long-run value, as a small badge after the recent value: "2.7★ ▼ 1.5".
 * Red for a drop of `threshold` or more, green for a rise of as much, grey for smaller moves, "no change" at zero.
 * The arrow carries the direction too, so colour is never the only cue. Put the long-run value where the source
 * shows it (One Star Lead: the all-time rating under the business name). Text colours pass 4.5:1 on their tints.
 * From One Star Lead (24 Nov 2026).
 */
export function TrendBadge({
  delta,
  threshold = 0.3,
  describe,
}: {
  /** Recent minus long-run, already rounded the way the two values are shown. */
  delta: number | null;
  threshold?: number;
  /** For screen readers: "down 1.5 from the 4.2 all-time rating". */
  describe: string;
}) {
  if (delta === null) return null;
  if (delta === 0)
    return (
      <span className="text-small text-muted" aria-label={describe}>
        no change
      </span>
    );
  const tone =
    delta <= -threshold + 1e-9
      ? "bg-[#fdf1f0] text-[#b42318]"
      : delta >= threshold - 1e-9
        ? "bg-[#ebf7f2] text-[#0f7a57]"
        : "bg-panel-2 text-muted";
  return (
    <span
      className={`text-small inline-flex h-5 items-center gap-0.5 rounded-[4px] px-1.5 font-semibold ${tone}`}
      aria-label={describe}
    >
      {/* ui-check-ignore: the arrow glyph is drawn small to sit on the badge baseline */}
      <span aria-hidden className="text-[9px]">
        {delta < 0 ? "▼" : "▲"}
      </span>
      <span aria-hidden className="figures">
        {Math.abs(delta).toFixed(1)}
      </span>
    </span>
  );
}
