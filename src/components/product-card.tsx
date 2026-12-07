import Link from "next/link";
import { PRODUCT_TYPE_LABELS } from "@/lib/catalogue/attributes";
import type { Offer } from "@/lib/commerce/pricing";
import { formatPrice } from "@/lib/format";
import type { ProductHit } from "@/lib/search/types";
import type { SubsidiaryId } from "@/lib/types";

export function ProductCard({ hit, offers, subsidiary }: { hit: ProductHit; offers: Map<string, Offer>; subsidiary: SubsidiaryId }) {
  // "from" price = cheapest variant we have a price for. No prices at all
  // (pricing service down) -> "Price on request"; the card still renders.
  const prices = hit.variants.map((v) => offers.get(v.sku)).filter((o): o is Offer => o !== undefined);
  const cheapest = prices.sort((a, b) => a.price - b.price)[0];

  return (
    <li className="rounded border border-slate-200 p-4 hover:border-blue-400">
      <p className="text-xs uppercase tracking-wide text-slate-500">
        {PRODUCT_TYPE_LABELS[hit.type]} · {hit.supplier}
      </p>
      <h2 className="mt-1 font-semibold">
        <Link href={`/${subsidiary}/p/${hit.slug}`} className="text-blue-800 hover:underline">
          {hit.name}
        </Link>
      </h2>
      <p className="text-sm text-slate-600">Target: {hit.target}</p>
      <p className="mt-2 text-sm">
        {hit.variants.length} pack sizes ({hit.variants.map((v) => v.packSize).join(", ")}) ·{" "}
        <strong>{cheapest ? `from ${formatPrice(cheapest, subsidiary)}` : "Price on request"}</strong>
      </p>
    </li>
  );
}
