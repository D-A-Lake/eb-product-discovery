import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchBox } from "@/components/search-box";
import { SUBSIDIARIES, SUBSIDIARY_IDS, isSubsidiaryId } from "@/lib/subsidiaries";
import type { SubsidiaryId } from "@/lib/types";

// The three subsidiaries are known at build time. Anything else 404s below.
export function generateStaticParams() {
  return SUBSIDIARY_IDS.map((subsidiary) => ({ subsidiary }));
}

function Header({ subsidiary }: { subsidiary: SubsidiaryId }) {
  const info = SUBSIDIARIES[subsidiary];
  return (
    <header className="border-b border-slate-200 bg-slate-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
        <Link href={`/${subsidiary}`} className="text-lg font-bold text-blue-900">
          {info.name} <span className="text-sm font-normal text-slate-500">({info.country}, {info.currency})</span>
        </Link>
        <div className="flex-1 sm:max-w-xl">
          <SearchBox subsidiary={subsidiary} />
        </div>
      </div>
    </header>
  );
}

// Awaited before any Suspense so an unknown subsidiary gets a real HTTP 404.
export default async function SubsidiaryLayout({ children, params }: LayoutProps<"/[subsidiary]">) {
  const { subsidiary } = await params;
  if (!isSubsidiaryId(subsidiary)) notFound();
  return (
    <>
      <Header subsidiary={subsidiary} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
