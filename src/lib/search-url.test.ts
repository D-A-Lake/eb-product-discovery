import { describe, expect, it } from "vitest";
import { parseSearchState, searchHref, toggleFilter } from "./search-url";

describe("search URL state", () => {
  it("round-trips query, repeated filters and page", () => {
    const state = parseSearchState({ q: "egfr", type: "antibody", host: ["Rabbit", "Mouse"], page: "2", junk: "x" });
    expect(state).toEqual({ q: "egfr", filters: { type: ["antibody"], host: ["Rabbit", "Mouse"] }, page: 2 });
    expect(searchHref("biomol", state)).toBe("/biomol/search?q=egfr&type=antibody&host=Rabbit&host=Mouse&page=2");
  });

  it("toggles a value and returns to page 1", () => {
    const state = parseSearchState({ q: "egfr", host: "Rabbit", page: "3" });
    expect(toggleFilter(state, "host", "Mouse").filters.host).toEqual(["Rabbit", "Mouse"]);
    expect(toggleFilter(state, "host", "Rabbit").filters.host).toBeUndefined();
    expect(toggleFilter(state, "host", "Mouse").page).toBe(1);
  });

  it("clears attribute filters when the product type changes", () => {
    const state = parseSearchState({ type: "antibody", host: "Rabbit" });
    // Type is multi-select (OR), so protein is added; the host filter is dropped.
    expect(toggleFilter(state, "type", "protein").filters).toEqual({ type: ["antibody", "protein"] });
  });
});
