# Product discovery proof of concept

A small Next.js proof of concept for the Europa Biosite technical task: **search with variant grouping, catalogue-number lookup, product-type facets, and a product page with subsidiary-specific pricing**. It covers scenarios 1 to 5 of the brief in one flow.

> Built with AI-assisted tooling (Claude Code) and reviewed by me, Dylan Lake. I can explain every file and decision.

All data is **fictional and generated**. Subsidiary names are used as plausible examples only.

## Run it

Requires Node 22+ and pnpm. No Docker, database or external service.

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

Other commands:

```bash
pnpm typecheck      # next typegen + tsc
pnpm lint
pnpm test           # Vitest, ~26 short tests
pnpm build && pnpm start   # production build. Use this to see real caching behaviour.
pnpm bench          # local benchmark of the in-memory search at 3k / 30k / 100k products
```

Optional environment variables (all have defaults):

| Variable | Default | Purpose |
|---|---|---|
| `CATALOGUE_SIZE` | `3000` | Number of generated products (about 3.5 variants each) |
| `PRICING_FAILURE_MODE` | unset | `fail` or `slow` forces the pricing failure path for every request |
| `SITE_URL` | `http://localhost:3000` | Base for canonical, hreflang and JSON-LD URLs |
| `REVALIDATE_SECRET` | `dev-secret` | Shared secret for the revalidation endpoint |

## What it demonstrates

1. **Search** (`/[subsidiary]/search?q=...`): one card per *product* ("4 pack sizes from £X"), never one per variant. Only that subsidiary's assortment appears. Text search covers name, target and attributes.
2. **Catalogue-number lookup**: scientists paste numbers from papers and emails in every format (`tl 1001-100ug`, `TL1001–100UG`). Numbers are normalised (uppercase, letters and digits only) and an exact match jumps straight to the product with that pack size selected. A partial number ranks its product first.
3. **Product-type facets** with **disjunctive counts** (each facet ignores its own selection, so you can always widen it). Attribute facets appear when the results are a single product type. Every filter is in the URL.
4. **Product page** (`/[subsidiary]/p/[slug]`): one URL per product with a variant selector (`?variant=`). Shared content is cached by slug and tag. Price, stock and the selector stream in separately, uncached, per subsidiary. Each pack has a structured amount and unit, so the page also shows price per mg or per test and bigger packs can be compared.
5. **Technical SEO**: canonical per product, hreflang only for subsidiaries that sell it, `ProductGroup` JSON-LD with `hasVariant` (SKU, mpn, offer; `<` escaped), search pages `noindex` and canonical to the unfiltered URL, facet and variant links `rel="nofollow"`.
6. **Failure handling**: if pricing fails or is slow, the page renders with "Price on request".
7. **Real 404s** for unknown subsidiaries and products a subsidiary does not sell (done in `src/proxy.ts`, see below).
8. **One app, many domains**: `src/proxy.ts` maps a host such as `shop.biomol.example` onto `/biomol/...`.

## Routes to try

Subsidiaries: `cambridge` (UK, GBP), `biomol` (DE, EUR), `nordic` (SE, SEK).

| Try | What you should see |
|---|---|
| `/cambridge/search?q=egfr` | Product cards, product-type facet only (mixed types) |
| `/cambridge/search?q=egfr&type=antibody` | Antibody facets appear (host, reactivity, clonality...) with counts |
| `/cambridge/search?q=tl%201001-100ug` | Jumps straight to the product with the 100 µg variant selected |
| `/cambridge/search?q=TL1001` | Partial catalogue number: that product ranks first |
| `/cambridge/p/anti-akt1-antibody-1e8-unconjugated-p000002?variant=P000002-3` | Product page, 400 µg pack selected, GBP prices and price per mg |
| `/biomol/p/anti-akt1-antibody-1e8-unconjugated-p000002` | Same product, EUR prices and different stock |
| `/nordic/p/anti-akt1-antibody-1e8-unconjugated-p000002` | **404**: Nordic Biosite does not sell this product |
| `...p000002?pricing=fail` | Pricing failure: page renders, "Price on request" and a notice |
| `...p000002?pricing=slow` | Pricing exceeds its 1.5 s timeout: same fallback |
| `/nowhere/search` | 404 (unknown subsidiary) |

View the page source of a product to see the canonical, hreflang and JSON-LD.

Host mapping (production build or dev):

```bash
curl -H "Host: shop.biomol.example" "http://localhost:3000/search?q=egfr"
```

Simulate a PIM change (revalidates the cached product content by tag):

```bash
curl -X POST http://localhost:3000/api/revalidate \
  -H "x-secret: dev-secret" \
  -d '{"slug":"anti-akt1-antibody-1e8-unconjugated-p000002"}'
```

## How it is put together

```
src/lib/types.ts                 Domain types (Product, Variant, ...)
src/lib/subsidiaries.ts          The three subsidiaries (each = one sales channel)
src/lib/catalogue/               Attribute registry, seeded generator, cached getProduct()
src/lib/search/                  SearchService interface + in-memory implementation
src/lib/commerce/pricing.ts      Price + stock per subsidiary, timeout, fallback
src/lib/units.ts                 Unit price (per mg or per test) for fixed packs
src/lib/seo.ts                   Canonical, hreflang, JSON-LD
src/lib/search-url.ts            Search/filter state <-> URL
src/proxy.ts                     Host -> subsidiary, and real 404s
src/app/[subsidiary]/...         Storefront pages
docs/ARCHITECTURE.md             Part 1: proposed solution
docs/TRADEOFFS.md                Part 3: trade-offs and notes
```

**Search is behind an interface.** Pages only use `SearchService` (`search`, `lookupCatalogueNumber`, `getProductBySlug`). To use Elasticsearch or OpenSearch, write a class implementing those three methods and change the one line in `src/lib/search/index.ts`. The in-memory index deliberately mirrors the document I would index: one document per product, variants inside, a `channels` array for assortment (see `docs/ARCHITECTURE.md`, section 2.1). Catalogue numbers would become a normalised `keyword` field, facets would use `post_filter` plus filter aggregations, and assortment a `term` filter.

**Caching.** The product page uses Cache Components (`cacheComponents` in `next.config.ts`). `getProduct(slug)` is `'use cache'` with `cacheTag('product:<slug>')`, so one entry serves every subsidiary. The subsidiary-specific `OfferPanel` reads `searchParams` and calls the pricing service, so it is uncached and streams in behind `<Suspense>`. Five products per subsidiary are prebuilt; the rest are generated on first request and cached.

**Why `proxy.ts` returns the 404s.** With Cache Components the prerendered shell is sent first with a 200 status, so `notFound()` inside a page cannot change it (the bundled Next.js docs say to check in the proxy instead). The proxy answers 404 directly for unknown subsidiaries and for products a subsidiary does not sell.

## Assumptions and what is mocked

- **Fictional data.** The seeded generator (`seed = 42`) produces about 3,000 products and 10,000+ SKUs, deterministic on every run. Four product types (antibodies, proteins, ELISA kits, small molecules), each with its own attributes.
- **Subsidiary = sales channel.** Each subsidiary maps to a Medusa sales channel (this fits the Medusa v2 docs: channels scope product availability, stock locations and publishable keys). *Assumption:* that is how Europa Biosite has set it up.
- **Price and stock are mock functions** (deterministic hash per SKU and subsidiary, with a small artificial latency). *Assumption:* in production they come from Medusa (the Pricing module picks a price from key-value rules such as currency and region, and price lists; it has no sales-channel rule of its own). They are never indexed or put in shared caches.
- **PIM, Medusa, Payload, queue and indexer are not built.** The generator stands in for the PIM, the in-memory service for the search engine, and the revalidate endpoint for a PIM webhook.
- **Variants are fixed packs.** Each has a display label plus a structured `amount` and `unit` (µg, mg, g or tests), which is what makes the per-unit price possible. Products sold by variable quantity (by the gram) and compound packs (a box of sheets of tablets) are **not** modelled; see `docs/TRADEOFFS.md`.
- **Canonical URLs are path-based** (`/cambridge/p/...`). With real domains, `publicUrl()` in `src/lib/site.ts` is the single place to change.
- **The 404 check in `proxy.ts` uses the in-memory service.** In production that would be a very fast key-value lookup.
- **Scale.** The brief says about 15M SKUs. See `docs/ARCHITECTURE.md` and `docs/TRADEOFFS.md` for what changes at that size. `pnpm bench` shows where the in-memory approach stops being sensible.

## What I would do next

- Replace the in-memory service with a real Elasticsearch/OpenSearch implementation and run a load test against it.
- Add relevance basics: typo tolerance, synonyms, and tuning from real search logs.
- Add an end-to-end test (Playwright) and an accessibility audit.
- Real 404 and 410 data path, sitemap index generation as a batch job, localisation.
- Variant-level assortment, and indexed price band and in-stock flags if the business needs sorting and filtering by them.
