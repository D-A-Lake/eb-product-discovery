# Walkthrough (for Dylan only: remove or keep before sending)

Nothing in here is for the reviewers. It is a script, a map of the code and likely questions. **Read the code yourself before the interview**: they will ask you to explain it, and being able to say "I'd have to check that" about something small is fine, but not about the core flow.

## Before the demo

- Run the **production build**, not dev, so caching behaves as described: `pnpm build && pnpm start`. (Dev works too, but caching is looser.)
- Have these tabs open (replace the port if needed):
  1. `http://localhost:3000/cambridge`
  2. `http://localhost:3000/cambridge/search?q=egfr`
  3. `http://localhost:3000/cambridge/p/anti-akt1-antibody-1e8-unconjugated-p000002`
  4. `docs/ARCHITECTURE.md` rendered (mermaid diagram), and the repo's `git log --oneline`
- Have a terminal ready with the two `curl` commands from the README (host mapping, revalidate).
- Say the AI line yourself up front. It is in the README, and being first to say it is better than being asked.

## 15-minute demo script

**0:00 to 1:30. Frame it.**
- "The brief's hard part is discovery at scale: millions of near-identical variants, subsidiaries with different assortments and prices, and SEO. I built one thin vertical slice: search, catalogue numbers, facets, product page."
- "Search sits behind an interface; Medusa, Payload and the PIM are mocked. Everything is deterministic and runs with `pnpm dev`."
- "My design decisions are in `docs/ARCHITECTURE.md`; I'll show the code that proves them."

**1:30 to 3:30. Products, not SKUs.**
- Open `/cambridge/search?q=egfr`. "One card per product: '4 pack sizes from £X'. ~10,000 SKUs behind ~3,000 products, and the customer never sees near-duplicates."
- Point at the type facet only. "Mixed types share few attributes, so I show just the type facet and let them pick one first."
- Say why: "The index document is one per product with variants inside. That makes grouping free, makes facet counts per product correct, and keeps document count to the product count."

**3:30 to 5:30. Catalogue numbers.**
- Paste `tl 1001-100ug` into the search box. It jumps straight to the product with **100 µg** selected.
- "Scientists paste numbers from papers and emails: wrong case, spaces, en dashes. I normalise to uppercase letters and digits and do an exact match, so they never see a list for a number they already know."
- Then search `TL1001` (no pack size): that product ranks first.
- Then show the Nordic case: the same number on `/nordic/search` does **not** jump, because Nordic does not sell it. "Assortment is applied before everything else."

**5:30 to 8:00. Facets.**
- Go to `/cambridge/search?q=egfr&type=antibody`. Attribute facets appear: host, reactivity, clonality, conjugate, applications.
- Click **Rabbit**. Point at the Host facet: Goat 7, Rat 7, Mouse 6 still show. "Disjunctive counts: a facet ignores its own selection, otherwise you could never widen it. Other facets count only Rabbit results. In Elasticsearch that is `post_filter` plus filter aggregations."
- Show the URL: everything is in the query string. "No client state: shareable, back button works."
- View source (or inspect) a facet link: `rel="nofollow"`. "Millions of filter combinations; crawlers should not spend budget there. Search pages are `noindex` and canonical to the unfiltered page."

**8:00 to 11:00. Product page, subsidiary-specific.**
- Open the product page. Click 100 µg, 400 µg: URL changes `?variant=`, one canonical per product.
- Point at the **Per unit** column: "Each variant is a fixed pack with a structured amount and unit, so I can show price per mg (or per test for kits). Bigger packs cost more in total but less per unit." Be ready to say what it does *not* cover: selling by the gram and compound packs (see TRADEOFFS).
- Switch to `/biomol/p/...`: EUR prices and different stock. Then `/nordic/p/...`: **404**. "Nordic does not sell it, and a real 404, not a soft one."
- View source: canonical, **hreflang for Cambridge and Biomol only**, and the JSON-LD `ProductGroup` with a `Product` per pack (sku, mpn = supplier catalogue number, offer).
- Explain caching in two sentences: "Shared content is `use cache` keyed by slug and tagged, one entry serves every subsidiary. Price, stock and the selector are uncached and stream in behind Suspense. A subsidiary's price can never leak into a shared cache."

**11:00 to 12:30. Failure.**
- Add `?pricing=fail` to the product URL. The page still renders with "Price on request" and a notice. Then `?pricing=slow`: it hits the 1.5 s timeout and falls back.
- "A missing price must not break a product page. And I publish **no** offer in the JSON-LD rather than a made-up one."
- Optional: run the revalidate `curl`. "That's the PIM webhook simulated: `revalidateTag('product:<slug>', 'max')` marks it stale and serves stale while refreshing."

**12:30 to 14:00. Scale.**
- Show the architecture diagram. Trace one change: PIM, outbox, queue, idempotent indexer (versioned writes), alias swap for reindex, DLQ, nightly reconciliation.
- Mention the benchmark: "I measured the in-memory search: build time is linear, about 2.7 MB per 1,000 products, and query time grows with catalogue size (1.3 ms at 3k, 61 ms at 100k). A straight-line extrapolation to 15M is nonsense for one process, which is exactly why this needs a cluster."
- Flag the open question: "Is it 15M SKUs or products? The design is the same, sizing differs."

**14:00 to 15:00. Close.**
- What I left out on purpose: real engine, ranking, price filters, variant-level assortment. What I'd do first: real engine and a load test, data quality discovery, relevance from search logs.
- Invite questions.

## File-by-file

**Config and CI**
- `package.json`: scripts (`dev`, `build`, `typecheck`, `lint`, `test`, `bench`). `packageManager` pins pnpm so CI and local agree. TypeScript is pinned to 5.9 because `typescript-eslint` did not support TS 7 yet.
- `next.config.ts`: `cacheComponents` (the new caching model) and `partialPrefetching`.
- `.github/workflows/ci.yml`: install with frozen lockfile, then typecheck, lint, test, build.
- `eslint.config.mjs`, `vitest.config.ts`, `tsconfig.json`, `postcss.config.mjs`: standard setup.
- `AGENTS.md`: written by `next dev`; points tools at the bundled docs. Safe to delete.

**Domain (`src/lib`)**
- `types.ts`: `Product` (variants nested, `channels` array), `Variant` (a fixed pack with a display label plus structured `amount` and `unit`), `Subsidiary`. The shape is chosen to match the index document.
- `units.ts`: `unitPrice()`: price per mg (mass is normalised) or per test (kits). Never converts between mass and count.
- `subsidiaries.ts`: the three subsidiaries, each treated as a sales channel (assumption), with a mapped host.
- `catalogue/attributes.ts`: the **attribute registry**: which attributes each product type has. Drives data generation *and* which facets show.
- `catalogue/generate.ts`: seeded generator (mulberry32 PRNG, no `Math.random`). Same seed, same data. Names, catalogue numbers, 2 to 5 variants, per-subsidiary assortment.
- `catalogue/index.ts`: builds the catalogue once per process; `CATALOGUE_SIZE` scales it.
- `catalogue/get-product.ts`: **the cached function**: `'use cache'`, `cacheTag('product:<slug>')`, `cacheLife('days')`. Takes only the slug.
- `search/types.ts`: the `SearchService` interface and result types.
- `search/memory-search-service.ts`: the engine. Inverted index (term to product), catalogue-number map, per-channel product lists, disjunctive facets. Read `search()` and `buildFacets()` closely.
- `search/normalise.ts`: catalogue-number normaliser (four lines, easy to defend).
- `search/index.ts`: the one place that picks the implementation.
- `commerce/pricing.ts`: price and stock mock with timeout and fallback. `getOffers` never throws.
- `seo.ts`: canonical, hreflang, `buildProductJsonLd`, `serialiseJsonLd` (escapes `<`).
- `search-url.ts`: parse and build search URLs, `toggleFilter` (changing type clears attribute filters).
- `site.ts`: `publicUrl()`, the single place to switch to host-based canonicals.
- `format.ts`: currency formatting per subsidiary locale.

**App (`src`)**
- `proxy.ts`: (1) maps host to subsidiary, (2) returns real 404s for unknown subsidiaries and unsold products. Must live in `src/` because the app is in `src/app`.
- `app/layout.tsx`, `app/page.tsx`, `app/globals.css`: root layout, landing page, Tailwind.
- `app/[subsidiary]/layout.tsx`: header and search box; `generateStaticParams` for the three subsidiaries.
- `app/[subsidiary]/page.tsx`: storefront home.
- `app/[subsidiary]/search/page.tsx`: the search flow: parse URL, catalogue-number jump, search, one batched pricing call, render. `noindex` plus canonical in `generateMetadata`.
- `app/[subsidiary]/p/[slug]/page.tsx`: cached content, metadata (canonical, hreflang), the Suspense hole.
- `app/[subsidiary]/p/[slug]/offer-panel.tsx`: the dynamic part: variant selector, price, stock, JSON-LD offers, failure notice.
- `app/api/revalidate/route.ts`: simulated PIM webhook.
- `components/`: `search-box`, `facet-list` (nofollow links), `product-card`, `pagination`.

**Tests and tooling**
- `*.test.ts`: generator determinism and uniqueness, grouping, catalogue-number normalisation and lookup (including partial and cross-subsidiary), assortment, disjunctive facets, URL state, pricing fallback and timeout, JSON-LD shape, canonical/hreflang.
- `scripts/bench.ts`: the local benchmark.
- `docs/`: `ARCHITECTURE.md` (Part 1), `TRADEOFFS.md` (Part 3), this file.

## The 10 hardest questions

**1. Why one document per product instead of one per SKU?**
Customers want products, so I avoid grouping at query time. Per-SKU docs need `collapse`, inflate facet counts (a product with 5 packs counts 5 times) and make deep paging expensive, and the SKU count is 3 to 4 times larger. Variants live in `_source`, with their searchable fields as top-level keyword arrays. I would only use `nested` if I needed variant-level conditions.

**2. Where do price and stock live, and what about sorting by price?**
Not in the index. They change often, differ per subsidiary and customer, and a stale price is worse than a slow one, so they are fetched live from Medusa per request. The cost is no sort or filter by price. If the business wants it, I would index a coarse price band or in-stock flag per channel for filtering only, accept some staleness there, and still show the live value on the page.

**3. How do you guarantee one subsidiary never sees another's price from a cache?**
The cached function takes only the slug and returns only shared content. Price, stock and the selector live in `OfferPanel`, which reads `searchParams` and calls the pricing service on each request, so nothing subsidiary-specific can enter that cache entry. Customer groups would be another input to the live call, never to the cache key of shared content.

**4. Why not an index (or document) per subsidiary?**
Because the content is identical and price and stock are not indexed, the copies would differ only by the channel: 3x storage and 3x reindex work. A `channels` filter does the same job. I would revisit it if subsidiaries need different translated content or independent relevance tuning.

**5. What happens when the search cluster is down?**
Product pages keep working, because they are cached with stale-while-revalidate and do not need search. The search page shows an error behind a short timeout and circuit breaker. Catalogue-number lookup is the query that matters most, so it degrades to a direct lookup by number in the commerce or PIM database. (Documented; the PoC has one in-process service so it cannot fail.)

**6. How do you keep the index in sync, and what if events are lost or duplicated?**
Outbox plus queue, so a change is never lost between database and queue. The indexer writes with external versioning (the PIM revision), so duplicates and out-of-order events are no-ops. Failures go to a dead-letter queue. A nightly reconciliation job compares PIM and index by ID range and repairs differences. Full reindex builds a new index and swaps the alias atomically.

**7. What breaks first at 15 million?**
In the PoC, the in-process index: build is linear but query time grows with catalogue size and memory is about 2.7 MB per 1,000 products (measured with `pnpm bench`), so it is for a demo only. In production, I would expect first: indexing throughput and full-reindex time, facet aggregation cost on high-cardinality attributes, deep pagination (use `search_after`), the number of cache entries and tags, and sitemap generation. I would not claim sizing numbers without load tests. Also confirm 15M SKUs versus products.

**8. How do you handle SEO and crawl budget at that size?**
Index only canonical product pages per subsidiary plus curated categories. Search, filters and pagination are `noindex, follow`, canonical to the unfiltered page, with `nofollow` facet links. I deliberately do not block them in robots.txt, because a crawler that cannot fetch a URL cannot see its `noindex`. Sitemaps are 50,000 URLs per file under an index, built by a batch job, canonical URLs only, `lastmod` from content change (not price). Discontinued: 410, or 301 to a successor.

**9. You return 404s from `proxy.ts`. Isn't that a hack?**
It is what the bundled docs recommend, and I learned why the hard way. With Cache Components the prerendered shell is sent first with a 200, so `notFound()` inside a page cannot change the status. My first version returned 200 with a "not found" body: a soft 404. The check belongs before rendering. In production it must be a tiny key-value lookup; in the PoC it reuses the in-memory service, which I flagged.

**10. Does this mean each subsidiary builds its own frontend? And how does it map to Medusa?**
I assumed one codebase and one deployment serving all domains: the brief says "common platform", and separate frontends would duplicate work and let SEO and search quality drift. `proxy.ts` maps host to subsidiary. A headless backend would still allow a separate frontend later, and I would ask them which they intend. On Medusa (checked against the v2 docs): a sales channel scopes product availability, carts, orders and stock locations, and a publishable key scopes a storefront to its channels, so one subsidiary per channel fits. The Pricing module does not use sales channels: prices are chosen by key-value rules (currency, region, customer group via price lists), so subsidiary prices would ride on region/currency, a price list or a custom rule. I would confirm which with their commerce team. Their actual Medusa setup is still an assumption.

### Likely follow-ups, short answers

- **"What did the AI write and what did you decide?"** Be honest: AI-assisted throughout, I made and can defend the decisions, reviewed the code and ran everything. Pick one decision to talk through in depth (index shape or 404 handling).
- **"What is the weakest part of your PoC?"** Ranking is crude (field weights only, no typo tolerance), the 404 lookup and search are in-process, price and stock are mocks, and the catalogue-number jump is a client-side redirect inside a streamed page.
- **"Why `use cache` and not ISR with `revalidate`?"** It is the current Next.js model: the cache is on the function, tagged, and invalidated with `revalidateTag(tag, 'max')`. Dynamic parts are explicit Suspense holes. `cacheLife('days')` is a starting point; the webhook does the real invalidation.
- **"Can each store choose which variants it accepts in Medusa?"** Not directly, as far as the v2 docs show. The explicit assortment link is per product. A variant's availability in a storefront comes from its stock at the stock location linked to the channel (only when `manage_inventory` is on; off means always in stock), and `allow_backorder` is per variant, not per channel. So "not sold here" and "sold out" can look identical. For per-store pack-size assortment I would use a deliberate source (custom link or PIM) and index it as `variants[].channels`. I would ask how often it actually happens.
- **"How would you handle products sold by the gram, or boxes of sheets of tablets?"** I separate three axes: what the pack is, how it is described (language), and who sells it (assortment). The PoC models fixed packs only, with a structured amount and unit. By-weight selling is a different model: in Medusa, cart quantities must be whole numbers, and fractional quantities apply to inventory levels, reservations and inventory kits, so it would be a variant linked to its inventory item with a decimal `required_quantity`, or a fixed set of pack variants (I have not read the full guides). Compound packs need a pack hierarchy (outer pack, inner unit, units per pack). I would first ask how common each is and whether the PIM stores structured units.
- **"Why TypeScript 5.9 and not the latest?"** `typescript-eslint` did not support TS 7 yet. Pinned deliberately.

## Stories from building it (good answers to "tell me about a problem")

- **Soft 404s.** Checked in the page, got a 200 with "not found". Learned the shell is sent first. Fixed in `proxy.ts`. Also found a rewrite to a missing route returns 200 on its first render, so the proxy answers the 404 itself.
- **`proxy.ts` in the wrong place.** It silently did nothing because the app is in `src/`. I found it by testing the behaviour (a marker header), not by trusting the build output.
- **Quadratic index build.** The benchmark showed 100k products taking 113 s. A spread (`[...array, x]`) in the constructor copied the array for every product. A `push` brought it to about 2 s.
- **Mobile.** Facets pushed the first result far down the page on a phone. Results now come first, with a jump link.
- **Testing trap.** Several "failures" while testing came from an old server process still holding the port. I now restart and wait for the port to clear before testing.

## Before you send it

- Decide whether to keep `docs/WALKTHROUGH.md` (it is in its own commit so it is easy to drop).
- Re-read README and ARCHITECTURE once more as if you were the reviewer.
- Check the git history reads as a story (`git log --oneline`).
- Deadline: **14 December 2026**.
