import { describe, expect, it } from "vitest";
import {
  calculateDealFreeQty,
  effectiveUnitCost,
  formatDealSummary,
  parseDealRatio,
} from "./purchase-deals";

describe("purchase-deals", () => {
  it("parses valid MARG-style deal ratios", () => {
    expect(parseDealRatio("10+2")).toEqual({ buyQty: 10, freeQty: 2, label: "10+2" });
    expect(parseDealRatio(" 20 + 3 ")).toEqual({ buyQty: 20, freeQty: 3, label: "20+3" });
    expect(parseDealRatio("10:1")).toEqual({ buyQty: 10, freeQty: 1, label: "10+1" });
    expect(parseDealRatio("5/1")).toEqual({ buyQty: 5, freeQty: 1, label: "5+1" });
    expect(parseDealRatio("")).toBeNull();
    expect(parseDealRatio("0+2")).toBeNull();
    expect(parseDealRatio("abc")).toBeNull();
  });

  it("computes slab-based free quantity from billed quantity", () => {
    expect(calculateDealFreeQty(10, "10+2")).toBe(2);
    expect(calculateDealFreeQty(15, "10+2")).toBe(2);
    expect(calculateDealFreeQty(20, "10+2")).toBe(4);
    expect(calculateDealFreeQty(25, "20+3")).toBe(3);
    expect(calculateDealFreeQty(40, "20+3")).toBe(6);
    expect(calculateDealFreeQty(9, "10+2")).toBe(0);
    expect(calculateDealFreeQty(0, "10+2")).toBe(0);
  });

  it("calculates effective landing rate after free qty and discount", () => {
    // 10 strips @ 100 = 1000, +2 free = 12 strips => 83.3333 per strip
    expect(
      effectiveUnitCost({ billedQty: 10, freeQty: 2, unitPrice: 100 })
    ).toBeCloseTo(83.3333, 4);

    // 20 strips @ 100 - 200 discount = 1800, +3 free = 23 strips => 78.2609
    expect(
      effectiveUnitCost({ billedQty: 20, freeQty: 3, unitPrice: 100, discount: 200 })
    ).toBeCloseTo(78.2609, 4);

    expect(effectiveUnitCost({ billedQty: 0, freeQty: 0, unitPrice: 100 })).toBe(0);
  });

  it("formats human-readable deal summaries", () => {
    expect(formatDealSummary(10, 2, "strip")).toBe("10 + 2 free (12 strip)");
    expect(formatDealSummary(10, 0, "strip")).toBe("10 strip");
  });
});
