import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SUBSIDIARIES, isSubsidiaryId } from "@/lib/subsidiaries";

async function Welcome({ params }: { params: Promise<{ subsidiary: string }> }) {
  const { subsidiary } = await params;
  if (!isSubsidiaryId(subsidiary)) notFound();
  const examples = ["EGFR", "rabbit monoclonal", "tnf-alpha elisa"];
  return (
    <>
      <h1 className="text-2xl font-bold">{SUBSIDIARIES[subsidiary].name}</h1>
      <p className="mt-2 text-slate-600">Search life-science reagents by name, target, attribute or supplier catalogue number.</p>
      <p className="mt-4 text-sm">Try:</p>
      <ul className="mt-1 flex flex-wrap gap-2">
        {examples.map((q) => (
          <li key={q}>
            <Link href={`/${subsidiary}/search?q=${encodeURIComponent(q)}`} className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
              {q}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function StorefrontHome({ params }: PageProps<"/[subsidiary]">) {
  return (
    <Suspense>
      <Welcome params={params} />
    </Suspense>
  );
}
