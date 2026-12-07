import { NextResponse, type NextRequest } from "next/server";
import { getSearchService } from "@/lib/search";
import { SUBSIDIARIES, isSubsidiaryId } from "@/lib/subsidiaries";

// proxy.ts (what older Next.js versions called middleware) does two jobs, both
// before any rendering happens:
//
// 1. HOST -> STOREFRONT. shop.biomol.example/search is rewritten to /biomol/search,
//    so ONE Next.js app serves every subsidiary domain. Path URLs such as
//    /biomol/search keep working, which is how the PoC is used on localhost.
//
// 2. REAL 404s. With Cache Components the prerendered shell is sent first with a
//    200, so notFound() inside a page cannot change the status (the bundled docs
//    say to check in proxy instead). Unknown subsidiaries and products a
//    subsidiary does not sell get a genuine 404 from here. ASSUMPTION: in production this lookup is a fast key-value
//    read (slug -> channels, status), never a full fetch; the same place can answer
//    410 Gone for discontinued products.
export async function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  const hostSubsidiary = Object.values(SUBSIDIARIES).find((s) => s.host === host);

  let pathname = request.nextUrl.pathname;
  const alreadyPrefixed = hostSubsidiary && (pathname === `/${hostSubsidiary.id}` || pathname.startsWith(`/${hostSubsidiary.id}/`));
  if (hostSubsidiary && !alreadyPrefixed) pathname = `/${hostSubsidiary.id}${pathname === "/" ? "" : pathname}`;

  const [first, section, slug] = pathname.split("/").filter(Boolean);
  // Answer the 404 directly. (Rewriting to a missing route looks tempting, but its
  // first render can come back as a 200 before the 404 is cached, so the status is
  // not reliable.) noindex is belt and braces for crawlers.
  const notFound = () =>
    new NextResponse('<!doctype html><title>Not found</title><h1>404: page not found</h1><p><a href="/">Back to the storefronts</a></p>', {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" },
    });

  if (first !== undefined) {
    if (!isSubsidiaryId(first)) return notFound();
    if (section === "p" && slug) {
      const product = await getSearchService().getProductBySlug(slug);
      if (!product || !product.channels.includes(first)) return notFound();
    }
  }

  if (pathname === request.nextUrl.pathname) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next internals, API routes and static files (anything with a file extension).
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
