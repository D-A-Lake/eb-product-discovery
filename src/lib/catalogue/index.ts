import { generateCatalogue } from "./generate";
import type { Product } from "../types";

// Built once per server process. In production this data would come from the
// PIM via the indexing service; here the generator stands in for it.
// CATALOGUE_SIZE lets us grow the data for local benchmarking (see scripts/bench.ts).
const globalForCatalogue = globalThis as unknown as { __catalogue?: Product[] };

export function getCatalogue(): Product[] {
  globalForCatalogue.__catalogue ??= generateCatalogue({
    products: Number(process.env.CATALOGUE_SIZE) || 3000,
  });
  return globalForCatalogue.__catalogue;
}
