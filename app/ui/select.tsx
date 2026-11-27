"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A short dropdown: a 32px button that opens a list. Our own list, not the browser's native one, so the options show
 * the pointer and a hover row like every other clickable thing (Jackson, 24 Nov 2026). Keyboard: Enter, Space or the
 * arrow keys open it, the arrows move, Enter picks, Escape closes. The list renders on document.body, so a card that
 * clips its overflow cannot cut it off. From One Star Lead's period selector.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  label,
  small = false,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** What the choice is, for screen readers ("Period"). */
  label: string;
  /** 28px with small text, for a picker in a section's title row. */
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const [active, setActive] = useState(current);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [place, setPlace] = useState<{
    top: number;
    left: number;
    minWidth: number;
  } | null>(null);
  const id = useId();

  const show = () => {
    setActive(current);
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const pick = (v: T) => {
    close(true);
    if (v !== value) onChange(v);
  };

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    setPlace({
      top: r.bottom + window.scrollY + 4,
      left: r.left + window.scrollX,
      minWidth: r.width,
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
    const resize = () => close(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown")
      setActive((a) => Math.min(options.length - 1, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(options[active].value);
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
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${options[current]?.label ?? ""}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
          }
        }}
        className={`ui-field inline-flex items-center whitespace-nowrap rounded-[6px] font-semibold text-ink ${small ? "text-small h-7 gap-1.5 pr-2 pl-2.5" : "text-body h-8 gap-2 pr-2.5 pl-3"}`}
      >
        <span className="figures">{options[current]?.label}</span>
        <svg
          className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open &&
        place &&
        createPortal(
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            onKeyDown={onListKey}
            style={{
              top: place.top,
              left: place.left,
              minWidth: Math.max(place.minWidth, 168),
            }}
            className="ui-pop absolute z-50 rounded-[8px] border border-rule bg-white p-1 shadow-[0_12px_32px_rgba(16,24,40,0.14)] outline-none"
          >
            {options.map((o, i) => (
              <li
                key={String(o.value)}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(o.value)}
                className={`text-body figures flex h-8 cursor-pointer items-center justify-between gap-4 rounded-[6px] px-2.5 ${
                  i === active ? "bg-panel-2 text-ink" : "text-copy"
                } ${o.value === value ? "font-semibold text-ink" : ""}`}
              >
                {o.label}
                {o.value === value && (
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
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
