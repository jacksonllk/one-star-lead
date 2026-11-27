"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type MenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
};

/**
 * A "⋯" button that opens a short menu of actions, like a chat app's menu on each chat (Rename, Pin, Delete).
 * Built like the Select: our own list on document.body, so a scrolling sidebar cannot cut it off, with the pointer
 * and a hover row on every item. Keyboard: Enter, Space or the down arrow opens it, the arrows move, Enter picks,
 * Escape closes and returns focus to the button. A pointer click opens it with no row highlighted, and the highlight
 * clears when the pointer leaves the list. So a stray Enter or Space never picks the row the pointer last passed,
 * such as Delete.
 */
export function Menu({
  label,
  items,
  className = "",
  onOpenChange,
}: {
  /** What the menu is for, for screen readers ("Options for Plumbers in Austin, TX"). */
  label: string;
  items: MenuItem[];
  className?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(
    null,
  );
  const id = useId();

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const pick = (item: MenuItem | undefined) => {
    if (!item) return;
    close(false);
    item.onSelect();
  };

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const width = 176;
    setPlace({
      top: r.bottom + window.scrollY + 4,
      left:
        Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) +
        window.scrollX,
    });
    list.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t))
        close(false);
    };
    const away = () => close(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", away);
    window.addEventListener("scroll", away, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", away);
      window.removeEventListener("scroll", away, true);
    };
  });

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown")
      setActive((a) => Math.min(items.length - 1, a + 1));
    else if (e.key === "ArrowUp")
      setActive((a) => (a < 0 ? items.length - 1 : Math.max(0, a - 1)));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(items.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(items[active]);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") close(false);
    else return;
    e.preventDefault();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={label}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) close(false);
          else {
            // detail is 0 when Enter or Space clicked the button: then the first row is highlighted, as on a keyboard.
            setActive(e.detail === 0 ? 0 : -1);
            setOpen(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive(0);
            setOpen(true);
          }
        }}
        className={`inline-flex size-7 items-center justify-center rounded-[6px] text-muted hover:bg-ink/[0.07] hover:text-ink ${open ? "bg-ink/[0.07] text-ink" : ""} ${className}`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open &&
        place &&
        createPortal(
          <ul
            ref={list}
            id={`${id}-menu`}
            role="menu"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
            onKeyDown={onListKey}
            onPointerLeave={() => setActive(-1)}
            style={{ top: place.top, left: place.left, width: 176 }}
            className="ui-pop absolute z-50 rounded-[8px] border border-rule bg-white p-1 shadow-[0_12px_32px_rgba(16,24,40,0.14)] outline-none"
          >
            {items.map((item, i) => (
              <li
                key={item.label}
                id={`${id}-${i}`}
                role="menuitem"
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(item)}
                className={`text-body flex h-8 cursor-pointer items-center rounded-[6px] px-2.5 ${
                  i === active ? "bg-panel-2" : ""
                } ${item.danger ? "text-[#b42318]" : i === active ? "text-ink" : "text-copy"}`}
              >
                {item.label}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
