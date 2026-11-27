import type { Product, ProductType, SubsidiaryId } from "../types";

// The storefront only ever talks to this interface. The in-memory version lives
// next to it; an Elasticsearch/OpenSearch version would implement the same
// three methods (see docs/ARCHITECTURE.md). The browser never reaches the
// search cluster: pages call this from the server.

/** attribute key -> selected values. The special key "type" filters by product type. */
export type Filters = Record<string, string[]>;

export interface SearchRequest {
  channel: SubsidiaryId;
  q?: string;
  filters?: Filters;
  page?: number;
  pageSize?: number;
}

/** One search result = one PRODUCT (variants are grouped, never listed separately). */
export interface ProductHit {
  id: string;
  slug: string;
  name: string;
  type: ProductType;
  target: string;
  supplier: string;
  variants: { sku: string; packSize: string }[];
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
  selected: boolean;
}

export interface Facet {
  key: string;
  label: string;
  values: FacetValue[];
}

export interface SearchResponse {
  total: number;
  page: number;
  pageSize: number;
  hits: ProductHit[];
  facets: Facet[];
}

export interface CatalogueHit {
  product: Product;
  variantSku: string;
}

export interface SearchService {
  search(request: SearchRequest): Promise<SearchResponse>;
  /** Exact catalogue-number match (case, spaces and hyphens ignored), within a subsidiary's assortment. */
  lookupCatalogueNumber(channel: SubsidiaryId, input: string): Promise<CatalogueHit | null>;
  /** Fetch one product by slug (an index GET in the real implementation). */
  getProductBySlug(slug: string): Promise<Product | null>;
}
