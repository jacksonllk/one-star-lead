"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import type { PlacesAnswer } from "@/app/api/places/route";
import type { Place } from "@/lib/places";

const WIDTH = 320;

/**
 * The City box: suggests places as you type ("Austin" shows Austin, TX, Austin, MN and more), like a booking site's
 * location box. Picking one writes its full name ("Austin, TX"), so two wordings of one place never make two searches.
 * Any other text still works: the search runs on what was typed. The list is the app's own (GET /api/places), so typing
 * spends no credits. Keyboard: the arrows move, Enter picks a highlighted place (otherwise it submits the form),
 * Escape closes the list. The pointer highlights only while it is over the list.
 */
export function PlaceInput({
  name,
  value,
  onChange,
  placeholder,
  className = "",
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [places, setPlaces] = useState<{ for: string; list: Place[] }>({
    for: "",
    list: [],
  });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const query = value.trim();
  // While the answer for the latest letter is on its way, the last list stays up, narrowed to the names that still
  // match. So the list does not close and reopen on every letter.
  const typedName = query.split(",")[0].trim().toLowerCase();
  const list =
    places.for === query
      ? places.list
      : places.for.length >= 2 && query.startsWith(places.for)
        ? places.list.filter((p) => p.name.toLowerCase().startsWith(typedName))
        : [];
  const shown = open && query.length >= 2 && list.length > 0;

  // Asks for places 120 ms after typing stops. Only typing opens the list, never a pick or a filled-in value.
  useEffect(() => {
    if (!open || query.length < 2) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/places?q=${encodeURIComponent(query)}`,
          { signal: stop.signal },
        );
        if (!response.ok) return;
        const answer = (await response.json()) as PlacesAnswer;
        setPlaces({ for: query, list: answer.places });
        setActive(-1);
      } catch {
        // No suggestions this time. The box still takes any text.
      }
    }, 120);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [open, query]);

  // Under the whole field (label and box), on document.body so a scrolling panel or a modal cannot cut it off.
  useLayoutEffect(() => {
    if (!shown || !input.current) return;
    const field = input.current.closest("label") ?? input.current;
    const r = field.getBoundingClientRect();
    const width = Math.max(r.width, WIDTH);
    setBox({
      top: r.bottom + window.scrollY + 4,
      left:
        Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) +
        window.scrollX,
      width,
    });
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const away = () => setOpen(false);
    window.addEventListener("resize", away);
    window.addEventListener("scroll", away, true);
    return () => {
      window.removeEventListener("resize", away);
      window.removeEventListener("scroll", away, true);
    };
  }, [shown]);

  const pick = (place: Place) => {
    onChange(place.label);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!shown) {
      if (e.key === "ArrowDown" && query.length >= 2) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown")
      setActive((a) => Math.min(list.length - 1, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(-1, a - 1));
    else if (e.key === "Enter" && active >= 0) pick(list[active]);
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
  };

  return (
    <>
      <input
        ref={input}
        name={name}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={shown ? `${id}-list` : undefined}
        aria-activedescendant={
          shown && active >= 0 ? `${id}-${active}` : undefined
        }
        autoComplete="off"
        required
        maxLength={80}
        className={className}
      />
      {shown &&
        box &&
        createPortal(
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label="Places"
            onPointerLeave={() => setActive(-1)}
            style={{ top: box.top, left: box.left, width: box.width }}
            className="ui-pop absolute z-[80] rounded-[8px] border border-rule bg-white p-1 shadow-[0_12px_32px_rgba(16,24,40,0.14)]"
          >
            {list.map((place, i) => (
              <li
                key={place.label}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keeps the cursor in the box, so the list does not close before the click lands.
                onPointerDown={(e) => e.preventDefault()}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(place)}
                className={`text-body flex h-9 cursor-pointer items-center gap-2 rounded-[6px] px-2.5 ${
                  i === active ? "bg-panel-2" : ""
                }`}
              >
                <span className="shrink-0 text-ink">{place.name}</span>
                <span className="text-small min-w-0 truncate text-muted">
                  {place.detail}
                </span>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
