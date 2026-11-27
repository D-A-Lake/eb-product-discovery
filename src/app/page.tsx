import Link from "next/link";
import { SUBSIDIARIES } from "@/lib/subsidiaries";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">Product discovery proof of concept</h1>
      <p className="mt-2 text-slate-600">
        One storefront codebase serving three subsidiaries (sales channels). All data is fictional and generated.
      </p>
      <ul className="mt-6 space-y-3">
        {Object.values(SUBSIDIARIES).map((s) => (
          <li key={s.id} className="rounded border border-slate-200 p-4">
            <Link href={`/${s.id}`} className="font-semibold text-blue-800 hover:underline">
              {s.name}
            </Link>
            <p className="text-sm text-slate-500">
              {s.country} · {s.currency} · mapped host: {s.host}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
