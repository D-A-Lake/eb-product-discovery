import type { ProductType } from "../types";

// Attribute registry: the single source of truth for "which attributes does a
// product type have". The generator uses it to create data and the search
// service uses it to decide which facets to show. Adding a product type means
// adding one entry here, with no schema or mapping change.

export interface AttributeSpec {
  key: string;
  label: string;
  values: string[];
  /** true = a product can have several values (e.g. reactivity). */
  multi?: boolean;
}

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  antibody: "Antibodies",
  protein: "Proteins",
  elisa: "ELISA kits",
  "small-molecule": "Small molecules",
};

export const ATTRIBUTES: Record<ProductType, AttributeSpec[]> = {
  antibody: [
    { key: "host", label: "Host", values: ["Rabbit", "Mouse", "Goat", "Rat"] },
    { key: "reactivity", label: "Reactivity", values: ["Human", "Mouse", "Rat", "Bovine"], multi: true },
    { key: "clonality", label: "Clonality", values: ["Monoclonal", "Polyclonal"] },
    { key: "conjugate", label: "Conjugate", values: ["Unconjugated", "HRP", "FITC", "PE", "Biotin"] },
    { key: "applications", label: "Applications", values: ["WB", "IHC", "ICC", "ELISA", "Flow cytometry"], multi: true },
  ],
  protein: [
    { key: "species", label: "Species", values: ["Human", "Mouse", "Rat"] },
    { key: "expression_host", label: "Expression host", values: ["E. coli", "HEK293", "CHO", "Insect cells"] },
    { key: "tag", label: "Tag", values: ["His", "GST", "Fc", "Tag-free"] },
    { key: "purity", label: "Purity", values: [">90%", ">95%", ">98%"] },
  ],
  elisa: [
    { key: "species", label: "Species", values: ["Human", "Mouse", "Rat"] },
    { key: "sample_type", label: "Sample type", values: ["Serum", "Plasma", "Cell culture supernatant", "Urine"], multi: true },
    { key: "sensitivity", label: "Sensitivity", values: ["<1 pg/mL", "1-10 pg/mL", ">10 pg/mL"] },
    { key: "range", label: "Detection range", values: ["Narrow", "Standard", "Wide"] },
  ],
  "small-molecule": [
    { key: "purity", label: "Purity", values: [">95%", ">98%", ">99%"] },
    { key: "activity", label: "Activity", values: ["Inhibitor", "Agonist", "Antagonist", "Activator"] },
    { key: "solvent", label: "Solubility", values: ["DMSO", "Water", "Ethanol"], multi: true },
  ],
};

export const PRODUCT_TYPES = Object.keys(ATTRIBUTES) as ProductType[];
