"use client";

import { useSyncExternalStore } from "react";

/**
 * Lets the sidebar toggle in the page bar talk to the sidebar, which owns the state and the cookie. The sidebar
 * publishes whether it is collapsed and registers its toggle. Null until the sidebar has rendered.
 */
let collapsed: boolean | null = null;
let toggleSidebar: (() => void) | null = null;
const listeners = new Set<() => void>();

export const sidebarState = {
  publish(value: boolean) {
    collapsed = value;
    listeners.forEach((l) => l());
  },
  register(fn: () => void) {
    toggleSidebar = fn;
    return () => {
      if (toggleSidebar === fn) toggleSidebar = null;
    };
  },
  toggle() {
    toggleSidebar?.();
  },
};

export function useSidebarCollapsed(): boolean | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => collapsed,
    () => null,
  );
}
