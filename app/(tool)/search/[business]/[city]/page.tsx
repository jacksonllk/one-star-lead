import { Suspense } from "react";
import { sampleDataOn } from "@/lib/sample-data";
import { readsLimited } from "@/lib/context-sign-in";
import { loadSettings } from "@/lib/settings";
import { businessTypeById } from "@/lib/themes";
import { PageBar } from "@/app/ui/nav";
import { SearchView } from "@/app/ui/search-view";
import { SearchForm } from "@/app/ui/search-form";
import { loadSearch } from "../../load";

export default function ResultsPage({
  params,
}: PageProps<"/search/[business]/[city]">) {
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <Results params={params} />
    </Suspense>
  );
}

function ResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading results">
      <div className="px-(--gutter) pt-8 pb-5">
        <div className="ui-skeleton h-3 w-14" />
        <div className="ui-skeleton mt-3 h-8 w-72" />
      </div>
      <div className="flex h-10 items-center gap-6 border-b border-rule bg-status px-(--gutter)">
        <div className="ui-skeleton h-3 w-24" />
        <div className="ui-skeleton h-3 w-40" />
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="mx-(--gutter) flex h-[61px] items-center gap-4 border-b border-rule px-3"
        >
          <div className="ui-skeleton h-4 w-48" />
          <div className="ui-skeleton h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

async function Results({
  params,
}: {
  params: Promise<{ business: string; city: string }>;
}) {
  const { business, city, result, outdated, title } = await loadSearch(params);
  if (!result)
    return (
      <NotSearchedYet business={business} city={city} outdated={outdated} />
    );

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

function NotSearchedYet({
  business,
  city,
  outdated,
}: {
  business: string;
  city: string;
  outdated: boolean;
}) {
  return (
    <>
      <PageBar crumbs={[{ label: `${business} in ${city}` }]} />
      <div className="mx-auto w-full max-w-[760px] px-(--gutter) pt-10 pb-16">
        <h1 className="text-display font-semibold text-ink">
          {business} in {city}
        </h1>
        <p className="text-body mt-3 text-copy">
          {outdated
            ? "These results were saved by an older version of the app, so they can't be shown. Running the search again reads every business afresh."
            : "This search hasn't run yet, or its saved results expired after a day."}
        </p>
        <div className="mt-6">
          <SearchForm business={business} city={city} label="Run search" />
        </div>
      </div>
    </>
  );
}
