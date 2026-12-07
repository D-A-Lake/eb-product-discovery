import { cacheLife, cacheTag } from "next/cache";
import { getSearchService } from "../search";

/**
 * Shared product content: name, attributes, description, variants and which
 * subsidiaries sell it. It is identical for every subsidiary, so the cache key
 * is just the slug and ONE entry serves all storefronts.
 *
 * Price and stock are intentionally not part of this (see commerce/pricing.ts).
 *
 * Invalidation: a PIM change event calls revalidateTag("product:<slug>")
 * (see app/api/revalidate). Until then the entry lives for days. Stale content is
 * served while a refresh runs, so a PIM or search outage does not take pages down.
 */
export async function getProduct(slug: string) {
  "use cache";
  cacheTag(`product:${slug}`);
  cacheLife("days");
  return getSearchService().getProductBySlug(slug);
}
