/**
 * The good, neutral and bad mix as a thin 100% bar. Colours checked with the dataviz palette validator (24 Nov):
 * good #1F9D74 (green, Jackson's call) and bad #C8372D pass every check, including colour-blind separation (deutan
 * ΔE 9.2). A plain green failed it. Neutral is the style's grey. The "N bad · X%" label beside every bar is the
 * second encoding, so colour is never the only cue.
 */
export const MIX_COLORS = {
  good: "#1F9D74",
  neutral: "#CDD3DB",
  bad: "#C8372D",
} as const;

export function MixBar({
  good,
  neutral,
  bad,
  className = "w-[150px]",
}: {
  good: number;
  neutral: number;
  bad: number;
  className?: string;
}) {
  const total = good + neutral + bad;
  if (total === 0)
    return (
      <span
        className={`block h-2 rounded-full bg-rule ${className}`}
        aria-label="No reviews in this period"
      />
    );
  const parts = [
    { n: good, color: MIX_COLORS.good },
    { n: neutral, color: MIX_COLORS.neutral },
    { n: bad, color: MIX_COLORS.bad },
  ].filter((p) => p.n > 0);
  return (
    <span
      className={`flex h-2 gap-[2px] ${className}`}
      aria-label={`${good} good, ${neutral} neutral, ${bad} bad`}
    >
      {parts.map((p, i) => (
        <span
          key={p.color}
          className={`block h-2 ${i === 0 ? "rounded-l-full" : ""} ${i === parts.length - 1 ? "rounded-r-full" : ""}`}
          style={{ flex: p.n / total, background: p.color }}
        />
      ))}
    </span>
  );
}

export function MixLegend() {
  const item = (color: string, text: string) => (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden
        className="size-2.5 rounded-[2px]"
        style={{ background: color }}
      />
      {text}
    </span>
  );
  return (
    <span className="text-small flex flex-wrap items-center gap-x-3.5 gap-y-1 text-muted">
      {item(MIX_COLORS.good, "Good 4–5★")}
      {item(MIX_COLORS.neutral, "Neutral 3★")}
      {item(MIX_COLORS.bad, "Bad 1–2★")}
    </span>
  );
}
