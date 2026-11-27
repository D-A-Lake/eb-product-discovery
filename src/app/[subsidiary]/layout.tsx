import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SearchBox } from "@/components/search-box";
import { SUBSIDIARIES, SUBSIDIARY_IDS, isSubsidiaryId } from "@/lib/subsidiaries";

// The three subsidiaries are known at build time. Anything else 404s below.
export function generateStaticParams() {
  return SUBSIDIARY_IDS.map((subsidiary) => ({ subsidiary }));
}

// `params` is awaited inside <Suspense>, as the bundled ISR docs recommend, so the
// layout can be part of the static app shell. An unknown subsidiary never gets this
// far: proxy.ts answers 404 first (notFound() here is only a safety net).
async function Header({ params }: { params: Promise<{ subsidiary: string }> }) {
  const { subsidiary } = await params;
  if (!isSubsidiaryId(subsidiary)) notFound();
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

export default function SubsidiaryLayout({ children, params }: LayoutProps<"/[subsidiary]">) {
  return (
    <>
      <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-slate-50" />}>
        <Header params={params} />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
