import type { SubsidiaryId } from "@/lib/types";

// A plain GET form: works without JavaScript and puts the query in the URL.
export function SearchBox({ subsidiary, defaultValue = "" }: { subsidiary: SubsidiaryId; defaultValue?: string }) {
  return (
    <form action={`/${subsidiary}/search`} role="search" className="flex w-full gap-2">
      <label htmlFor="q" className="sr-only">
        Search products or catalogue numbers
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search name, target, attribute or catalogue number"
        className="min-w-0 flex-1 rounded border border-slate-300 px-3 py-2 focus:outline-2 focus:outline-blue-600"
      />
      <button type="submit" className="rounded bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
        Search
      </button>
    </form>
  );
}
