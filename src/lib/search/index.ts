import { getCatalogue } from "../catalogue";
import { MemorySearchService } from "./memory-search-service";
import type { SearchService } from "./types";

// The one place that chooses the implementation. Swap this line for an
// Elasticsearch/OpenSearch client and nothing else changes.
const globalForSearch = globalThis as unknown as { __search?: SearchService };

export function getSearchService(): SearchService {
  globalForSearch.__search ??= new MemorySearchService(getCatalogue());
  return globalForSearch.__search;
}
