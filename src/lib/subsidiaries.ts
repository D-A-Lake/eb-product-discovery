import type { Subsidiary, SubsidiaryId } from "./types";

// ASSUMPTION: each subsidiary is one Medusa sales channel. Names are used as
// plausible examples; all data in this repo is fictional. Hosts use the
// reserved ".example" TLD.
export const SUBSIDIARIES: Record<SubsidiaryId, Subsidiary> = {
  cambridge: { id: "cambridge", name: "Cambridge Bioscience", country: "UK", currency: "GBP", locale: "en-GB", host: "shop.cambridge.example" },
  biomol: { id: "biomol", name: "Biomol", country: "DE", currency: "EUR", locale: "de-DE", host: "shop.biomol.example" },
  nordic: { id: "nordic", name: "Nordic Biosite", country: "SE", currency: "SEK", locale: "sv-SE", host: "shop.nordic.example" },
};

export const SUBSIDIARY_IDS = Object.keys(SUBSIDIARIES) as SubsidiaryId[];

export function isSubsidiaryId(value: string): value is SubsidiaryId {
  return value in SUBSIDIARIES;
}
