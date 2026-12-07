# Proposed solution: product discovery and product pages at scale

Part 1 of the technical task. It covers the decisions that matter, each with the reason and the alternative I rejected. The proof of concept in this repo implements the parts marked **PoC**.

**How to read the labels.** Anything stated in the brief is a *fact*. Everything I say about Europa Biosite's real systems (PIM vendor, Medusa setup, volumes) is an **ASSUMPTION** and is labelled, because I only know what the brief tells me.

**Scale.** The brief says "about 15 million SKUs". I have also seen it described as 15 million *products* with variants, which is roughly 3 to 4 times larger (about 50M SKUs at ~3.5 variants each). The design below is the same either way, because the index holds **products, not SKUs**. Only the sizing changes, so I treat the number as a parameter to confirm.

## 1. Data flow

```mermaid
flowchart LR
    PIM[(PIM<br/>product master data)] -->|change events| BUS[Outbox + event queue]
    MED[Medusa<br/>assortment, prices, stock<br/>one sales channel per subsidiary] -->|assortment events| BUS
    BUS --> IDX[Indexing service<br/>idempotent consumer]
    IDX -->|versioned bulk writes| ES[(Elasticsearch / OpenSearch<br/>alias: products)]
    IDX -. failed after retries .-> DLQ[Dead-letter queue + alert]
    REC[Nightly reconciliation] -. compare and repair .-> ES
    REC -. reads .-> PIM

    PAY[Payload CMS<br/>editorial content] -->|publish webhook| REV[Revalidation worker]
    BUS --> REV
    REV -->|POST /api/revalidate<br/>revalidateTag product:slug| NEXT

    subgraph Storefront
      CDN[CDN] --> NEXT[Next.js app<br/>one codebase, host maps to subsidiary]
      NEXT --> SS[SearchService<br/>server side only]
    end
    SS --> ES
    NEXT -->|live price + stock<br/>per subsidiary and customer group| MED
    NEXT -->|content| PAY
    USER((Browser)) --> CDN
```

**PoC:** the generator stands in for the PIM, `MemorySearchService` for Elasticsearch, `commerce/pricing.ts` for Medusa, and `/api/revalidate` for the webhook. Payload, the queue and the reconciliation job are documented only.

## 2. Decisions

### 2.1 Index document: one per product, variants inside, `channels` array

| | |
|---|---|
| **Choice** | One document per **product**. Subsidiaries that sell it are a `channels` keyword array. Variants are in `_source` for display, and their searchable parts (catalogue numbers, SKUs, pack sizes) are top-level multi-valued keyword fields. |
| **Why** | The customer wants products, not SKUs, so there is no collapse step at query time. Facet counts are per product by construction. Assortment is a cheap `term` filter. Document count is the product count, not 3 to 4 times that. |
| **Rejected: one doc per SKU + `collapse`** | Needs grouping on every query, inflates facet counts (a product with 5 pack sizes counts 5 times), and makes deep paging and `inner_hits` expensive. At this size that is a lot of work to recreate something the document shape gives for free. |
| **Rejected: one doc (or index) per subsidiary** | Price and stock are not indexed (2.3), so the copies would be identical apart from the channel: 3x the storage and 3x the reindex work. I would revisit it only if subsidiaries need genuinely different content, for example separate translated names per language (**ASSUMPTION:** they may, so localised fields such as `name.de` are the first thing I would check). |
| **Rejected: `nested` variants** | Each nested object is a hidden Lucene document, so it multiplies document count and slows aggregations. Variants here differ only by pack size and catalogue number, so I never need "same variant matches A and B". If I later index variant-level stock, that is when `nested` becomes worth its cost. |

### 2.2 Catalogue numbers and product-type attributes

- **Catalogue numbers.** Every variant's number is stored on the parent as a `keyword` with a normaliser (uppercase, strip everything except letters and digits). Scientists paste numbers from papers and emails as `ab-1234`, `AB 1234` or with an en dash, so all of these must hit. Query order: exact normalised `term` (very high boost, and the storefront jumps straight to the product with `?variant=`), then a `prefix` match for partial numbers ("HX1042" without the pack size). **PoC:** `normaliseCatalogueNumber`, an exact map, plus prefix search through the term index.
- **Per-type attributes without a mapping explosion.** Antibodies have host and reactivity; ELISA kits have sensitivity and sample type. A new field per attribute can blow past the mapping limit (default 1,000 fields) and slows cluster-state updates. My choice: an **attribute registry per product type** (PoC: `catalogue/attributes.ts`) decides which attributes are facetable. Only those become `keyword` fields, through one dynamic template on `attributes.*`. Everything else stays in `_source`. The registry also drives which facets the UI shows.
  - **Rejected: nested key/value pairs** (`[{key, value}]`). Mapping size is constant, but every pair is a hidden document (about 15 per product), and facet aggregations need nested-then-filter-then-terms. Slower and harder to reason about.
  - **Fallback if the registry cannot be controlled** (for example, thousands of supplier-specific attributes): the `flattened` field type (OpenSearch: `flat_object`). One mapping entry, at the cost of no per-key numeric ranges and fewer aggregation options. **Verify** the aggregation support on the chosen engine before relying on it.
- **Pack sizes and units.** Each variant carries a display label and a structured `amount` plus `unit`, kept in `_source` (not separate documents), so pages can show a unit price and the PIM's free text ("100ug") is parsed once at indexing time, not at display time. Comparisons only happen within one kind of unit (mass or count). **Not covered:** products sold by variable quantity and compound packs; see `TRADEOFFS.md`.
- **Facets and relevance.** Disjunctive counts use `post_filter` plus one filter aggregation per facet (PoC: `buildFacets`). Attribute facets only appear when the results contain a single product type; with mixed types the user picks a type first.

### 2.3 Indexed versus fetched live

The line: **anything that decides *whether and how* a product matches is indexed. Anything that decides *what it costs and whether it is available right now* is fetched live.**

- **Indexed:** names, targets, attributes, catalogue numbers, channels, product status.
- **Live (Medusa, per request):** price and stock for the subsidiary, and later the customer group. Prices change often, differ per subsidiary and customer, and a stale price on a B2B site is worse than a slow one.
- **The known trade-off:** sorting by price, a price filter and an "in stock only" filter need indexed values. If the business needs them, I would add a **coarse** denormalised copy per channel (a price band, an `in_stock` flag) fed by Medusa events, accepting a small staleness window for *filtering and sorting only*, and still show the live value on the page. I would not build this until a real search log shows people want it.

### 2.4 Subsidiaries and pricing

- **Assortment** is a filter field (2.1). **PoC:** `channels` plus `byChannel`, applied before text search, so nothing can leak across subsidiaries. A product a subsidiary does not sell gets a real 404.
- **Prices per subsidiary and per customer group** (B2B contract pricing) are never part of a shared cache entry. **PoC:** the cached content function takes only the slug, and the price call takes `{subsidiary}` with `customerGroup` already in its signature. **Checked against the Medusa v2 docs (v2.23.1; the rest of their setup is still an assumption):** a sales channel scopes product availability (a product-to-channel link), carts, orders, and stock via links to stock locations; a publishable API key scopes a storefront request to its channel(s). The Pricing module docs do **not** mention sales channels: a price is picked by a context of key-value rules (for example `currency_code`, `region_id`), and price lists add conditions such as a customer group. So "price per subsidiary" would be carried by region and currency (each subsidiary already has its own currency), a price list, or a custom rule key we pass in. Which one fits is a question for their commerce team.
  - **Variant-level assortment (checked in the same docs):** Medusa's product-to-channel link is product level. A variant's storefront availability comes from its stock at the stock locations linked to the channel, and only when `manage_inventory` is on (off, it is always in stock). So a subsidiary that sells only some pack sizes needs a deliberate source for it; stock alone cannot tell "not sold" from "sold out". The PoC models product-level assortment only.

### 2.5 Next.js application structure

- **One codebase, one deployment, many domains.** `proxy.ts` maps `shop.<subsidiary>.example` to the `/[subsidiary]` route group, so each subsidiary gets its own domain, theme and currency from shared components. **PoC:** implemented, with path URLs working on localhost.
- **Open question for Europa Biosite:** do subsidiaries need their own *frontend teams and code*, or only their own domain and branding? The brief says "a common platform", so I assume the latter. The headless backend would allow the former later, at the cost of duplicated work, drifting SEO and search quality, and harder group governance. Worth settling early.
- **Server-side API layer.** Browsers never talk to Elasticsearch or Medusa. Pages and route handlers call `SearchService` and the pricing service on the server, which keeps credentials private, lets us cap query cost (page size, allowed filters) and means the search engine can be swapped without touching a component. **PoC:** one interface, one in-memory implementation, one line in `search/index.ts` to swap.

### 2.6 Rendering and caching per page type

| Page | Strategy | Invalidation |
|---|---|---|
| Product page, shared content | `use cache` keyed by slug, tagged `product:<slug>`, long `cacheLife`. Best sellers prebuilt, the rest rendered on first request (ISR) and cached. | `revalidateTag` from PIM or Payload webhooks, with stale-while-revalidate |
| Product page, price, stock, variant selector, JSON-LD offers | Uncached, streamed inside `<Suspense>` after the shell | None (live) |
| Search and filtered listings | Per request, `noindex`, canonical to the unfiltered URL, facet links `nofollow` | None |
| Category and brand landing pages | Cached like products, tagged per category | Webhook |
| Basket, account | Dynamic, never cached | None |

A product's status is resolved in `proxy.ts` before streaming, because with Cache Components the prerendered shell is sent first with a 200. That is the only way to return a true 404, or a 410 for discontinued products.

### 2.7 Indexing at scale

1. **Incremental:** a PIM or Medusa change writes an **outbox** row in the same transaction. A relay publishes it to a queue. The indexing service rebuilds the product document and writes it with **external versioning** (the PIM revision as the version), so duplicates and out-of-order events are harmless.
2. **Idempotent consumers:** keyed on event ID and protected by the version check. A retry changes nothing.
3. **Dead-letter queue:** after N retries an event goes to a DLQ with an alert, so one poison record cannot block the stream.
4. **Full reindex, zero downtime:** bulk-load a new index (`products_v2`, replicas off and refresh disabled during the load), replay events from the offset captured at the start, then **atomically swap the alias** `products`. Keep the old index for rollback.
5. **Reconciliation:** a nightly job compares PIM and index by ID range (counts and last-modified), then repairs differences. Events get lost eventually; this makes that a non-event.

### 2.8 Failure handling

| Failure | Behaviour |
|---|---|
| Search cluster down or slow | Short timeout and a **circuit breaker**. Product pages are unaffected (cached, stale-while-revalidate). The search page shows a clear error. **Catalogue-number lookup degrades** to a direct lookup by number in the commerce or PIM database, so the most valuable query keeps working. |
| Pricing down or slow | **Built:** a 1.5 s timeout, then "Price on request". The product still renders, and JSON-LD publishes no offer rather than a made-up one. Try `?pricing=fail` or `?pricing=slow`. |
| PIM or webhook down | Cached content keeps being served. Reconciliation catches up later. |
| Indexer lag | Search results can be minutes stale. Pages are unaffected. Alert on consumer lag. |

### 2.9 Technical SEO at 15 million

- **Crawl budget.** Indexable: one canonical URL per product per subsidiary, plus curated category and brand pages. Not indexable: search, filters, sort and pagination (`noindex, follow`, canonical to the unfiltered page, facet and variant links `rel="nofollow"`). I would not block these in `robots.txt`: a blocked URL cannot show its `noindex` to a crawler that already found it.
- **Canonicals and hreflang.** Canonical per **product, not per variant** (`?variant=` is a view, not a page). hreflang only between subsidiaries that sell the product, reciprocal and self-referencing. **PoC:** `generateMetadata` plus tests.
- **Sitemaps.** 50,000 URLs per file, listed from a **sitemap index** per subsidiary host. With 15M products that is on the order of a few hundred files per host (fewer after assortment). Built by a **batch job** that pages through the index with `search_after`, only emitting canonical, indexable, 200-status URLs, with `lastmod` from the PIM content change date (not price changes, which would make `lastmod` meaningless).
- **Discontinued products.** 410 when there is no replacement, 301 to a successor or category when there is. Remove from sitemaps and keep the reason in the proxy lookup.
- **Rendering.** Product content and JSON-LD are in server-rendered HTML, so crawlers and AI assistants read it without running JavaScript. **PoC:** `ProductGroup` with `hasVariant` (SKU, mpn, offer per pack size) and `<` escaped.

### 2.10 Performance targets and how to measure them

These are **proposed targets to agree**, not facts about their platform.

| Metric | Target | Measured by |
|---|---|---|
| Search API latency (server side) | p95 < 300 ms, p99 < 800 ms | OpenTelemetry traces, engine slow log |
| Product page TTFB | CDN hit < 100 ms; cache miss p75 < 600 ms | RUM plus synthetic checks |
| Core Web Vitals (p75, field) | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 (Google's published "good" thresholds) | RUM (`web-vitals`), Lighthouse CI as a regression gate |
| Pricing call | p95 < 400 ms, hard timeout 1.5 s | Traces |
| Freshness | PIM change visible on the page within minutes | Indexer lag metric |

Validate with load tests against a real cluster at production-like volume (see `TRADEOFFS.md`), not on the in-memory service.
