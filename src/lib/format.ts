import type { Offer } from "./commerce/pricing";
import type { UnitPrice } from "./units";
import { SUBSIDIARIES } from "./subsidiaries";
import type { SubsidiaryId } from "./types";

export function formatPrice(offer: Offer, channel: SubsidiaryId): string {
  return new Intl.NumberFormat(SUBSIDIARIES[channel].locale, { style: "currency", currency: offer.currency }).format(offer.price);
}

// Unit prices are small (e.g. 0.0073 per mg), so show more decimals below 1.
export function formatUnitPrice(unit: UnitPrice, currency: Offer["currency"], subsidiary: SubsidiaryId): string {
  const digits = unit.amount < 1 ? 4 : 2;
  const money = new Intl.NumberFormat(SUBSIDIARIES[subsidiary].locale, {
    style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: digits,
  }).format(unit.amount);
  return `${money} / ${unit.per}`;
}

export const AVAILABILITY_LABEL = {
  in_stock: "In stock",
  low_stock: "Low stock",
  backorder: "Backorder",
} as const;
