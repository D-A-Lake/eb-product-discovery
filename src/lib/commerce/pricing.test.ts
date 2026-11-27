import { describe, expect, it, vi } from "vitest";
import { getCatalogue } from "../catalogue";
import { unitPrice } from "../units";
import { getOffers } from "./pricing";

const quick = { latencyMs: 0 };

describe("getOffers", () => {
  it("returns stable, subsidiary-specific prices in the subsidiary's currency", async () => {
    const uk = await getOffers("cambridge", ["P000001-1"], quick);
    const again = await getOffers("cambridge", ["P000001-1"], quick);
    const de = await getOffers("biomol", ["P000001-1"], quick);
    expect(uk.get("P000001-1")).toEqual(again.get("P000001-1"));
    expect(uk.get("P000001-1")?.currency).toBe("GBP");
    expect(de.get("P000001-1")?.currency).toBe("EUR");
  });

  it("prices bigger packs higher in total but lower per unit, in every subsidiary", async () => {
    const product = getCatalogue().find((p) => p.variants.length === 5)!;
    for (const channel of ["cambridge", "biomol", "nordic"] as const) {
      const offers = await getOffers(channel, product.variants.map((v) => v.sku), quick);
      const totals = product.variants.map((v) => offers.get(v.sku)!.price);
      const perUnit = product.variants.map((v) => unitPrice(v, offers.get(v.sku)!.price).amount);
      expect(totals).toEqual([...totals].sort((a, b) => a - b));
      expect(perUnit).toEqual([...perUnit].sort((a, b) => b - a));
    }
  });

  it("returns no prices (instead of throwing) when the service fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const offers = await getOffers("cambridge", ["P000001-1"], { ...quick, failureMode: "fail" });
    expect(offers.size).toBe(0);
  });

  it("gives up after the timeout", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const offers = await getOffers("cambridge", ["P000001-1"], { failureMode: "slow", timeoutMs: 20 });
    expect(offers.size).toBe(0);
  });
});
