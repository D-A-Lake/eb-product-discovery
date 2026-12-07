import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FacetList } from "@/components/facet-list";
import { Pagination } from "@/components/pagination";
import { ProductCard } from "@/components/product-card";
import { getOffers, parseFailureMode } from "@/lib/commerce/pricing";
import { getSearchService } from "@/lib/search";
import { parseSearchState } from "@/lib/search-url";
import { publicUrl } from "@/lib/site";
import { isSubsidiaryId } from "@/lib/subsidiaries";

const PAGE_SIZE = 24;

// Search results are per-request and must not be indexed. The canonical tag
// points every filtered or paged variant at the unfiltered search URL.
export async function generateMetadata({ params }: PageProps<"/[subsidiary]/search">): Promise<Metadata> {
  const { subsidiary } = await params;
  if (!isSubsidiaryId(subsidiary)) return {};
  return {
    title: "Search",
    robots: { index: false, follow: true },
    alternates: { canonical: publicUrl(subsidiary, "/search") },
  };
}

async function Results({ params, searchParams }: PageProps<"/[subsidiary]/search">) {
  const { subsidiary } = await params;
  if (!isSubsidiaryId(subsidiary)) notFound();
  const raw = await searchParams;
  const state = parseSearchState(raw);
  const search = getSearchService();

  // Scientists paste catalogue numbers. An exact match skips the list and opens
  // the product with that pack size selected. (Because results stream, this
  // redirect is delivered client-side; fine for a noindex page.)
  if (state.q && state.page === 1 && Object.keys(state.filters).length === 0) {
    const hit = await search.lookupCatalogueNumber(subsidiary, state.q);
    if (hit) redirect(`/${subsidiary}/p/${hit.product.slug}?variant=${encodeURIComponent(hit.variantSku)}`);
  }

  const result = await search.search({ channel: subsidiary, q: state.q, filters: state.filters, page: state.page, pageSize: PAGE_SIZE });

  // Prices are NOT in the search index: one batched pricing call for this page's SKUs.
  const failureMode = parseFailureMode([raw.pricing].flat()[0] ?? process.env.PRICING_FAILURE_MODE);
  const offers = await getOffers(subsidiary, result.hits.flatMap((h) => h.variants.map((v) => v.sku)), { failureMode });

  return (
    <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
      {/* On a phone the results come first and filters follow (order-2); on desktop filters sit on the left. */}
      <aside id="filters" className="order-2 md:order-1">
        <FacetList facets={result.facets} state={state} subsidiary={subsidiary} />
      </aside>
      <section className="order-1 md:order-2">
        <h1 className="text-xl font-bold">
          {result.total} {result.total === 1 ? "product" : "products"}
          {state.q && <> for “{state.q}”</>}
        </h1>
        <a href="#filters" className="mt-1 inline-block text-sm text-blue-800 underline md:hidden">
          Filter results ↓
        </a>
        {result.total === 0 ? (
          <p className="mt-4 text-slate-600">No products found. Try a shorter query or remove a filter.</p>
        ) : (
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {result.hits.map((hit) => (
              <ProductCard key={hit.id} hit={hit} offers={offers} subsidiary={subsidiary} />
            ))}
          </ul>
        )}
        <Pagination total={result.total} pageSize={PAGE_SIZE} state={state} subsidiary={subsidiary} />
      </section>
    </div>
  );
}

export default function SearchPage(props: PageProps<"/[subsidiary]/search">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Searching…</p>}>
      <Results {...props} />
    </Suspense>
  );
}
