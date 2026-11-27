// Rough local benchmark of the IN-MEMORY search service at growing catalogue sizes.
//   pnpm bench              (sizes 3k, 30k, 100k products)
//   pnpm bench 3000 500000  (your own sizes)
//
// What this is: a way to see the SHAPE of the curve (index build, memory, query
// latency) and where in-process search stops being sensible.
// What it is NOT: evidence about 15M. That needs a real Elasticsearch/OpenSearch
// cluster and a load-test tool (see docs/TRADEOFFS.md).
import { generateCatalogue } from "../src/lib/catalogue/generate";
import { MemorySearchService } from "../src/lib/search/memory-search-service";

const sizes = process.argv.slice(2).map(Number).filter(Boolean);
if (sizes.length === 0) sizes.push(3_000, 30_000, 100_000);

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
const mb = (bytes: number) => Math.round(bytes / 1024 / 1024);

for (const size of sizes) {
  const products = generateCatalogue({ products: size });
  const before = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const service = new MemorySearchService(products);
  const buildMs = performance.now() - t0;
  const heapMb = mb(process.memoryUsage().heapUsed - before);

  // A small, fixed query mix: text, catalogue number, text + facet filters.
  const sampleNumbers = products.filter((_, i) => i % 97 === 0).map((p) => p.variants[0].catalogueNumber.toLowerCase());
  const mix: { name: string; run: (i: number) => Promise<unknown> }[] = [
    { name: "text", run: (i) => service.search({ channel: "cambridge", q: ["egfr", "rabbit monoclonal", "tnf-alpha elisa", "il-6"][i % 4] }) },
    { name: "catalogue", run: (i) => service.lookupCatalogueNumber("cambridge", sampleNumbers[i % sampleNumbers.length]) },
    { name: "facets", run: () => service.search({ channel: "cambridge", q: "egfr", filters: { type: ["antibody"], host: ["Rabbit"] } }) },
  ];

  const rows: string[] = [];
  for (const { name, run } of mix) {
    await run(0); // warm-up
    const times: number[] = [];
    for (let i = 0; i < 200; i++) {
      const start = performance.now();
      await run(i);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    rows.push(`${name} p50 ${percentile(times, 0.5).toFixed(2)}ms p95 ${percentile(times, 0.95).toFixed(2)}ms`);
  }
  console.log(`${size.toLocaleString()} products (${products.reduce((n, p) => n + p.variants.length, 0).toLocaleString()} SKUs): build ${buildMs.toFixed(0)}ms, +${heapMb}MB heap | ${rows.join(" | ")}`);
}
