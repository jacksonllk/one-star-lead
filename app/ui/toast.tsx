"use client";

import { useCallback, useEffect, useState } from "react";

const TOAST_MS = 4000;
/** A toast with an action, such as Undo, stays longer so there is time to press it. */
const ACTION_MS = 6000;

export type ToastAction = { label: string; onClick: () => void };
type ToastState = { id: number; text: string; action?: ToastAction } | null;

/**
 * One short notice at a time. notify("Now watching Runloop.") shows it for 4 seconds. With an action, such as
 * notify("Search deleted.", { label: "Undo", onClick }), it shows a text button and stays for 6 seconds.
 */
export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const notify = useCallback(
    (text: string, action?: ToastAction) =>
      setToast({ id: Date.now(), text, action }),
    [],
  );
  const dismiss = useCallback(() => setToast(null), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => setToast(null),
      toast.action ? ACTION_MS : TOAST_MS,
    );
    return () => clearTimeout(timer);
  }, [toast]);
  return { toast, notify, dismiss };
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState;
  /** Closes the toast after its action runs. */
  onDismiss?: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      key={toast.id}
      role="status"
      className="ui-toast text-body fixed right-4 bottom-4 z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-[8px] bg-ink px-4 py-3 text-white shadow-lg"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
      {toast.text}
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action!.onClick();
            onDismiss?.();
          }}
          className="-my-1 ml-1 rounded-[6px] px-2 py-1 font-semibold text-white underline-offset-2 hover:bg-white/10"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}
