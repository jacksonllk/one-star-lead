import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadSettings } from "@/lib/settings";
import { businessTypeById } from "@/lib/themes";
import { sampleDataOn } from "@/lib/sample-data";
import { readsLimited } from "@/lib/context-sign-in";
import { SearchView } from "@/app/ui/search-view";
import { loadSearch } from "../../../load";

export default function BusinessPage({
  params,
}: PageProps<"/search/[business]/[city]/[n]">) {
  return (
    <Suspense fallback={<BusinessSkeleton />}>
      <BusinessContent params={params} />
    </Suspense>
  );
}

function BusinessSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the business">
      <div className="px-(--gutter) pt-6 pb-5">
        <div className="ui-skeleton h-3 w-40" />
        <div className="ui-skeleton mt-3 h-8 w-64" />
      </div>
      <div className="flex h-10 items-center gap-6 border-b border-rule bg-status px-(--gutter)">
        <div className="ui-skeleton h-3 w-20" />
        <div className="ui-skeleton h-3 w-24" />
        <div className="ui-skeleton h-3 w-44" />
      </div>
      <div className="grid gap-6 px-(--gutter) py-6 md:grid-cols-2">
        <div className="ui-skeleton h-72 rounded-[8px]" />
        <div className="ui-skeleton h-96 rounded-[8px]" />
      </div>
    </div>
  );
}

async function BusinessContent({
  params,
}: {
  params: Promise<{ business: string; city: string; n: string }>;
}) {
  const { n } = await params;
  const { result, title } = await loadSearch(params);
  const index = Number(n);
  if (!result || !result.kept.some((k) => k.index === index)) notFound();
  const settings = loadSettings();
  return (
    <SearchView
      result={result}
      title={title ?? `${result.business} in ${result.city}`}
      type={businessTypeById(result.typeId)}
      nowIso={new Date().toISOString()}
      defaultPeriod={settings.recentMonths}
      reviewsPulled={settings.reviewsPulled}
      limited={readsLimited()}
      sample={sampleDataOn()}
      minReviews={settings.minReviews}
      maxReviews={settings.maxReviews}
      readBatch={settings.readBatch}
      senderName={settings.senderName}
    />
  );
}
