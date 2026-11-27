import { describe, expect, it } from "vitest";
import { generateCatalogue } from "./generate";

describe("generateCatalogue", () => {
  const catalogue = generateCatalogue({ seed: 1, products: 500 });

  it("is deterministic for a given seed", () => {
    expect(generateCatalogue({ seed: 1, products: 500 })).toEqual(catalogue);
    expect(generateCatalogue({ seed: 2, products: 500 })).not.toEqual(catalogue);
  });

  it("gives every product 2-5 variants", () => {
    for (const p of catalogue) {
      expect(p.variants.length).toBeGreaterThanOrEqual(2);
      expect(p.variants.length).toBeLessThanOrEqual(5);
    }
  });

  it("gives every variant a structured amount and unit, one kind of unit per product", () => {
    const kindOf = (unit: string) => (unit === "test" ? "count" : "mass");
    for (const p of catalogue) {
      expect(p.variants.every((v) => v.amount > 0)).toBe(true);
      expect(new Set(p.variants.map((v) => kindOf(v.unit))).size).toBe(1);
    }
  });

  it("keeps SKUs, catalogue numbers and slugs unique", () => {
    const skus = catalogue.flatMap((p) => p.variants.map((v) => v.sku));
    const cats = catalogue.flatMap((p) => p.variants.map((v) => v.catalogueNumber));
    expect(new Set(skus).size).toBe(skus.length);
    expect(new Set(cats).size).toBe(cats.length);
    expect(new Set(catalogue.map((p) => p.slug)).size).toBe(catalogue.length);
  });

  it("sells every product in at least one subsidiary, but not all in every one", () => {
    expect(catalogue.every((p) => p.channels.length > 0)).toBe(true);
    expect(catalogue.some((p) => !p.channels.includes("nordic"))).toBe(true);
  });
});
