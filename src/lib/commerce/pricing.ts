import { getCatalogue } from "../catalogue";
import { SUBSIDIARIES } from "../subsidiaries";
import { baseAmount } from "../units";
import type { SubsidiaryId } from "../types";

// Price and stock, per subsidiary and per SKU. This is deliberately a different
// module from the catalogue: it changes often, differs per subsidiary (and in
// real life per customer group), and must NEVER end up in a cache shared between
// subsidiaries. ASSUMPTION: in production this is a call to Medusa
// (price sets / price lists and inventory per stock location).

export type Availability = "in_stock" | "low_stock" | "backorder";

export interface Offer {
  sku: string;
  price: number;
  currency: "GBP" | "EUR" | "SEK";
  availability: Availability;
}

/** Demo switches to show failure handling: "fail" throws, "slow" exceeds the timeout. */
export type FailureMode = "fail" | "slow";

export interface PricingOptions {
  failureMode?: FailureMode;
  timeoutMs?: number;
  latencyMs?: number;
  // Not used by the mock. Real B2B contract pricing would hang off this.
  customerGroup?: string;
}

export function parseFailureMode(value: string | undefined | null): FailureMode | undefined {
  return value === "fail" || value === "slow" ? value : undefined;
}

// FNV-1a hash: gives each SKU a stable "random" number, so prices are the same
// on every run without storing a price table.
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Rough fixed FX rates from GBP, for mock data only.
const FX = { GBP: 1, EUR: 1.17, SEK: 13.4 } as const;

// How much a pack costs relative to the product's smallest pack. Price grows with
// amount^0.8, so a pack 10x the size costs about 6x: more in total, less per unit
// (a bulk discount). Looked up from the catalogue because, like in Medusa, a price
// belongs to a variant.
const BULK_EXPONENT = 0.8;
const globalForScale = globalThis as unknown as { __packScale?: Map<string, number> };
function packScale(sku: string): number {
  globalForScale.__packScale ??= new Map(
    getCatalogue().flatMap((p) => p.variants.map((v) => [v.sku, (baseAmount(v) / baseAmount(p.variants[0])) ** BULK_EXPONENT] as const)),
  );
  return globalForScale.__packScale.get(sku) ?? 1;
}

function mockOffer(channel: SubsidiaryId, sku: string): Offer {
  const { currency } = SUBSIDIARIES[channel];
  const productKey = sku.replace(/-\d+$/, ""); // SKU without its pack suffix
  const basePrice = 25 + (hash(productKey) % 40000) / 100;
  // Each subsidiary prices independently, so it is not just an FX conversion. The
  // factor is per product (not per pack) so per-unit prices fall consistently.
  const subsidiaryFactor = 0.92 + (hash(`${channel}|${productKey}`) % 17) / 100;
  const price = basePrice * packScale(sku) * FX[currency] * subsidiaryFactor;
  const stock = hash(`stock|${channel}|${sku}`) % 100;
  return {
    sku,
    price: Math.round(price * 100) / 100,
    currency,
    availability: stock < 60 ? "in_stock" : stock < 85 ? "low_stock" : "backorder",
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The "remote call". Stands in for Medusa. */
async function fetchOffers(channel: SubsidiaryId, skus: string[], opts: PricingOptions): Promise<Offer[]> {
  if (opts.failureMode === "slow") await sleep(10_000);
  else await sleep(opts.latencyMs ?? 80);
  if (opts.failureMode === "fail") throw new Error("Pricing service unavailable (demo failure)");
  return skus.map((sku) => mockOffer(channel, sku));
}

/**
 * Offers for a list of SKUs. NEVER throws: if the pricing service fails or is too
 * slow, it returns an empty map and the UI shows "Price on request". A missing
 * price must not break a product page that is otherwise fine.
 */
export async function getOffers(
  channel: SubsidiaryId,
  skus: string[],
  opts: PricingOptions = {},
): Promise<Map<string, Offer>> {
  const timeoutMs = opts.timeoutMs ?? 1500;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Pricing timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    const offers = await Promise.race([fetchOffers(channel, skus, opts), timeout]);
    return new Map(offers.map((o) => [o.sku, o]));
  } catch (error) {
    console.warn(`[pricing] falling back to "Price on request": ${(error as Error).message}`);
    return new Map();
  } finally {
    clearTimeout(timer);
  }
}
