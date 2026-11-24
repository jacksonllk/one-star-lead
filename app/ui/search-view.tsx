"use client";

import { usePathname } from "next/navigation";
import type { SearchResult } from "@/lib/search";
import type { BusinessType } from "@/lib/themes";
import { BusinessView } from "./business-view";
import { ResultsView } from "./results-view";

export type SearchViewProps = {
  result: SearchResult;
  type: BusinessType;
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  sample: boolean;
  minReviews: number;
  maxReviews: number;
  senderName: string;
};

/**
 * One search, as the list or as one business, chosen from the address: /s/{business}/{city} is the list and
 * /s/{business}/{city}/{n} is business n. Both routes render this, so a reload or a shared link opens the right view,
 * and moving between them (SoftLink) happens in the browser without a server request.
 */
export function SearchView(props: SearchViewProps) {
  const pathname = usePathname();
  const n = pathname.split("/")[4];
  const index = n === undefined || n === "" ? null : Number(n);
  if (index !== null && props.result.leads.some((l) => l.index === index)) {
    return (
      <BusinessView
        key={index}
        result={props.result}
        type={props.type}
        index={index}
        nowIso={props.nowIso}
        defaultPeriod={props.defaultPeriod}
        reviewsPulled={props.reviewsPulled}
        senderName={props.senderName}
      />
    );
  }
  return (
    <ResultsView
      result={props.result}
      type={props.type}
      nowIso={props.nowIso}
      defaultPeriod={props.defaultPeriod}
      reviewsPulled={props.reviewsPulled}
      sample={props.sample}
      minReviews={props.minReviews}
      maxReviews={props.maxReviews}
    />
  );
}
