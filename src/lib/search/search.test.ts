import { describe, expect, it } from "vitest";
import { generateCatalogue } from "../catalogue/generate";
import { MemorySearchService } from "./memory-search-service";
import { normaliseCatalogueNumber } from "./normalise";
import type { Product } from "../types";

const products = generateCatalogue({ seed: 7, products: 800 });
const service = new MemorySearchService(products);

describe("variant grouping", () => {
  it("returns one hit per product, never one per variant", async () => {
    const res = await service.search({ channel: "cambridge", q: "antibody", pageSize: 1000 });
    const ids = res.hits.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(res.total).toBe(ids.length);
    expect(res.hits.every((h) => h.variants.length >= 2)).toBe(true);
  });
});

describe("catalogue numbers", () => {
  it("normalises case, spaces, hyphens and dashes", () => {
    expect(normaliseCatalogueNumber("hx1042-100ug")).toBe("HX1042100UG");
    expect(normaliseCatalogueNumber(" HX 1042 100UG ")).toBe("HX1042100UG");
    expect(normaliseCatalogueNumber("HX1042–100UG")).toBe("HX1042100UG");
  });

  it("finds the product and the exact variant from a messy paste", async () => {
    const product = products.find((p) => p.channels.includes("cambridge"))!;
    const variant = product.variants[1];
    const messy = variant.catalogueNumber.toLowerCase().replace("-", " - ");
    const hit = await service.lookupCatalogueNumber("cambridge", messy);
    expect(hit?.product.id).toBe(product.id);
    expect(hit?.variantSku).toBe(variant.sku);
  });

  it("does not resolve a product the subsidiary does not sell", async () => {
    const product = products.find((p) => !p.channels.includes("nordic"))!;
    expect(await service.lookupCatalogueNumber("nordic", product.variants[0].catalogueNumber)).toBeNull();
  });
});

describe("assortment", () => {
  it("only returns products sold by the requested subsidiary", async () => {
    for (const channel of ["cambridge", "biomol", "nordic"] as const) {
      const res = await service.search({ channel, pageSize: 5000 });
      const sold = products.filter((p) => p.channels.includes(channel)).length;
      expect(res.total).toBe(sold);
    }
  });
});

describe("disjunctive facets", () => {
  const tiny: Product[] = ["Rabbit", "Rabbit", "Mouse", "Goat"].map((host, i) => ({
    id: `T${i}`, slug: `t${i}`, name: `Anti-EGFR ${i}`, type: "antibody", target: "EGFR", supplier: "S",
    description: "", channels: ["cambridge"],
    attributes: { host: [host], clonality: [i === 0 ? "Monoclonal" : "Polyclonal"] },
    variants: [{ sku: `T${i}-1`, catalogueNumber: `X${i}-1`, packSize: "1 mg", amount: 1, unit: "mg" }],
  }));
  const small = new MemorySearchService(tiny);

  it("counts a facet ignoring its own selection, but respecting other facets", async () => {
    const res = await small.search({ channel: "cambridge", filters: { type: ["antibody"], host: ["Rabbit"], clonality: ["Polyclonal"] } });
    const host = Object.fromEntries(res.facets.find((f) => f.key === "host")!.values.map((v) => [v.value, v.count]));
    // Host counts see only the Polyclonal filter: Rabbit 1 (T1), Mouse 1, Goat 1.
    expect(host).toEqual({ Rabbit: 1, Mouse: 1, Goat: 1 });
    expect(res.total).toBe(1); // results still honour both filters
  });
});

describe("partial catalogue numbers", () => {
  it("ranks the product first when the pack-size suffix is missing", async () => {
    const product = products.find((p) => p.channels.includes("cambridge"))!;
    const base = product.variants[0].catalogueNumber.split("-")[0]; // e.g. "HX1042"
    const res = await service.search({ channel: "cambridge", q: base });
    expect(res.hits[0].id).toBe(product.id);
  });
});
