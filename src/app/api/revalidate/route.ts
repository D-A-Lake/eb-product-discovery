import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

// Simulates the webhook a PIM (or Medusa/Payload) would call when a product
// changes. ASSUMPTION: the real one would verify a signed payload; here a shared
// secret header is enough to show the mechanism.
//   curl -X POST localhost:3000/api/revalidate -H "x-secret: dev-secret" -d '{"slug":"..."}'
export async function POST(request: NextRequest) {
  if (request.headers.get("x-secret") !== (process.env.REVALIDATE_SECRET ?? "dev-secret")) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const { slug } = (await request.json()) as { slug?: string };
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
  // "max": keep serving the stale page while the fresh one is rebuilt.
  revalidateTag(`product:${slug}`, "max");
  return NextResponse.json({ revalidated: `product:${slug}` });
}
