"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { search, type SearchState } from "../actions";
import { PlaceInput } from "./place-input";
import { button, chip } from "./styles";

/**
 * One search bar: the Business and City fields side by side and the button inside the bar, like a booking site's search.
 * On a phone the fields stack and the button spans the width. The search runs only on submit (Enter or the button),
 * never while typing, because each search calls a paid API. The City box suggests places as you type. Both boxes keep
 * what was typed when the search fails or asks which place was meant. In sign-in mode, a visitor who is not signed in
 * goes straight to context.dev to sign in or sign up, and comes back to this form with their words filled in.
 */
export function SearchForm({
  business = "",
  city = "",
  label = "Find leads",
  autoFocus = false,
}: {
  business?: string;
  city?: string;
  label?: string;
  /** The cursor starts in the Business box with its words selected, so typing replaces them (the Find leads box). */
  autoFocus?: boolean;
}) {
  const [state, action, pending] = useActionState<SearchState, FormData>(
    search,
    { error: null },
  );
  // A full page load, because the sign-in leaves this site for context.dev. The button keeps its spinner until then.
  const leaving = Boolean(state.signIn);
  useEffect(() => {
    if (state.signIn) window.location.assign(state.signIn);
  }, [state.signIn]);
  const [businessText, setBusinessText] = useState(business);
  const [cityText, setCityText] = useState(city);
  const form = useRef<HTMLFormElement>(null);

  return (
    <form ref={form} action={action} className="@container">
      <div className="ui-field flex flex-col rounded-[10px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] @lg:flex-row @lg:items-center">
        <Field label="Business">
          <input
            name="business"
            value={businessText}
            onChange={(e) => setBusinessText(e.target.value)}
            placeholder="plumbers"
            autoFocus={autoFocus}
            // The Find leads box starts with the words selected, so typing replaces them.
            onFocus={autoFocus ? (e) => e.currentTarget.select() : undefined}
            autoComplete="off"
            required
            maxLength={80}
            className={INPUT}
          />
        </Field>
        <span
          aria-hidden
          className="mx-4 h-px bg-rule @lg:mx-0 @lg:my-2.5 @lg:h-auto @lg:w-px @lg:self-stretch"
        />
        <Field label="City">
          <PlaceInput
            name="city"
            value={cityText}
            onChange={setCityText}
            placeholder="Austin, TX"
            className={INPUT}
          />
        </Field>
        <div className="p-1.5 pt-0 @lg:pt-1.5">
          <button
            type="submit"
            disabled={pending || leaving}
            className={`${button.primaryLarge} w-full min-w-[124px] disabled:opacity-80 @lg:w-auto`}
          >
            {pending || leaving ? (
              <span className="ui-spinner" aria-label="Searching" />
            ) : (
              <span className="btn-label">{label}</span>
            )}
          </button>
        </div>
      </div>
      <p aria-live="polite" className="text-small mt-2 min-h-5">
        {pending ? (
          <span className="text-muted">Finding businesses on Google Maps…</span>
        ) : state.error ? (
          <span className="text-warn">{state.error}</span>
        ) : null}
      </p>
      {!pending && state.choices && (
        // One click picks the place and runs the search.
        <div className="mt-1 flex flex-wrap gap-1.5">
          {state.choices.map((place) => (
            <button
              key={place.label}
              type="button"
              onClick={() => {
                flushSync(() => setCityText(place.label));
                form.current?.requestSubmit();
              }}
              className={chip(false)}
            >
              {place.label}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

const INPUT =
  "text-body w-full bg-transparent text-ink outline-none placeholder:text-muted";

/** A label above its box, both inside the bar. The whole field is the click target. */
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-1 cursor-text flex-col justify-center gap-0.5 px-4 py-2.5">
      <span className="text-small font-semibold text-ink">{label}</span>
      {children}
    </label>
  );
}
