# Trade-offs (Part 3 notes)

Bullet notes to talk from. Anything about Europa Biosite's real systems is an **ASSUMPTION**.

## What I deliberately did not build, and why

- **No real search engine.** The brief wants it runnable with `pnpm install && pnpm dev`. The `SearchService` interface is the seam, and the in-memory version has the same document shape as the index I would build.
- **No Medusa, Payload, PIM, queue or indexer.** Mocked behind clear boundaries (generator, `pricing.ts`, `/api/revalidate`). Building thin fakes of them would be volume, not decisions.
- **No ranking beyond field weights.** Target beats name beats attribute, plus catalogue numbers highest. No typo tolerance, stemming, synonyms or "did you mean". Relevance needs real search logs to tune, otherwise I am guessing.
- **No price or stock in the index.** So no sort by price or "in stock only" filter. Deliberate (see ARCHITECTURE 2.3), but it is a real feature gap.
- **Offset pagination, 24 per page.** Fine at PoC size, wrong at depth (see below).
- **Units of measure are only half modelled.** A variant is one **fixed pack** with a structured `amount` and `unit` (µg, mg, g, or a count of tests) plus a display label, so the product page can show price per mg or per test. I deliberately did not build:
  - **Variable-quantity selling** (by the gram, by the metre), where the customer chooses the amount. Medusa's docs describe fractional quantities (since v2.20.0) only for inventory levels, reservations and inventory kit items, and warn that "cart line item quantities must still be whole numbers". So by-weight selling would go through a variant linked to its inventory item with a decimal `required_quantity`, or a fixed set of pack variants. I have not read the full guides, so confirm before relying on it.
  - **Compound packs** such as a box of sheets of tablets (a box of 10 sheets of 10 tablets). That needs a pack hierarchy (outer pack, inner unit, units per pack), or Medusa's inventory kits.
  - **Unit conversion beyond mass and count** (volume, concentration), and **tiered or volume pricing**.
  - Why the line is here: size, language and assortment are three separate axes (what the pack is, how it is described, who sells it). Mixing them is how variant models go wrong.
- **No variant-level assortment.** A subsidiary sells a product or not. In Medusa the product-to-channel link is at product level too (checked in the v2 docs). A variant's availability in a storefront is decided by its `stocked_quantity` at the stock location linked to that storefront's sales channel, and only if the variant has `manage_inventory` on (off by default; when off, Medusa always treats the variant as in stock). `allow_backorder` is per variant, not per channel. So "this subsidiary does not sell this pack size" and "sold out" look the same unless modelled separately. Real life may sell only some pack sizes, so I would index `variants[].channels` fed from a deliberate source (a custom link or the PIM), not inferred from stock.
- **No auth, customer groups, basket or checkout.** Out of scope. `customerGroup` is in the pricing signature so contract pricing has a place to go.
- **No Playwright suite.** Unit tests cover the logic that matters. I checked routes by hand and with `curl` (status codes, headers, JSON-LD). An end-to-end test would be the first addition.
- **No translations or locale routing.** Currency and number formats follow the subsidiary, text is English only.
- **404 and 410 lookup uses the in-memory service inside `proxy.ts`.** Fine for a PoC. In production that must be a tiny key-value read, not a search call.

## What changes at 15M (SKUs or products)

First, confirm which: the brief says SKUs, I have also heard products (roughly 3 to 4 times as many SKUs). The index holds products, so it is 4M to 15M documents.

- **Measured, then extrapolated.** `pnpm bench` on one laptop-class machine: index build is linear (about 2 s per 100k products), heap about 2.7 MB per 1,000 products, and text-query p50 grows roughly linearly with catalogue size (1.3 ms at 3k, 15 ms at 30k, 61 ms at 100k). A **naive** straight-line extension to 15M products would be tens of GB of heap and multi-second queries. That is an extrapolation, not a measurement, but it shows why the in-memory approach stops being sensible somewhere in the low hundreds of thousands. An inverted index with real scoring, caching and shards is what the cluster gives us.
- **Cluster sizing and shards.** Size by document count and document size, then test. Starting point to validate: keep shards in the tens of GB, a few primaries with replicas for throughput and failover, and capacity for a full reindex alongside the live index (about double during the swap). **ASSUMPTION:** no real sizing numbers without load tests on real document sizes.
- **Deep pagination.** `from + size` gets expensive and is capped (10,000 by default). Use `search_after` with a point-in-time for sitemap generation and exports, and limit customer-facing depth (nobody pages to result 50,000; refine the filters instead).
- **Indexing throughput.** Bulk API with parallel workers, replicas off and refresh disabled for the initial load. Incremental updates batched. Plan the full-reindex window and measure it, because it is also the disaster-recovery time.
- **Facet cardinality.** High-cardinality facets (supplier, free-text attributes) are expensive. Cap shown values, use `eager_global_ordinals` carefully, and only facet attributes in the registry.
- **Sitemap generation becomes a batch job.** A few hundred files per host (50,000 URLs each) generated from the index with `search_after`, plus an incremental job for recent changes, written to object storage and served from the CDN. Not a route handler.
- **Cache size and tag cardinality.** Millions of product cache entries and tags. Needs a durable shared cache handler (not the default in-process one), a measured purge rate, and a plan for "purge everything" so a bad deploy cannot stampede the origin.
- **Prebuilding.** Only best sellers (from sales data) at build time. The rest are generated on first request. Building millions of pages in CI is a non-starter.
- **Memory in the app tier.** The in-process catalogue in this PoC does not scale. Nothing catalogue-sized may live in the Next.js process.

## Buy versus build

| Area | Position | Reason |
|---|---|---|
| Search engine | **Buy managed** Elasticsearch or OpenSearch (Elastic Cloud, or the cloud provider's managed service) | We want the engine's power (filters, aggregations, custom scoring) without running a cluster. Operating shards, upgrades and snapshots is not where this team adds value. **ASSUMPTION:** which cloud they are on decides the OpenSearch versus Elastic choice. |
| Hosted search (Algolia, Typesense) | **Evaluate, probably not** | Fast to start and strong relevance tooling, but cost scales with record count and traffic, so get a real quote at this volume before deciding. Typesense is RAM-bound. Per-subsidiary filtering, variant grouping and catalogue-number handling still need design either way. |
| Commerce, CMS | **As given:** Medusa, Payload | Stated in the brief. My work is the integration (events, assortment, price calls), not replacing them. |
| CDN and edge | **Buy** | Caching, TLS, DDoS protection and image optimisation are commodities. Needs tag-based purge. |
| Queue / event bus | **Buy managed** (Kafka-compatible or a cloud queue) | Reliability matters more than control. |
| Observability | **Buy** (any OpenTelemetry-compatible backend) | Instrument with OpenTelemetry so the vendor can change. |
| Indexing service, SearchService, catalogue-number logic, SEO rules | **Build** | This is the product's differentiator and domain knowledge. |

## Before production

- **Observability:** tracing from the browser through Next.js to search and Medusa, RED metrics per route, indexer lag, DLQ depth, cache hit rate, and alerts on all of them.
- **Load testing** at production-like volume against a real cluster, with a realistic query mix (replayed from real logs when they exist). Gates against the performance targets in ARCHITECTURE 2.10, including a failure run (search slow, pricing down).
- **Relevance tuning** with real search logs: zero-result queries, top queries, click-through. Judgement lists to stop regressions.
- **Security:** API rate limits and bot protection on search, input limits (query length, filter count), secrets management, signed webhooks, dependency scanning, and a review of what the revalidation endpoint exposes.
- **Accessibility audit** (WCAG 2.2 AA) of search, facets and product pages with real assistive technology.
- **Data quality gates** in the indexing pipeline: reject or flag products with missing names, duplicate catalogue numbers or unknown attribute values.
- **Real 404/410 data path**, localisation, and proper error pages.
- **Disaster recovery:** snapshot restore tested, full reindex time known, runbooks.
- **Costs:** index size per document, replicas, CDN egress, and per-request search cost with a budget.

## First months owning the platform

1. **Weeks 1 to 4, learn the data.** Profile PIM data quality: attribute consistency, units, duplicate or missing catalogue numbers, taxonomy, language coverage. It decides how good search can ever be, so I would measure it before building more.
2. **Get the first storefront live end to end,** with one subsidiary, real data, the real search engine and real Medusa prices. Thin vertical slice first, then widen.
3. **Put measurement in on day one:** search analytics, Core Web Vitals RUM, indexer health.
4. **Relevance feedback loop:** weekly review of top and zero-result queries with the Head of eCommerce, synonym and attribute fixes, then judgement lists.
5. **Analytics on zero-result searches** as a product signal: missing products, missing synonyms, catalogue-number formats we do not normalise yet.
6. **Then:** more subsidiaries, then price and stock filters if the logs show demand, then SEO programme (sitemaps, category pages, 410 handling) with Search Console data.

## Questions to ask them

- Is it 15M SKUs or 15M products? How many are actually active and sellable?
- Do subsidiaries need their own frontend code, or only their own domain and branding?
- Which PIM, and does it emit change events or only offer an API and exports?
- Does Medusa own assortment, or does the ERP? Is there per-customer contract pricing today?
- Are any products sold by variable quantity (by weight or length), or only in fixed packs? Are there compound packs (boxes of sheets of tablets)? Does the PIM hold structured units (amount plus unit) or free text like "100ug"?
- Do subsidiaries ever sell only some pack sizes of a product, and who decides? (In Medusa that is stock-driven per channel, so "not sold here" and "sold out" can be confused.) Is inventory tracked in Medusa (`manage_inventory` on) or in an ERP?
- Which languages must product content support, and who translates?
- Which cloud are they on, and what is the existing search or Elasticsearch experience in the team?
