import type { Unit, Variant } from "./types";

// Unit price: what a pack costs per unit, so 5 mg at 40 and 1 g at 300 can be
// compared. Mass is normalised to milligrams, kits to a single test. Packs of
// different kinds (mass vs count) are never converted into each other: a pack of
// antibody and an ELISA kit have no meaningful shared unit.

const MG_PER_UNIT: Record<Exclude<Unit, "test">, number> = { µg: 0.001, mg: 1, g: 1000 };

export interface UnitPrice {
  amount: number;
  per: "mg" | "test";
}

/** The pack's contents in its base unit: milligrams for mass, tests for kits. */
export function baseAmount(variant: Pick<Variant, "amount" | "unit">): number {
  return variant.unit === "test" ? variant.amount : variant.amount * MG_PER_UNIT[variant.unit];
}

export function unitPrice(variant: Pick<Variant, "amount" | "unit">, price: number): UnitPrice {
  return { amount: price / baseAmount(variant), per: variant.unit === "test" ? "test" : "mg" };
}
