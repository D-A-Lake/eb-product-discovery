import { describe, expect, it } from "vitest";
import { unitPrice } from "./units";

describe("unitPrice", () => {
  it("normalises mass to price per mg, whatever unit the pack uses", () => {
    expect(unitPrice({ amount: 500, unit: "µg" }, 10)).toEqual({ amount: 20, per: "mg" });
    expect(unitPrice({ amount: 5, unit: "mg" }, 10)).toEqual({ amount: 2, per: "mg" });
    expect(unitPrice({ amount: 1, unit: "g" }, 10)).toEqual({ amount: 0.01, per: "mg" });
  });

  it("makes different pack sizes comparable", () => {
    const small = unitPrice({ amount: 100, unit: "µg" }, 50); // 500 per mg
    const large = unitPrice({ amount: 1, unit: "mg" }, 300); // 300 per mg
    expect(large.amount).toBeLessThan(small.amount);
  });

  it("prices kits per test, using the total number of tests", () => {
    expect(unitPrice({ amount: 192, unit: "test" }, 960)).toEqual({ amount: 5, per: "test" });
  });
});
