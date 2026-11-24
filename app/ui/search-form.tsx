"use client";

import { useActionState } from "react";
import { search, type SearchState } from "../actions";
import { button } from "./styles";

/**
 * One search bar: the Business and City fields side by side and the button inside the bar, like a booking site's search.
 * On a phone the fields stack and the button spans the width. The search runs only on submit (Enter or the button),
 * never while typing, because each search calls a paid API.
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

  return (
    <form action={action} className="@container">
      <div className="ui-field flex flex-col rounded-[10px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] @lg:flex-row @lg:items-center">
        <Field
          name="business"
          label="Business"
          placeholder="plumbers"
          value={business}
          autoFocus={autoFocus}
        />
        <span
          aria-hidden
          className="mx-4 h-px bg-rule @lg:mx-0 @lg:my-2.5 @lg:h-auto @lg:w-px @lg:self-stretch"
        />
        <Field name="city" label="City" placeholder="Austin, TX" value={city} />
        <div className="p-1.5 pt-0 @lg:pt-1.5">
          <button
            type="submit"
            disabled={pending}
            className={`${button.primaryLarge} w-full min-w-[124px] disabled:opacity-80 @lg:w-auto`}
          >
            {pending ? (
              <span className="ui-spinner" aria-label="Searching" />
            ) : (
              <span className="btn-label">{label}</span>
            )}
          </button>
        </div>
      </div>
      <p aria-live="polite" className="text-small mt-2 min-h-5">
        {pending ? (
          <span className="text-muted">
            Reading the recent reviews of up to 10 businesses. This can take a
            minute.
          </span>
        ) : state.error ? (
          <span className="text-warn">{state.error}</span>
        ) : null}
      </p>
    </form>
  );
}

/** A label above its input, both inside the bar. The whole box is the click target. */
function Field({
  name,
  label,
  placeholder,
  value,
  autoFocus = false,
}: {
  name: string;
  label: string;
  placeholder: string;
  value: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-1 cursor-text flex-col justify-center gap-0.5 px-4 py-2.5">
      <span className="text-small font-semibold text-ink">{label}</span>
      <input
        name={name}
        defaultValue={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={autoFocus ? (e) => e.currentTarget.select() : undefined}
        autoComplete="off"
        required
        maxLength={80}
        className="text-body w-full bg-transparent text-ink outline-none placeholder:text-muted"
      />
    </label>
  );
}
