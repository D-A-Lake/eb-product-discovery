import Link from "next/link";
import { getOffers, parseFailureMode, type Offer } from "@/lib/commerce/pricing";
import { AVAILABILITY_LABEL, formatPrice, formatUnitPrice } from "@/lib/format";
import { buildProductJsonLd, serialiseJsonLd } from "@/lib/seo";
import { unitPrice } from "@/lib/units";
import type { Product, SubsidiaryId } from "@/lib/types";

/**
 * Everything subsidiary-specific on the page: variant selector, price, stock and
 * the JSON-LD offers. It reads searchParams and calls the pricing service, so it
 * is NOT cached and streams in after the cached product content.
 */
export async function OfferPanel({
  product,
  subsidiary,
  searchParams,
}: {
  product: Product;
  subsidiary: SubsidiaryId;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const requested = [query.variant].flat()[0];
  const selected = product.variants.find((v) => v.sku === requested) ?? product.variants[0];

  // ?pricing=fail|slow is a demo switch for the failure path (see README).
  const failureMode = parseFailureMode([query.pricing].flat()[0] ?? process.env.PRICING_FAILURE_MODE);
  const offers = await getOffers(subsidiary, product.variants.map((v) => v.sku), { failureMode });
  const pricingDown = offers.size === 0;
  const selectedOffer = offers.get(selected.sku);

  const price = (offer: Offer | undefined) => (offer ? formatPrice(offer, subsidiary) : "Price on request");
  const stock = (offer: Offer | undefined) => (offer ? AVAILABILITY_LABEL[offer.availability] : "Contact us");

  return (
    <section aria-labelledby="buy-heading" className="rounded border border-slate-200 p-4">
      <h2 id="buy-heading" className="font-semibold">
        Pack sizes, price and availability
      </h2>

      <p className="mt-3 text-2xl font-bold" aria-live="polite">
        {price(selectedOffer)}
        <span className="ml-2 text-sm font-normal text-slate-600">
          {selected.packSize} · {stock(selectedOffer)}
        </span>
      </p>
      {pricingDown && (
        <p role="status" className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">
          Live pricing is temporarily unavailable. The product information is shown as normal; please request a quote.
        </p>
      )}

      <table className="mt-4 w-full text-left text-sm">
        <caption className="sr-only">Variants of {product.name}</caption>
        <thead className="text-slate-500">
          <tr>
            <th scope="col" className="py-1">Pack size</th>
            <th scope="col">Catalogue no.</th>
            <th scope="col">Price</th>
            {/* Per-unit price lets packs of different sizes be compared. Hidden on phones to keep the table narrow. */}
            <th scope="col" className="hidden sm:table-cell">Per unit</th>
            <th scope="col">Availability</th>
          </tr>
        </thead>
        <tbody>
          {product.variants.map((v) => {
            const isSelected = v.sku === selected.sku;
            return (
              <tr key={v.sku} className={`border-t border-slate-100 ${isSelected ? "bg-blue-50 font-semibold" : ""}`}>
                <th scope="row" className="py-2 font-medium">
                  {/* Variant links are nofollow: variants share one canonical URL, so crawlers need not follow them. */}
                  <Link href={`?variant=${encodeURIComponent(v.sku)}`} rel="nofollow" replace scroll={false} aria-current={isSelected ? "true" : undefined} className="text-blue-800 hover:underline">
                    {v.packSize}
                  </Link>
                </th>
                <td className="font-mono">{v.catalogueNumber}</td>
                <td>{price(offers.get(v.sku))}</td>
                <td className="hidden sm:table-cell">
                  {offers.get(v.sku) ? formatUnitPrice(unitPrice(v, offers.get(v.sku)!.price), offers.get(v.sku)!.currency, subsidiary) : "–"}
                </td>
                <td>{stock(offers.get(v.sku))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Offers are subsidiary-specific, so the JSON-LD lives here with them, not in the cached content. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serialiseJsonLd(buildProductJsonLd(product, subsidiary, offers)) }} />
    </section>
  );
}
