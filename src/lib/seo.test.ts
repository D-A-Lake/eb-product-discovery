import { describe, expect, it } from "vitest";
import { getOffers } from "./commerce/pricing";
import { buildProductJsonLd, hreflangAlternates, productUrl, serialiseJsonLd } from "./seo";
import type { Product } from "./types";

const product: Product = {
  id: "P1", slug: "anti-x-p1", name: "Anti-X </script> antibody", type: "antibody", target: "X", supplier: "Helix Reagents",
  description: "d", attributes: {}, channels: ["cambridge", "biomol"],
  variants: [
    { sku: "P1-1", catalogueNumber: "HX1-25UG", packSize: "25 µg", amount: 25, unit: "µg" },
    { sku: "P1-2", catalogueNumber: "HX1-100UG", packSize: "100 µg", amount: 100, unit: "µg" },
  ],
};

describe("JSON-LD", () => {
  it("is a ProductGroup with a Product per variant carrying sku, mpn and offer", async () => {
    const offers = await getOffers("cambridge", ["P1-1", "P1-2"], { latencyMs: 0 });
    const ld = buildProductJsonLd(product, "cambridge", offers);
    expect(ld["@type"]).toBe("ProductGroup");
    expect(ld.hasVariant).toHaveLength(2);
    expect(ld.hasVariant[1]).toMatchObject({ "@type": "Product", sku: "P1-2", mpn: "HX1-100UG" });
    expect(ld.hasVariant[1].offers).toMatchObject({ "@type": "Offer", priceCurrency: "GBP" });
  });

  it("publishes no offers when pricing is unavailable", () => {
    const ld = buildProductJsonLd(product, "cambridge", new Map());
    expect(ld.hasVariant.every((v) => !("offers" in v))).toBe(true);
  });

  it("escapes < so product text cannot close the script tag", () => {
    const json = serialiseJsonLd(buildProductJsonLd(product, "cambridge", new Map()));
    expect(json).not.toContain("<");
    expect(JSON.parse(json).name).toBe("Anti-X </script> antibody");
  });
});

describe("canonical and hreflang", () => {
  it("has one canonical per product (no variant) and hreflang only for selling subsidiaries", () => {
    expect(productUrl("cambridge", "anti-x-p1")).not.toContain("variant");
    expect(Object.keys(hreflangAlternates(product)).sort()).toEqual(["de-DE", "en-GB"]);
  });
});
