"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import type { SearchResult } from "@/lib/search";
import type { BusinessType } from "@/lib/themes";
import { BusinessView } from "./business-view";
import { PageBar } from "./nav";
import { useLiveSearch } from "./reading";
import { ResultsView } from "./results-view";
import { text } from "./styles";

export type SearchViewProps = {
  result: SearchResult;
  /** The search's name in the sidebar, for the top bar. */
  title: string;
  type: BusinessType;
  nowIso: string;
  defaultPeriod: number;
  reviewsPulled: number;
  /** Reads are cut short (the sign-in demo, readsLimited): fewer periods, and the pages say what a self-hosted copy reads. */
  limited: boolean;
  sample: boolean;
  minReviews: number;
  maxReviews: number;
  readBatch: number;
  senderName: string;
};

/**
 * One search, as the list or as one business, chosen from the address: /search/{business}/{city} is the list and
 * /search/{business}/{city}/{n} is business n. Both routes render this, so a reload or a shared link opens the right view,
 * and moving between them (SoftLink) happens in the browser without a server request.
 */
export function SearchView(props: SearchViewProps) {
  const router = useRouter();
  const reload = useCallback(() => router.refresh(), [router]);
  const { result, reading } = useLiveSearch(props.result, reload);
  const pathname = usePathname();
  const n = pathname.split("/")[4];
  const index = n === undefined || n === "" ? null : Number(n);
  const kept =
    index === null ? undefined : result.kept.find((k) => k.index === index);
  if (kept && result.leads.some((l) => l.index === kept.index)) {
    return (
      <BusinessView
        key={kept.index}
        result={result}
        type={props.type}
        index={kept.index}
        nowIso={props.nowIso}
        defaultPeriod={props.defaultPeriod}
        reviewsPulled={props.reviewsPulled}
        limited={props.limited}
        senderName={props.senderName}
        title={props.title}
        minReviews={props.minReviews}
        maxReviews={props.maxReviews}
      />
    );
  }
  if (kept) {
    const failed = result.failed.includes(kept.index);
    return (
      <>
        <PageBar
          crumbs={[
            {
              label: props.title,
              href: pathname.slice(0, pathname.lastIndexOf("/")),
              soft: true,
            },
            { label: kept.business.name },
          ]}
        />
        <div
          className="mx-auto w-full max-w-[1200px] px-(--gutter) pt-3 pb-10"
          aria-busy={!failed}
        >
          <h1 className={`${text.title} truncate`}>{kept.business.name}</h1>
          <p className={`${text.body} mt-3`}>
            {failed
              ? "This business's reviews could not be checked. Run the search again to try once more."
              : "Checking this business's reviews…"}
          </p>
          {!failed && <div className="ui-skeleton mt-6 h-72 rounded-[8px]" />}
        </div>
      </>
    );
  }
  return (
    <ResultsView
      result={result}
      type={props.type}
      nowIso={props.nowIso}
      defaultPeriod={props.defaultPeriod}
      reviewsPulled={props.reviewsPulled}
        limited={props.limited}
      sample={props.sample}
      minReviews={props.minReviews}
      maxReviews={props.maxReviews}
      readBatch={props.readBatch}
      reading={reading}
      title={props.title}
    />
  );
}
