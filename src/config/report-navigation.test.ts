import { describe, expect, it } from "vitest";
import {
  REPORT_NAV_CATEGORIES,
  REPORT_NAV_ITEMS,
  getVisibleReportNav,
  isReportHrefActive,
} from "./report-navigation";

describe("Report Navigation Configuration", () => {
  it("contains no duplicate report IDs or duplicate hrefs", () => {
    const ids = REPORT_NAV_ITEMS.map((i) => i.id);
    const hrefs = REPORT_NAV_ITEMS.map((i) => i.href);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(REPORT_NAV_CATEGORIES).toHaveLength(7);
  });

  it("shows pharmacy & deals categories for pharmacy business and hides them for general/services", () => {
    const pharmacyGroups = getVisibleReportNav({ businessType: "pharmacy", permissions: ["*"] });
    const pharmacyCatIds = pharmacyGroups.map((g) => g.category.id);
    expect(pharmacyCatIds).toContain("pharmacy");
    expect(pharmacyGroups.flatMap((g) => g.items).some((i) => i.id === "doctor-sales")).toBe(true);
    expect(pharmacyGroups.flatMap((g) => g.items).some((i) => i.id === "purchase-deals")).toBe(true);

    const generalGroups = getVisibleReportNav({ businessType: "general", permissions: ["*"] });
    const generalCatIds = generalGroups.map((g) => g.category.id);
    expect(generalCatIds).not.toContain("pharmacy");
    expect(generalGroups.flatMap((g) => g.items).some((i) => i.id === "doctor-sales")).toBe(false);
    // Universal reports remain visible
    expect(generalGroups.flatMap((g) => g.items).some((i) => i.id === "sales-register")).toBe(true);
    expect(generalGroups.flatMap((g) => g.items).some((i) => i.id === "customer-ledger")).toBe(true);
  });

  it("accurately highlights direct routes, dashboard, and tab deep links", () => {
    expect(isReportHrefActive("/reports", "/reports", null)).toBe(true);
    expect(isReportHrefActive("/reports", "/reports", "gst")).toBe(false);
    expect(isReportHrefActive("/reports?tab=gst", "/reports", "gst")).toBe(true);
    expect(isReportHrefActive("/reports?tab=stock", "/reports", "stock")).toBe(true);
    expect(isReportHrefActive("/reports/sales-register", "/reports/sales-register", null)).toBe(true);
    expect(isReportHrefActive("/reports/expiry", "/reports/sales-register", null)).toBe(false);
  });
});
