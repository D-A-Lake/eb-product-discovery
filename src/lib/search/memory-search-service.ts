import { ATTRIBUTES, PRODUCT_TYPE_LABELS, PRODUCT_TYPES } from "../catalogue/attributes";
import type { Product, ProductType, SubsidiaryId } from "../types";
import { normaliseCatalogueNumber } from "./normalise";
import type { CatalogueHit, Facet, Filters, ProductHit, SearchRequest, SearchResponse, SearchService } from "./types";

const tokenise = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Field weights: a hit on the target (e.g. "EGFR") beats a hit in the name,
// which beats a hit in an attribute value.
const WEIGHT = { catalogue: 4, target: 3, name: 2, other: 1 };

/** Values of one attribute for a product. "type" is treated like an attribute. */
function valuesOf(product: Product, key: string): string[] {
  return key === "type" ? [product.type] : (product.attributes[key] ?? []);
}

export class MemorySearchService implements SearchService {
  private bySlug = new Map<string, Product>();
  // Inverted index (term -> product position -> weight): what Lucene does under the hood.
  private postings = new Map<string, Map<number, number>>();
  // Normalised catalogue number -> product position + variant.
  private catalogueNumbers = new Map<string, { position: number; sku: string }>();
  // Assortment: product positions sold per subsidiary (a term filter in Elasticsearch).
  private byChannel = new Map<SubsidiaryId, number[]>();

  constructor(private products: Product[]) {
    products.forEach((p, position) => {
      this.bySlug.set(p.slug, p);
      this.indexText(position, tokenise(p.target), WEIGHT.target);
      this.indexText(position, tokenise(p.name), WEIGHT.name);
      this.indexText(position, tokenise(`${p.supplier} ${PRODUCT_TYPE_LABELS[p.type]}`), WEIGHT.other);
      for (const values of Object.values(p.attributes)) this.indexText(position, values.flatMap(tokenise), WEIGHT.other);

      // Every variant's number points at the parent product.
      for (const v of p.variants) {
        const normalised = normaliseCatalogueNumber(v.catalogueNumber);
        this.catalogueNumbers.set(normalised, { position, sku: v.sku });
        // Also a top-weight search term, so a pasted partial number ("HX1042", no pack
        // size) ranks its product first through the normal prefix search.
        this.indexText(position, [normalised.toLowerCase()], WEIGHT.catalogue);
      }
      for (const c of p.channels) {
        // push, not spread: copying the array per product made index build O(n^2)
        const positions = this.byChannel.get(c) ?? [];
        positions.push(position);
        this.byChannel.set(c, positions);
      }
    });
  }

  private indexText(position: number, terms: string[], weight: number) {
    for (const term of terms) {
      const posting = this.postings.get(term) ?? new Map<number, number>();
      posting.set(position, Math.max(posting.get(position) ?? 0, weight));
      this.postings.set(term, posting);
    }
  }

  /** Products matching every query word (prefix match), with a relevance score. */
  private textMatches(q: string, candidates: number[]): Map<number, number> {
    const tokens = tokenise(q);
    if (tokens.length === 0) return new Map(candidates.map((p) => [p, 0]));

    let result: Map<number, number> | null = null;
    for (const token of tokens) {
      // Best weight per product across every term that starts with this token.
      const scores = new Map<number, number>();
      for (const [term, posting] of this.postings) {
        if (!term.startsWith(token)) continue;
        for (const [position, weight] of posting) scores.set(position, Math.max(scores.get(position) ?? 0, weight));
      }
      // AND semantics: a product must match every word.
      const next = new Map<number, number>();
      for (const [position, score] of scores) {
        if (result === null || result.has(position)) next.set(position, (result?.get(position) ?? 0) + score);
      }
      result = next;
    }
    const allowed = new Set(candidates);
    return new Map([...(result ?? [])].filter(([position]) => allowed.has(position)));
  }

  private passes(product: Product, filters: Filters, skipKey?: string): boolean {
    return Object.entries(filters).every(([key, selected]) => {
      if (key === skipKey || selected.length === 0) return true;
      // OR within one facet, AND across facets.
      return valuesOf(product, key).some((v) => selected.includes(v));
    });
  }

  async search({ channel, q = "", filters = {}, page = 1, pageSize = 24 }: SearchRequest): Promise<SearchResponse> {
    // 1. Assortment first, then text. Everything below only sees this subsidiary's products.
    const matches = this.textMatches(q, this.byChannel.get(channel) ?? []);
    const candidates = [...matches.keys()];

    // 2. Results = candidates that pass ALL filters, ranked by score then name.
    const hitPositions = candidates
      .filter((position) => this.passes(this.products[position], filters))
      .sort((a, b) => matches.get(b)! - matches.get(a)! || this.products[a].name.localeCompare(this.products[b].name));

    // 3. Facets.
    const facets = this.buildFacets(candidates, hitPositions, filters);

    const start = (page - 1) * pageSize;
    return {
      total: hitPositions.length,
      page,
      pageSize,
      hits: hitPositions.slice(start, start + pageSize).map((position) => toHit(this.products[position])),
      facets,
    };
  }

  private buildFacets(candidates: number[], hitPositions: number[], filters: Filters): Facet[] {
    // Which attribute facets make sense depends on the product types in the results.
    // Several types at once share few attributes, so we show only the Type facet and
    // let the user pick a type first. Exactly one type shows that type's attributes.
    let types = new Set<ProductType>(hitPositions.map((p) => this.products[p].type));
    if (types.size === 0) types = new Set((filters.type ?? []) as ProductType[]);

    const specs = [{ key: "type", label: "Product type", values: PRODUCT_TYPES as string[] }];
    if (types.size === 1) {
      const [type] = [...types];
      specs.push(...ATTRIBUTES[type]);
    }

    return specs.map((spec) => {
      // DISJUNCTIVE counts: count this facet over products that pass every OTHER
      // filter, ignoring its own. Otherwise picking "Rabbit" would show every other
      // host as 0 and the user could never widen the selection. In Elasticsearch
      // this is post_filter plus a filter aggregation per facet.
      const counts = new Map<string, number>();
      for (const position of candidates) {
        const product = this.products[position];
        if (!this.passes(product, filters, spec.key)) continue;
        for (const v of valuesOf(product, spec.key)) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      const selected = filters[spec.key] ?? [];
      return {
        key: spec.key,
        label: spec.label,
        values: spec.values
          .filter((v) => counts.has(v) || selected.includes(v))
          .map((v) => ({
            value: v,
            label: spec.key === "type" ? PRODUCT_TYPE_LABELS[v as ProductType] : v,
            count: counts.get(v) ?? 0,
            selected: selected.includes(v),
          }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      };
    });
  }

  async lookupCatalogueNumber(channel: SubsidiaryId, input: string): Promise<CatalogueHit | null> {
    const normalised = normaliseCatalogueNumber(input);
    if (normalised.length < 4) return null; // avoid jumping on accidental short input
    const hit = this.catalogueNumbers.get(normalised);
    if (!hit) return null;
    const product = this.products[hit.position];
    // A subsidiary must not be sent to a product it does not sell.
    return product.channels.includes(channel) ? { product, variantSku: hit.sku } : null;
  }

  async getProductBySlug(slug: string): Promise<Product | null> {
    return this.bySlug.get(slug) ?? null;
  }
}

function toHit(p: Product): ProductHit {
  return {
    id: p.id, slug: p.slug, name: p.name, type: p.type, target: p.target, supplier: p.supplier,
    variants: p.variants.map((v) => ({ sku: v.sku, packSize: v.packSize })),
  };
}
