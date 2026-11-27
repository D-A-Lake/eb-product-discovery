// Core domain types.
//
// Shape decision: ONE Product record carries its variants and a `channels`
// array (which subsidiaries sell it). This mirrors the document we would index
// in Elasticsearch/OpenSearch: one doc per product, variants nested, assortment
// as a filterable field. Price and stock are deliberately NOT here: they are
// per subsidiary and change often, so they live behind a separate service.

export type SubsidiaryId = "cambridge" | "biomol" | "nordic";

export type ProductType = "antibody" | "protein" | "elisa" | "small-molecule";

// Every attribute value is an array, even single-valued ones (host: ["Rabbit"]).
// One shape means facet counting needs no special cases.
export type Attributes = Record<string, string[]>;

export interface Variant {
  sku: string;
  /** Supplier catalogue number exactly as printed, e.g. "KAB1042-100UG". */
  catalogueNumber: string;
  packSize: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  type: ProductType;
  target: string;
  supplier: string;
  description: string;
  attributes: Attributes;
  variants: Variant[];
  /** Assortment: the subsidiaries (sales channels) that sell this product. */
  channels: SubsidiaryId[];
}

export interface Subsidiary {
  id: SubsidiaryId;
  name: string;
  country: string;
  currency: "GBP" | "EUR" | "SEK";
  locale: string;
  /** Hostname that maps to this storefront (see proxy.ts). Fictional. */
  host: string;
}
