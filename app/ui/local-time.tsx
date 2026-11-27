"use client";

import { useSyncExternalStore } from "react";

const noChange = () => () => {};

/**
 * A moment as "Nov 25, 2026, 4:16 PM" in the viewer's own time zone, in the app's one date format. The server cannot
 * know the viewer's zone, so the first render shows the UTC date alone ("Nov 25, 2026"), and the browser adds the time.
 */
export function LocalTime({ iso }: { iso: string }) {
  const inBrowser = useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );
  const date = new Date(iso);
  const text = inBrowser
    ? date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
  return <time dateTime={iso}>{text}</time>;
}
