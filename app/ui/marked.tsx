import { findMatch } from "@/lib/quotes";

/**
 * Text with the words that put it in a complaint group in bold, so a reader sees why it counted. Plain text when the
 * words are not found in it.
 */
export function Marked({
  text,
  matched,
}: {
  text: string;
  matched: string | undefined;
}) {
  const at = findMatch(text, matched);
  if (!at) return <>{text}</>;
  return (
    <>
      {text.slice(0, at[0])}
      <b className="font-semibold text-ink">{text.slice(at[0], at[1])}</b>
      {text.slice(at[1])}
    </>
  );
}
