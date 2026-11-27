import type { Availability, Offer } from "./commerce/pricing";
import { publicUrl } from "./site";
import { SUBSIDIARIES } from "./subsidiaries";
import type { Product, SubsidiaryId } from "./types";

const SCHEMA_AVAILABILITY: Record<Availability, string> = {
  in_stock: "https://schema.org/InStock",
  low_stock: "https://schema.org/LimitedAvailability",
  backorder: "https://schema.org/BackOrder",
};

/** Canonical URL: one per PRODUCT. Variants are a query parameter and are never canonical. */
export const productUrl = (subsidiary: SubsidiaryId, slug: string) => publicUrl(subsidiary, `/p/${slug}`);

/** hreflang alternates: only subsidiaries that actually sell this product. */
export function hreflangAlternates(product: Product): Record<string, string> {
  return Object.fromEntries(product.channels.map((c) => [SUBSIDIARIES[c].locale, productUrl(c, product.slug)]));
}

/**
 * schema.org ProductGroup with one Product per variant (pack size).
 * Each variant has its SKU, mpn (the supplier catalogue number) and, when the
 * pricing service answered, an Offer. If pricing failed there is NO offer: we
 * never publish a made-up price.
 */
export function buildProductJsonLd(product: Product, subsidiary: SubsidiaryId, offers: Map<string, Offer>) {
  const url = productUrl(subsidiary, product.slug);
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    "@id": url,
    name: product.name,
    description: product.description,
    url,
    productGroupID: product.id,
    brand: { "@type": "Brand", name: product.supplier },
    variesBy: ["https://schema.org/size"],
    hasVariant: product.variants.map((v) => {
      const offer = offers.get(v.sku);
      return {
        "@type": "Product",
        name: `${product.name} (${v.packSize})`,
        sku: v.sku,
        mpn: v.catalogueNumber,
        size: v.packSize,
        url: `${url}?variant=${encodeURIComponent(v.sku)}`,
        ...(offer && {
          offers: {
            "@type": "Offer",
            price: offer.price.toFixed(2),
            priceCurrency: offer.currency,
            availability: SCHEMA_AVAILABILITY[offer.availability],
            url: `${url}?variant=${encodeURIComponent(v.sku)}`,
          },
        }),
      };
    }),
  };
}

/**
 * Serialise for a <script type="application/ld+json"> tag. "<" is escaped so
 * that product text containing "</script>" cannot close the tag early (an XSS
 * route, since product data comes from outside).
 */
export function serialiseJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
