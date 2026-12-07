import Link from "next/link";
import { searchHref, type SearchState } from "@/lib/search-url";
import type { SubsidiaryId } from "@/lib/types";

export function Pagination({ total, pageSize, state, subsidiary }: { total: number; pageSize: number; state: SearchState; subsidiary: SubsidiaryId }) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const link = (page: number, label: string) => (
    <Link href={searchHref(subsidiary, { ...state, page })} rel="nofollow" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">
      {label}
    </Link>
  );
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center gap-3">
      {state.page > 1 && link(state.page - 1, "← Previous")}
      <span className="text-sm text-slate-600">
        Page {state.page} of {pages}
      </span>
      {state.page < pages && link(state.page + 1, "Next →")}
    </nav>
  );
}
