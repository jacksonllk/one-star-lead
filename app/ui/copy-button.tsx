"use client";

import { useState } from "react";

/**
 * Copy, the one button with an icon beside its label (design-styles.md, Jackson 24 Nov 2026). After a click it shows a
 * check and "Copied" for 2 seconds, so the click visibly worked: no toast on success. If the browser blocks the
 * clipboard API, it copies from a hidden text box. If that fails too, `onFail` gets a message for a toast.
 * Small and quiet: a tint on hover, never an underline. From One Star Lead.
 */
export function CopyButton({
  text,
  what,
  onFail,
}: {
  text: string;
  what: string;
  onFail?: (message: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else
      onFail?.(
        `Could not copy the ${what.toLowerCase()}. Select it and copy it instead.`,
      );
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy the ${what.toLowerCase()}`}
      className="text-small -mr-1.5 inline-flex h-7 items-center gap-1.5 rounded-[6px] px-1.5 font-semibold text-copy hover:bg-panel-2 hover:text-ink"
    >
      {copied ? (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M5 12.5 10 17l9-10" />
        </svg>
      ) : (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="9" y="9" width="12" height="12" rx="2" />
          <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
        </svg>
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = value;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}
