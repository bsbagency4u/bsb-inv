import { describe, expect, it } from "vitest";
import {
  calculateProportionalDealQty,
  effectiveLandingRate,
  effectiveUnitCost,
  formatDealSummary,
  parseDealRatio,
  resolvePurchaseScheme,
} from "./purchase-deals";

describe("purchase-deals (Deal vs Manual Free Qty engine)", () => {
  it("parses valid MARG-style deal ratios", () => {
    expect(parseDealRatio("10+2")).toEqual({ buyQty: 10, freeQty: 2, label: "10+2" });
    expect(parseDealRatio(" 20 + 3 ")).toEqual({ buyQty: 20, freeQty: 3, label: "20+3" });
    expect(parseDealRatio("10:1")).toEqual({ buyQty: 10, freeQty: 1, label: "10+1" });
    expect(parseDealRatio("5/1")).toEqual({ buyQty: 5, freeQty: 1, label: "5+1" });
    expect(parseDealRatio("")).toBeNull();
    expect(parseDealRatio("0+2")).toBeNull();
    expect(parseDealRatio("abc")).toBeNull();
  });

  it("TEST A — DEAL: Qty 10, Deal 10+2, Rate ₹10 => Billed 8, Free 2, Stock 10, Bill ₹80, Eff ₹8", () => {
    const resolved = resolvePurchaseScheme({
      mode: "deal",
      quantity: 10,
      dealLabel: "10+2",
    });
    expect(resolved.billedQuantity).toBe(8);
    expect(resolved.dealQuantity).toBe(2);
    expect(resolved.freeQuantity).toBe(0);
    expect(resolved.totalReceivedQuantity).toBe(10);
    const bill = resolved.billedQuantity * 10;
    expect(bill).toBe(80);
    expect(
      effectiveLandingRate({
        eligibleInventoryCost: bill,
        totalReceivedQuantity: resolved.totalReceivedQuantity,
      })
    ).toBe(8);
  });

  it("TEST B — DEAL MULTIPLE: Qty 20, Deal 10+2, Rate ₹10 => Billed 16, Free 4, Stock 20, Bill ₹160, Eff ₹8", () => {
    expect(calculateProportionalDealQty(20, "10+2")).toBe(4);
    const resolved = resolvePurchaseScheme({
      mode: "deal",
      quantity: 20,
      dealLabel: "10+2",
    });
    expect(resolved.billedQuantity).toBe(16);
    expect(resolved.dealQuantity).toBe(4);
    expect(resolved.totalReceivedQuantity).toBe(20);
    const bill = resolved.billedQuantity * 10;
    expect(bill).toBe(160);
    expect(
      effectiveLandingRate({
        eligibleInventoryCost: bill,
        totalReceivedQuantity: resolved.totalReceivedQuantity,
      })
    ).toBe(8);
  });

  it("TEST C — MANUAL FREE: Qty 10, Free 2, Rate ₹10 => Billed 10, Free 2, Stock 12, Bill ₹100, Eff ₹8.3333", () => {
    const resolved = resolvePurchaseScheme({
      mode: "free_qty",
      quantity: 10,
      freeQuantity: 2,
    });
    expect(resolved.billedQuantity).toBe(10);
    expect(resolved.dealQuantity).toBe(0);
    expect(resolved.freeQuantity).toBe(2);
    expect(resolved.totalReceivedQuantity).toBe(12);
    const bill = resolved.billedQuantity * 10;
    expect(bill).toBe(100);
    expect(
      effectiveUnitCost({ billedQty: 10, freeQty: 2, unitPrice: 10 })
    ).toBeCloseTo(8.3333, 4);
  });

  it("formats human-readable deal summaries", () => {
    expect(formatDealSummary(8, 2, "pcs")).toBe("8 + 2 free (10 pcs)");
    expect(formatDealSummary(10, 0, "strip")).toBe("10 strip");
  });
});
