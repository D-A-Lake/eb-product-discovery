import Link from "next/link";
import type { Facet } from "@/lib/search/types";
import { searchHref, toggleFilter, type SearchState } from "@/lib/search-url";
import type { SubsidiaryId } from "@/lib/types";

// Facet links are rel="nofollow": there are millions of filter combinations and
// we do not want crawlers spending budget on them (see docs/ARCHITECTURE.md).
export function FacetList({ facets, state, subsidiary }: { facets: Facet[]; state: SearchState; subsidiary: SubsidiaryId }) {
  return (
    <div className="space-y-4" aria-label="Filters" role="group">
      {facets.map((facet) => (
        <details key={facet.key} open className="border-b border-slate-200 pb-3">
          <summary className="cursor-pointer py-1 font-semibold">{facet.label}</summary>
          <ul className="mt-1 space-y-1">
            {facet.values.map((v) => (
              <li key={v.value}>
                <Link
                  href={searchHref(subsidiary, toggleFilter(state, facet.key, v.value))}
                  rel="nofollow"
                  aria-current={v.selected ? "true" : undefined}
                  className={`flex justify-between rounded px-2 py-1 text-sm hover:bg-slate-100 ${v.selected ? "bg-blue-50 font-semibold text-blue-800" : ""}`}
                >
                  <span>
                    <span aria-hidden="true">{v.selected ? "☑ " : "☐ "}</span>
                    {v.label}
                  </span>
                  <span className="text-slate-500">{v.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
