"use client";

import { PERIODS, periodLabel, type Period } from "@/lib/stats";
import { Select } from "./select";

/** The period every number on the page covers: the UI base's Select with the periods. Changing it recalculates in the browser. */
export function PeriodSelect({
  value,
  onChange,
  small = false,
}: {
  value: Period;
  onChange: (p: Period) => void;
  small?: boolean;
}) {
  return (
    <Select
      value={value}
      options={PERIODS.map((p) => ({
        value: p,
        label: `Last ${periodLabel(p)}`,
      }))}
      onChange={onChange}
      label="Period"
      small={small}
    />
  );
}
