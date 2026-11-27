import { describe, expect, it, vi } from "vitest";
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
