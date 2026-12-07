/**
 * Normalise a catalogue number for comparison: uppercase, letters and digits only.
 *
 * Scientists copy numbers from papers, PDFs and emails, so the same product
 * arrives as "hx1042-100ug", "HX 1042 100UG" or "HX1042–100UG" (en dash).
 * Stripping everything that is not A-Z / 0-9 makes all of those equal.
 * In Elasticsearch this is a keyword sub-field using the same normalisation.
 */
export function normaliseCatalogueNumber(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
