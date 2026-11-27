import type { Offer } from "./commerce/pricing";
import { SUBSIDIARIES } from "./subsidiaries";
import type { SubsidiaryId } from "./types";

export function formatPrice(offer: Offer, channel: SubsidiaryId): string {
  return new Intl.NumberFormat(SUBSIDIARIES[channel].locale, { style: "currency", currency: offer.currency }).format(offer.price);
}

export const AVAILABILITY_LABEL = {
  in_stock: "In stock",
  low_stock: "Low stock",
  backorder: "Backorder",
} as const;
