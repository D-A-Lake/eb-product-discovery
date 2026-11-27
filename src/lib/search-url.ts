import { ATTRIBUTES } from "./catalogue/attributes";
import type { Filters } from "./search/types";
import type { SubsidiaryId } from "./types";

// Every search/filter state lives in the URL: shareable, back-button friendly,
// and no client state to get out of sync. Facet values repeat the key:
//   /cambridge/search?q=egfr&type=antibody&host=Rabbit&host=Mouse&page=2

export interface SearchState {
  q: string;
  filters: Filters;
  page: number;
}

// Only known attribute keys become filters: arbitrary URL params are ignored.
const ATTRIBUTE_KEYS = new Set(Object.values(ATTRIBUTES).flatMap((specs) => specs.map((s) => s.key)));
const FILTER_KEYS = new Set(["type", ...ATTRIBUTE_KEYS]);

type RawParams = Record<string, string | string[] | undefined>;

const asArray = (value: string | string[] | undefined) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

export function parseSearchState(raw: RawParams): SearchState {
  const filters: Filters = {};
  for (const key of FILTER_KEYS) {
    const values = asArray(raw[key]);
    if (values.length > 0) filters[key] = values;
  }
  const page = Math.max(1, Math.floor(Number(asArray(raw.page)[0])) || 1);
  return { q: asArray(raw.q)[0]?.trim() ?? "", filters, page };
}

/** Link for a search state. Pass subsidiary to get a full path, or omit for just the query. */
export function searchHref(subsidiary: SubsidiaryId, state: SearchState): string {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  for (const [key, values] of Object.entries(state.filters)) for (const v of values) params.append(key, v);
  if (state.page > 1) params.set("page", String(state.page));
  const query = params.toString();
  return `/${subsidiary}/search${query ? `?${query}` : ""}`;
}

/** State after clicking a facet value: toggles it and goes back to page 1. */
export function toggleFilter(state: SearchState, key: string, value: string): SearchState {
  const current = state.filters[key] ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  // Attribute filters belong to a product type, so changing the type clears them
  // (otherwise "host=Rabbit" would silently empty a Proteins result).
  const kept: Filters = key === "type" ? {} : { ...state.filters };
  if (next.length > 0) kept[key] = next;
  else delete kept[key];
  return { ...state, page: 1, filters: kept };
}
