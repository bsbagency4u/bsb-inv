import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookOpen,
  Boxes,
  ClockAlert,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  LayoutDashboard,
  LineChart,
  PackageSearch,
  Percent,
  Pill,
  Receipt,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Trophy,
  Undo2,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import { businessSupportsPurchaseDeals, businessTracksBatches } from "@/config/business-types";
import type { GstRegistrationType } from "@/types/domain";

export type ReportNavCategoryId =
  | "sales"
  | "purchases"
  | "inventory"
  | "pharmacy"
  | "gst"
  | "finance"
  | "analytics";

export interface ReportNavCategory {
  id: ReportNavCategoryId;
  title: string;
  description: string;
  icon: LucideIcon;
  pharmacyOnly?: boolean;
}

export interface ReportNavItem {
  id: string;
  title: string;
  category: ReportNavCategoryId;
  href: string;
  icon: LucideIcon;
  keywords: string[];
  requiredPermission?: string;
  pharmacyOnly?: boolean;
  dealsOnly?: boolean;
  gstRegisteredOnly?: boolean;
}

export const REPORT_NAV_CATEGORIES: ReportNavCategory[] = [
  {
    id: "sales",
    title: "Sales Reports",
    description: "Sales registers, bill statements, party, item, returns & doctor sales",
    icon: FileText,
  },
  {
    id: "purchases",
    title: "Purchase Reports",
    description: "Purchase register, deals, returns, POs & rate variance",
    icon: Receipt,
  },
  {
    id: "inventory",
    title: "Stock & Inventory Reports",
    description: "Current stock, ledger, item register, warehouses, racks & aging",
    icon: Boxes,
  },
  {
    id: "pharmacy",
    title: "Expiry & Pharmacy Reports",
    description: "Expiry, batch stock, salt composition, schedules & medicine margin",
    icon: Pill,
    pharmacyOnly: true,
  },
  {
    id: "gst",
    title: "GST & Tax Reports",
    description: "GSTR-1, GSTR-3B, GSTR-2B, HSN, rate-wise & B2B/B2C registers",
    icon: ShieldCheck,
  },
  {
    id: "finance",
    title: "Finance & Accounts Reports",
    description: "Customer/supplier ledgers, ageing, daily collection & payments",
    icon: Landmark,
  },
  {
    id: "analytics",
    title: "Business Analytics / MIS",
    description: "Gross profit, sales vs purchase, discounts, top medicines & builder",
    icon: LineChart,
  },
];

export const REPORT_NAV_ITEMS: ReportNavItem[] = [
  // ── SALES REPORTS ──────────────────────────────────────────────────────────
  {
    id: "sales-register",
    title: "Sales Register",
    category: "sales",
    href: "/reports/sales-register",
    icon: FileText,
    keywords: ["sales", "register", "b2b", "b2c", "cash", "credit", "walk-in"],
  },
  {
    id: "bill-wise-sales-statement",
    title: "Bill-wise Sales Statement",
    category: "sales",
    href: "/reports/bill-wise-sales-statement",
    icon: FileSpreadsheet,
    keywords: ["bill", "gross", "net", "returns", "statement"],
  },
  {
    id: "party-wise-sales",
    title: "Party-wise Sales & Tax Summary",
    category: "sales",
    href: "/reports/party-wise-sales",
    icon: Users,
    keywords: ["party", "walk-in", "gstin", "customer"],
  },
  {
    id: "customer-wise-sales-summary",
    title: "Customer-wise Sales Summary",
    category: "sales",
    href: "/reports/customer-wise-sales-summary",
    icon: Users,
    keywords: ["customer", "average", "invoice", "summary"],
  },
  {
    id: "item-wise-sales-register",
    title: "Item-wise Sales Register",
    category: "sales",
    href: "/reports/item-wise-sales-register",
    icon: Layers,
    keywords: ["item", "product", "hsn", "batch", "sales"],
  },
  {
    id: "sales-return-register",
    title: "Sales Return & Credit Note Register",
    category: "sales",
    href: "/reports/sales-return-register",
    icon: Undo2,
    keywords: ["return", "credit note", "refund", "sales return"],
  },
  {
    id: "doctor-sales",
    title: "Doctor-wise Sales",
    category: "sales",
    href: "/reports/doctor",
    icon: Stethoscope,
    keywords: ["doctor", "prescription", "clinic", "pharmacy"],
    pharmacyOnly: true,
  },

  // ── PURCHASE REPORTS ───────────────────────────────────────────────────────
  {
    id: "purchase-register",
    title: "Purchase Register",
    category: "purchases",
    href: "/reports/purchase-register",
    icon: Receipt,
    keywords: ["purchase", "bill", "supplier", "gst", "deal", "free"],
  },
  {
    id: "purchase-return-register",
    title: "Purchase Return & Debit Note Register",
    category: "purchases",
    href: "/reports/purchase-return-register",
    icon: RotateCcw,
    keywords: ["purchase return", "debit note", "supplier return"],
  },
  {
    id: "purchase-rate-comparison",
    title: "Purchase Rate Variance & Comparison",
    category: "purchases",
    href: "/reports/purchase-rate-comparison",
    icon: Scale,
    keywords: ["rate", "variance", "comparison", "landing", "supplier"],
  },
  {
    id: "purchase-deals",
    title: "Purchase Deals & Free Quantity",
    category: "purchases",
    href: "/reports/purchase",
    icon: Percent,
    keywords: ["marg", "deal", "free qty", "10+2", "scheme"],
    dealsOnly: true,
  },
  {
    id: "purchase-item-summary",
    title: "Purchase-wise Batch & Item Analysis",
    category: "purchases",
    href: "/reports/purchase-item-summary",
    icon: Layers,
    keywords: ["purchase", "batch", "hsn", "item", "landing rate"],
  },
  {
    id: "purchase-order-register",
    title: "Purchase Order & Pending PO Register",
    category: "purchases",
    href: "/reports/purchase-order-register",
    icon: PackageSearch,
    keywords: ["po", "purchase order", "pending"],
  },

  // ── STOCK & INVENTORY REPORTS ──────────────────────────────────────────────
  {
    id: "stock-classic",
    title: "Current Stock, Ledger & Movement (26)",
    category: "inventory",
    href: "/reports?tab=stock",
    icon: Boxes,
    keywords: ["current stock", "stock ledger", "movement", "abc", "valuation"],
  },
  {
    id: "warehouse-stock-register",
    title: "Warehouse-wise Stock",
    category: "inventory",
    href: "/reports/warehouse-stock-register",
    icon: Warehouse,
    keywords: ["warehouse", "godown", "stock", "valuation"],
  },
  {
    id: "stock-aging-valuation",
    title: "Stock Aging & Valuation",
    category: "inventory",
    href: "/reports/stock-aging-valuation",
    icon: ClockAlert,
    keywords: ["aging", "valuation", "dead stock"],
  },
  {
    id: "rack-location-stock",
    title: "Rack / Bin Location Stock",
    category: "inventory",
    href: "/reports/rack-location-stock",
    icon: Layers,
    keywords: ["rack", "bin", "shelf", "location"],
  },
  {
    id: "item-register",
    title: "Item Register (Opening / In / Out / Closing)",
    category: "inventory",
    href: "/reports/item-register",
    icon: BookOpen,
    keywords: ["item register", "opening", "closing", "reconciliation"],
  },

  // ── EXPIRY & PHARMACY REPORTS ──────────────────────────────────────────────
  {
    id: "expiry-report",
    title: "Expiry Stock Register",
    category: "pharmacy",
    href: "/reports/expiry",
    icon: ClockAlert,
    keywords: ["expiry", "near expiry", "expired", "batch"],
    pharmacyOnly: true,
  },
  {
    id: "batch-wise-stock-register",
    title: "Batch-wise Stock & Expiry",
    category: "pharmacy",
    href: "/reports/batch-wise-stock-register",
    icon: Layers,
    keywords: ["batch", "mrp", "ptr", "expiry"],
    pharmacyOnly: true,
  },
  {
    id: "fast-slow-non-moving-medicines",
    title: "Fast / Slow / Non-Moving Medicines",
    category: "pharmacy",
    href: "/reports/fast-slow-non-moving-medicines",
    icon: TrendingUp,
    keywords: ["fast", "slow", "non-moving", "dead stock", "velocity"],
    pharmacyOnly: true,
  },
  {
    id: "salt-generic-stock",
    title: "Salt / Generic-wise Stock",
    category: "pharmacy",
    href: "/reports/salt-generic-stock",
    icon: Pill,
    keywords: ["salt", "generic", "composition"],
    pharmacyOnly: true,
  },
  {
    id: "schedule-report",
    title: "Schedule H / H1 / X Register",
    category: "pharmacy",
    href: "/reports/schedule",
    icon: ShieldCheck,
    keywords: ["schedule", "h", "h1", "x", "narcotics"],
    pharmacyOnly: true,
  },
  {
    id: "medicine-profitability",
    title: "Medicine-wise Margin",
    category: "pharmacy",
    href: "/reports/medicine-profitability",
    icon: BarChart3,
    keywords: ["margin", "profitability", "medicine"],
    pharmacyOnly: true,
  },
  {
    id: "company-manufacturer-stock",
    title: "Company / Manufacturer-wise Stock",
    category: "pharmacy",
    href: "/reports/company-manufacturer-stock",
    icon: Boxes,
    keywords: ["company", "manufacturer", "brand"],
    pharmacyOnly: true,
  },

  // ── GST & TAX REPORTS ──────────────────────────────────────────────────────
  {
    id: "sales-gst-register",
    title: "Sales GST Register",
    category: "gst",
    href: "/reports/sales-gst-register",
    icon: FileText,
    keywords: ["sales gst", "cgst", "sgst", "igst", "outward"],
  },
  {
    id: "purchase-gst-register",
    title: "Purchase GST Register",
    category: "gst",
    href: "/reports/purchase-gst-register",
    icon: Receipt,
    keywords: ["purchase gst", "itc", "rcm", "inward"],
  },
  {
    id: "gst-compliance-centre",
    title: "GSTR-1, GSTR-3B, GSTR-2B & Annual",
    category: "gst",
    href: "/reports?tab=gst",
    icon: ShieldCheck,
    keywords: ["gstr-1", "gstr-3b", "gstr-2b", "ims", "cmp-08", "gstr-4", "gstr-9", "recon"],
  },
  {
    id: "tax-rate-wise-summary",
    title: "GST Rate-wise Summary",
    category: "gst",
    href: "/reports/tax-rate-wise-summary",
    icon: Percent,
    keywords: ["slab", "rate", "5%", "12%", "18%"],
  },
  {
    id: "hsn-sac-summary",
    title: "HSN Summary",
    category: "gst",
    href: "/reports/hsn-sac-summary",
    icon: Layers,
    keywords: ["hsn", "sac", "table 12"],
  },
  {
    id: "b2b-b2c-party-summary",
    title: "B2B / B2C Classification Summary",
    category: "gst",
    href: "/reports/b2b-b2c-party-summary",
    icon: Users,
    keywords: ["b2b", "b2c", "composition", "walk-in"],
  },

  // ── FINANCE & ACCOUNTS REPORTS ─────────────────────────────────────────────
  {
    id: "customer-ledger",
    title: "Customer Ledger",
    category: "finance",
    href: "/reports/customer-ledger",
    icon: BookOpen,
    keywords: ["customer ledger", "running balance", "debit", "credit"],
  },
  {
    id: "supplier-ledger",
    title: "Supplier Ledger",
    category: "finance",
    href: "/reports/supplier-ledger",
    icon: BookOpen,
    keywords: ["supplier ledger", "payable", "running balance"],
  },
  {
    id: "customer-balance-summary",
    title: "Customer Outstanding & Ageing",
    category: "finance",
    href: "/reports/customer-balance-summary",
    icon: Users,
    keywords: ["receivable", "outstanding", "ageing", "customer"],
  },
  {
    id: "supplier-balance-summary",
    title: "Supplier Outstanding & Ageing",
    category: "finance",
    href: "/reports/supplier-balance-summary",
    icon: Users,
    keywords: ["payable", "outstanding", "ageing", "supplier"],
  },
  {
    id: "daily-collection",
    title: "Daily Collection (User-wise)",
    category: "finance",
    href: "/reports/daily-collection",
    icon: Wallet,
    keywords: ["daily collection", "cashier", "user", "cash"],
  },
  {
    id: "daily-sales-collection",
    title: "Daily Sales Collection (Mode Split)",
    category: "finance",
    href: "/reports/daily-sales-collection",
    icon: Wallet,
    keywords: ["upi", "card", "cash", "bank", "collection"],
  },
  {
    id: "payment-mode-summary",
    title: "Payment Mode Summary",
    category: "finance",
    href: "/reports/payment-mode-summary",
    icon: Landmark,
    keywords: ["payment mode", "cash", "upi", "bank", "net flow"],
  },
  {
    id: "supplier-payment-register",
    title: "Supplier Payment Register",
    category: "finance",
    href: "/reports/supplier-payment-register",
    icon: Receipt,
    keywords: ["supplier payment", "payout"],
  },
  {
    id: "outstanding-invoice-register",
    title: "Bill-wise Outstanding",
    category: "finance",
    href: "/reports/outstanding-invoice-register",
    icon: FileSpreadsheet,
    keywords: ["outstanding", "due", "unpaid", "bill"],
  },
  {
    id: "finance-cashbook",
    title: "Finance & Cashbook Overview",
    category: "finance",
    href: "/reports?tab=finance",
    icon: Landmark,
    keywords: ["cashbook", "finance", "advances", "recon"],
  },

  // ── BUSINESS ANALYTICS / MIS ───────────────────────────────────────────────
  {
    id: "gross-profit-analysis",
    title: "Gross Profit Analysis",
    category: "analytics",
    href: "/reports/gross-profit-analysis",
    icon: TrendingUp,
    keywords: ["gross profit", "margin", "item", "invoice", "customer"],
  },
  {
    id: "sales-vs-purchase",
    title: "Sales vs Purchase Trend",
    category: "analytics",
    href: "/reports/sales-vs-purchase",
    icon: LineChart,
    keywords: ["trend", "sales vs purchase", "spread"],
  },
  {
    id: "discount-return-analysis",
    title: "Discount & Return Analysis",
    category: "analytics",
    href: "/reports/discount-return-analysis",
    icon: Percent,
    keywords: ["discount", "return", "ratio"],
  },
  {
    id: "top-medicines",
    title: "Top 10 Medicines Analysis",
    category: "analytics",
    href: "/reports/top-medicines",
    icon: Trophy,
    keywords: ["top 10", "top selling", "medicines"],
    pharmacyOnly: true,
  },
  {
    id: "custom-report-builder",
    title: "My Reports (Custom Builder)",
    category: "analytics",
    href: "/reports/custom",
    icon: Sparkles,
    keywords: ["custom", "my reports", "builder"],
  },
];

export interface ReportNavTreeGroup {
  category: ReportNavCategory;
  items: ReportNavItem[];
}

export function getVisibleReportNav(context: {
  businessType?: string | null;
  gstRegistrationType?: GstRegistrationType | null;
  permissions?: string[] | null;
}): ReportNavTreeGroup[] {
  const tracksBatches = businessTracksBatches(context.businessType);
  const supportsDeals = businessSupportsPurchaseDeals(context.businessType);
  const perms = context.permissions ?? ["*"];
  const hasAll = perms.includes("*");

  const visibleItems = REPORT_NAV_ITEMS.filter((item) => {
    if (item.pharmacyOnly && !tracksBatches) return false;
    if (item.dealsOnly && !supportsDeals) return false;
    if (
      item.gstRegisteredOnly &&
      (context.gstRegistrationType === "unregistered" || !context.gstRegistrationType)
    ) {
      return false;
    }
    if (item.requiredPermission && !hasAll && !perms.includes(item.requiredPermission)) {
      return false;
    }
    return true;
  });

  return REPORT_NAV_CATEGORIES.filter((cat) => !(cat.pharmacyOnly && !tracksBatches))
    .map((category) => ({
      category,
      items: visibleItems.filter((item) => item.category === category.id),
    }))
    .filter((group) => group.items.length > 0);
}

export function isReportHrefActive(
  href: string,
  pathname: string,
  tabParam: string | null
): boolean {
  const [hrefPath, hrefQuery] = href.split("?");
  if (hrefQuery) {
    const targetTab = new URLSearchParams(hrefQuery).get("tab");
    return pathname === hrefPath && tabParam === targetTab;
  }
  if (hrefPath === "/reports") {
    return pathname === "/reports" && (!tabParam || tabParam === "centre");
  }
  return pathname === hrefPath;
}

export const REPORTS_DASHBOARD_ITEM = {
  id: "reports-dashboard",
  title: "Reports Dashboard",
  href: "/reports",
  icon: LayoutDashboard,
};
