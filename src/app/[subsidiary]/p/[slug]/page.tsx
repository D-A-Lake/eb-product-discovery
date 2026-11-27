import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ATTRIBUTES, PRODUCT_TYPE_LABELS } from "@/lib/catalogue/attributes";
import { getProduct } from "@/lib/catalogue/get-product";
import { getSearchService } from "@/lib/search";
import { hreflangAlternates, productUrl } from "@/lib/seo";
import { SUBSIDIARIES, isSubsidiaryId } from "@/lib/subsidiaries";
import { OfferPanel } from "./offer-panel";

// Prebuild a handful per subsidiary (stand-in for "best sellers" from sales data).
// Every other product renders on first request and is then cached (ISR).
export async function generateStaticParams({ params }: { params: { subsidiary: string } }) {
  if (!isSubsidiaryId(params.subsidiary)) return [];
  const { hits } = await getSearchService().search({ channel: params.subsidiary, pageSize: 5 });
  return hits.map((h) => ({ slug: h.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[subsidiary]/p/[slug]">): Promise<Metadata> {
  const { subsidiary, slug } = await params;
  if (!isSubsidiaryId(subsidiary)) return {};
  const product = await getProduct(slug);
  if (!product || !product.channels.includes(subsidiary)) return {};
  return {
    title: `${product.name} | ${SUBSIDIARIES[subsidiary].name}`,
    description: product.description,
    alternates: {
      canonical: productUrl(subsidiary, slug), // per product, never per variant
      languages: hreflangAlternates(product), // only subsidiaries that sell it
    },
  };
}

// `params` is awaited inside <Suspense> (see the bundled ISR docs): an unlisted product
// can then be served as an instant app shell and upgraded once its content resolves.
// The real HTTP 404 for unknown/unsold products comes from proxy.ts, because a
// notFound() here runs after the shell has been sent with a 200. The notFound() calls
// below are only a safety net (200 + noindex, never an error).
async function Product({ params, searchParams }: PageProps<"/[subsidiary]/p/[slug]">) {
  const { subsidiary, slug } = await params;
  if (!isSubsidiaryId(subsidiary)) notFound();

  const product = await getProduct(slug); // cached, shared by every subsidiary
  // A subsidiary must not show a product outside its assortment.
  if (!product || !product.channels.includes(subsidiary)) notFound();

  const specs = ATTRIBUTES[product.type];
  return (
    <article className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <Link href={`/${subsidiary}/search?type=${product.type}`} rel="nofollow" className="hover:underline">
          {PRODUCT_TYPE_LABELS[product.type]}
        </Link>
      </nav>
      <header>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        <p className="text-slate-600">
          {product.supplier} · Target: {product.target}
        </p>
      </header>

      <section aria-labelledby="specs-heading">
        <h2 id="specs-heading" className="font-semibold">
          Technical attributes
        </h2>
        <dl className="mt-2 grid max-w-xl grid-cols-[10rem_1fr] gap-y-1 text-sm">
          {specs.map((s) => (
            <div key={s.key} className="contents">
              <dt className="text-slate-500">{s.label}</dt>
              <dd>{product.attributes[s.key]?.join(", ")}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 max-w-prose text-sm">{product.description}</p>
      </section>

      {/* The dynamic hole: price, stock and the variant selector stream in here. */}
      <Suspense fallback={<div className="h-48 animate-pulse rounded bg-slate-100" aria-label="Loading price and availability" />}>
        <OfferPanel product={product} subsidiary={subsidiary} searchParams={searchParams} />
      </Suspense>
    </article>
  );
}

export default function ProductPage(props: PageProps<"/[subsidiary]/p/[slug]">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded bg-slate-100" aria-label="Loading product" />}>
      <Product {...props} />
    </Suspense>
  );
}
