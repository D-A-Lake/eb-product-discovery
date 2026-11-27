import { NextResponse, type NextRequest } from "next/server";
import { SUBSIDIARIES } from "@/lib/subsidiaries";

// Host -> storefront. A request to shop.biomol.example/search is rewritten to
// /biomol/search, so ONE Next.js app serves every subsidiary domain. (This file
// replaces what older Next.js versions called middleware.) Path-based URLs such
// as /biomol/search keep working, which is how the PoC is used on localhost.
export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  const subsidiary = Object.values(SUBSIDIARIES).find((s) => s.host === host);
  if (!subsidiary) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname === `/${subsidiary.id}` || pathname.startsWith(`/${subsidiary.id}/`)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = `/${subsidiary.id}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next internals and static files (anything with a file extension).
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
