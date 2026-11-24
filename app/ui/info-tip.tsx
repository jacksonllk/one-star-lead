"use client";

import type { ReactNode } from "react";
import { HoverCard } from "./hover-card";

/**
 * The one way the app explains something: a small ⓘ beside the text, opening a card on hover, focus or tap.
 * Data cells open their own detail card on hover instead, so an underline or icon never decorates a number.
 */
export function InfoTip({
  label,
  children,
  width = 280,
}: {
  label: string;
  children: ReactNode;
  width?: number;
}) {
  return (
    <HoverCard
      width={width}
      card={<div className="text-small space-y-2 text-copy">{children}</div>}
    >
      <button
        type="button"
        aria-label={label}
        className="inline-flex size-4 items-center justify-center rounded-full text-muted hover:text-ink"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5M12 7.5v.01" />
        </svg>
      </button>
    </HoverCard>
  );
}
