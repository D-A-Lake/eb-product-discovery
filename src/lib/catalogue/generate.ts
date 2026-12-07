import { ATTRIBUTES, PRODUCT_TYPES } from "./attributes";
import { SUBSIDIARY_IDS } from "../subsidiaries";
import type { Attributes, Product, ProductType, SubsidiaryId, Unit, Variant } from "../types";

// Deterministic mock "PIM": same seed => byte-identical catalogue on every run
// and machine. That makes tests stable and demos repeatable. Math.random()
// is never used.

/** mulberry32: a tiny seeded PRNG. Returns floats in [0, 1). */
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;

const pick = <T,>(rng: Rng, items: T[]): T => items[Math.floor(rng() * items.length)];

/** Pick 1..max distinct items. */
function pickSome<T>(rng: Rng, items: T[], max: number): T[] {
  const count = 1 + Math.floor(rng() * Math.min(max, items.length));
  const pool = [...items];
  const chosen: T[] = [];
  while (chosen.length < count) chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return chosen;
}

const TARGETS = [
  "EGFR", "TNF-alpha", "IL-6", "IL-2", "CD3", "CD4", "CD8", "CD20", "VEGFA", "p53",
  "HER2", "PD-1", "PD-L1", "CTLA-4", "IFN-gamma", "GAPDH", "Beta-actin", "AKT1", "mTOR",
  "STAT3", "NF-kB p65", "BRCA1", "KRAS", "ERK1/2", "Caspase-3", "Insulin", "Leptin",
  "BDNF", "NGF", "TGF-beta 1", "IL-1 beta", "IL-10", "MMP9", "HIF-1 alpha", "Ki-67",
];

const SUPPLIERS: { name: string; prefix: string }[] = [
  { name: "Helix Reagents", prefix: "HX" },
  { name: "Orbis Biologics", prefix: "OB" },
  { name: "Tandem Labs", prefix: "TL" },
  { name: "Northgate Bio", prefix: "NG" },
];

// Pack sizes per type; a product gets the first 2..5 of its list.
// `code` is how the supplier prints it in the catalogue number; the rest is structured.
interface Pack {
  code: string;
  label: string;
  amount: number;
  unit: Unit;
}
const mass = (amount: number, unit: "µg" | "mg" | "g"): Pack => ({
  code: `${amount}${unit === "µg" ? "UG" : unit.toUpperCase()}`,
  label: `${amount} ${unit}`,
  amount,
  unit,
});
// A kit of N plates of 96 tests: amount is the TOTAL number of tests.
const kit = (plates: number): Pack => ({
  code: plates === 1 ? "96T" : `${plates}X96T`,
  label: plates === 1 ? "96 tests" : `${plates} x 96 tests`,
  amount: plates * 96,
  unit: "test",
});
const PACK_SIZES: Record<ProductType, Pack[]> = {
  antibody: [mass(25, "µg"), mass(100, "µg"), mass(400, "µg"), mass(1, "mg"), mass(5, "mg")],
  protein: [mass(10, "µg"), mass(50, "µg"), mass(500, "µg"), mass(1, "mg"), mass(5, "mg")],
  elisa: [kit(1), kit(2), kit(5), kit(10), kit(20)],
  "small-molecule": [mass(5, "mg"), mass(25, "mg"), mass(100, "mg"), mass(500, "mg"), mass(1, "g")],
};

// Rough share of the catalogue per type.
const TYPE_WEIGHTS: [ProductType, number][] = [
  ["antibody", 0.4], ["protein", 0.25], ["elisa", 0.2], ["small-molecule", 0.15],
];

// Chance each subsidiary stocks a product (assortments differ per subsidiary).
const ASSORTMENT_RATE: Record<SubsidiaryId, number> = { cambridge: 0.85, biomol: 0.7, nordic: 0.55 };

function pickType(rng: Rng): ProductType {
  let roll = rng();
  for (const [type, weight] of TYPE_WEIGHTS) {
    if (roll < weight) return type;
    roll -= weight;
  }
  return PRODUCT_TYPES[0];
}

const slugify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function makeAttributes(rng: Rng, type: ProductType): Attributes {
  const attrs: Attributes = {};
  for (const spec of ATTRIBUTES[type]) {
    attrs[spec.key] = spec.multi ? pickSome(rng, spec.values, 3) : [pick(rng, spec.values)];
  }
  return attrs;
}

function makeName(type: ProductType, target: string, attrs: Attributes, clone: string): string {
  switch (type) {
    case "antibody":
      return `Anti-${target} antibody [${clone}] (${attrs.conjugate[0]})`;
    case "protein":
      return `Recombinant ${attrs.species[0]} ${target} protein (${attrs.tag[0]}-tag)`;
    case "elisa":
      return `${attrs.species[0]} ${target} ELISA kit`;
    case "small-molecule":
      return `${target} ${attrs.activity[0].toLowerCase()} ${clone}`;
  }
}

export interface GenerateOptions {
  seed?: number;
  products?: number;
}

export function generateCatalogue({ seed = 42, products = 3000 }: GenerateOptions = {}): Product[] {
  const rng = makeRng(seed);
  const catalogue: Product[] = [];

  for (let i = 0; i < products; i++) {
    const type = pickType(rng);
    const target = pick(rng, TARGETS);
    const supplier = pick(rng, SUPPLIERS);
    const attributes = makeAttributes(rng, type);
    const clone = `${1 + Math.floor(rng() * 9)}${String.fromCharCode(65 + Math.floor(rng() * 26))}${1 + Math.floor(rng() * 9)}`;
    const name = makeName(type, target, attributes, clone);

    // Index in the id keeps slugs and catalogue numbers unique across the run.
    const id = `P${String(i + 1).padStart(6, "0")}`;
    const baseNumber = `${supplier.prefix}${1000 + i}`;

    const packs = PACK_SIZES[type].slice(0, 2 + Math.floor(rng() * 4)); // 2..5 variants
    const variants: Variant[] = packs.map((pack, v) => ({
      sku: `${id}-${v + 1}`,
      // Hyphenated, as suppliers print them. Search normalises these.
      catalogueNumber: `${baseNumber}-${pack.code}`,
      packSize: pack.label,
      amount: pack.amount,
      unit: pack.unit,
    }));

    const channels = SUBSIDIARY_IDS.filter((c) => rng() < ASSORTMENT_RATE[c]);
    // Every product must be sold somewhere, so fall back to the first subsidiary.
    if (channels.length === 0) channels.push(SUBSIDIARY_IDS[0]);

    catalogue.push({
      id,
      slug: `${slugify(name)}-${id.toLowerCase()}`,
      name,
      type,
      target,
      supplier: supplier.name,
      description: `${name} from ${supplier.name}. Validated for research use only; not for diagnostic procedures.`,
      attributes,
      variants,
      channels,
    });
  }
  return catalogue;
}
