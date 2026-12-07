import type { SubsidiaryId } from "./types";

export const SITE_URL = process.env.SITE_URL ?? "http://localhost:3000";

/**
 * Absolute public URL for canonical tags, hreflang and JSON-LD.
 * PoC: path-based (/cambridge/...). With real domains this is the ONE function
 * that changes: it would return `https://${SUBSIDIARIES[sub].host}${path}`.
 */
export function publicUrl(subsidiary: SubsidiaryId, path: string): string {
  return `${SITE_URL}/${subsidiary}${path}`;
}
