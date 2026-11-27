"use client";

import { PERIODS, periodLabel, type Period } from "@/lib/stats";
import { Select } from "./select";

/** The period every number on the page covers: the UI base's Select with the periods. Changing it recalculates in the browser. */
export function PeriodSelect({
  value,
  onChange,
  small = false,
  periods = PERIODS,
}: {
  value: Period;
  onChange: (p: Period) => void;
  small?: boolean;
  /** The periods this copy offers (periodsFor). */
  periods?: readonly Period[];
}) {
  return (
    <Select
      value={value}
      options={periods.map((p) => ({
        value: p,
        label: `Last ${periodLabel(p)}`,
      }))}
      onChange={onChange}
      label="Period"
      small={small}
    />
  );
}
