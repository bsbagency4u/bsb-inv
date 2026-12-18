import type {
  Brand,
  Category,
  Customer,
  Payment,
  Product,
  ProductBatch,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  SalesInvoice,
  SalesReturn,
  StockLocation,
  StockMovement,
  Supplier,
  Warehouse,
} from "@/types/domain";
import type {
  EnterpriseReportColumn,
  EnterpriseReportQuery,
  EnterpriseReportResult,
  EnterpriseReportRow,
  ReportSummaryItem,
} from "./enterprise-types";

export interface EnterpriseDataset {
  salesInvoices: SalesInvoice[];
  salesReturns: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseOrders: PurchaseOrder[];
  purchaseReturns: PurchaseReturn[];
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  batches: ProductBatch[];
  categories: Category[];
  brands: Brand[];
  warehouses: Warehouse[];
  locations: StockLocation[];
  movements: StockMovement[];
  payments: Payment[];
  cashiers?: Array<{ userId: string; name: string }>;
}

export interface ResolvedSalesParty {
  name: string;
  phone: string;
  gstin: string;
  registrationType: string;
  placeOfSupply: string;
  classification: string;
  isB2b: boolean;
  b2bLabel: "B2B" | "B2C";
  partyKey: string;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function extractWalkInFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  for (const line of notes.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.toLowerCase().startsWith("walk-in:")) {
      const val = trimmed.slice(8).trim();
      if (val) return val;
    }
  }
  return null;
}

export function extractDoctorFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  for (const line of notes.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.toLowerCase().startsWith("doctor:")) {
      const val = trimmed.slice(7).trim();
      if (val) return val;
    }
  }
  return null;
}

export function resolveSalesPartyInfo(
  inv: SalesInvoice,
  customerMap: Map<string, Customer>
): ResolvedSalesParty {
  const customer = inv.customerId ? customerMap.get(inv.customerId) : undefined;
  const walkInNote = extractWalkInFromNotes(inv.notes);
  const name =
    inv.partyNameSnapshot?.trim() ||
    customer?.name ||
    walkInNote ||
    "Walk-in Customer";
  const phone = inv.partyPhoneSnapshot?.trim() || customer?.phone || "";
  const gstin = (inv.partyGstinSnapshot?.trim() || customer?.gstin || "").toUpperCase();
  const registrationType =
    inv.partyRegistrationTypeSnapshot ||
    customer?.gstRegistrationType ||
    (gstin ? "regular" : "unregistered");
  const placeOfSupply =
    inv.placeOfSupplySnapshot ||
    inv.placeOfSupplyState ||
    inv.partyStateSnapshot ||
    customer?.placeOfSupplyState ||
    customer?.state ||
    "";

  let classification = inv.recipientClassificationSnapshot || "";
  if (!classification) {
    if (gstin && registrationType === "composition") classification = "b2b_composition";
    else if (gstin && registrationType === "regular") classification = "b2b_regular";
    else if (inv.customerId) classification = "b2c_unregistered";
    else if (walkInNote || inv.partyNameSnapshot) classification = "b2c_walkin_named";
    else classification = "b2c_walkin_anonymous";
  }

  const isB2b =
    classification === "b2b_regular" ||
    classification === "b2b_composition" ||
    Boolean(gstin && (registrationType === "regular" || registrationType === "composition"));

  // Distinct key: never merge two different named walk-ins or customer masters
  const partyKey = inv.customerId
    ? `cust:${inv.customerId}`
    : name !== "Walk-in Customer"
      ? `walkin:${name.toLowerCase()}:${phone}:${gstin}`
      : "walkin:anonymous";

  return {
    name,
    phone,
    gstin,
    registrationType,
    placeOfSupply,
    classification,
    isB2b,
    b2bLabel: isB2b ? "B2B" : "B2C",
    partyKey,
  };
}

export function inDateRange(dateStr: string | null | undefined, from: string, to: string): boolean {
  if (!dateStr) return false;
  const day = dateStr.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function inDocRange(
  docNo: string | null | undefined,
  fromNo?: string | null,
  toNo?: string | null
): boolean {
  if (!docNo) return true;
  const val = docNo.trim().toLowerCase();
  if (fromNo?.trim() && val < fromNo.trim().toLowerCase()) return false;
  if (toNo?.trim() && val > toNo.trim().toLowerCase()) return false;
  return true;
}

export function isSalesIncluded(inv: SalesInvoice, query: EnterpriseReportQuery): boolean {
  if (!query.includeDrafts && inv.status === "draft") return false;
  if (!query.includeCancelled && inv.status === "cancelled") return false;
  if (query.status && inv.status !== query.status) return false;
  if (!inDateRange(inv.invoiceDate, query.from, query.to)) return false;
  if (!inDocRange(inv.invoiceNo, query.docNoFrom, query.docNoTo)) return false;
  return true;
}

export function isPurchaseIncluded(inv: PurchaseInvoice, query: EnterpriseReportQuery): boolean {
  if (!query.includeDrafts && inv.status === "draft") return false;
  if (!query.includeCancelled && inv.status === "cancelled") return false;
  if (query.status && inv.status !== query.status) return false;
  if (!inDateRange(inv.invoiceDate, query.from, query.to)) return false;
  if (!inDocRange(inv.billNo, query.docNoFrom, query.docNoTo)) return false;
  return true;
}

export function matchesSalesPartyFilters(
  inv: SalesInvoice,
  party: ResolvedSalesParty,
  query: EnterpriseReportQuery
): boolean {
  if (query.customerId && inv.customerId !== query.customerId) return false;
  if (query.partySearch) {
    const needle = query.partySearch.trim().toLowerCase();
    const hay = `${party.name} ${party.phone} ${party.gstin}`.toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  if (query.gstin) {
    if (!party.gstin.toLowerCase().includes(query.gstin.trim().toLowerCase())) return false;
  }
  if (query.registrationType && party.registrationType !== query.registrationType) return false;
  if (query.b2bB2c) {
    if (query.b2bB2c === "b2b" && !party.isB2b) return false;
    if (query.b2bB2c === "b2c" && party.isB2b) return false;
    if (query.b2bB2c === "walkin_named" && party.classification !== "b2c_walkin_named") return false;
    if (query.b2bB2c === "walkin_anon" && party.classification !== "b2c_walkin_anonymous") return false;
  }
  if (query.cashCredit) {
    const balance = Math.max(0, inv.total - inv.paidAmount);
    if (query.cashCredit === "cash" && balance > 0.01) return false;
    if (query.cashCredit === "credit" && balance <= 0.01) return false;
  }
  if (query.paymentMode && (inv.paymentMode ?? "").toLowerCase() !== query.paymentMode.toLowerCase()) {
    return false;
  }
  if (query.doctorName) {
    const doc = extractDoctorFromNotes(inv.notes) ?? "";
    if (!doc.toLowerCase().includes(query.doctorName.trim().toLowerCase())) return false;
  }
  if (query.cashierId && inv.createdBy !== query.cashierId) return false;
  return true;
}

export function sortRows(
  rows: EnterpriseReportRow[],
  sortBy?: string,
  sortDir: "asc" | "desc" = "desc"
): EnterpriseReportRow[] {
  if (!sortBy) return rows;
  const dir = sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[sortBy];
    const bv = b[sortBy];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
    return String(av).localeCompare(String(bv)) * dir;
  });
}

export function computeColumnTotals(
  rows: EnterpriseReportRow[],
  columns: EnterpriseReportColumn[]
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const col of columns) {
    if (col.type === "currency" || col.type === "qty") {
      if (col.key === "runningBalance" || col.key === "unitPrice" || col.key === "purchaseRate" || col.key === "effectiveLandingRate" || col.key === "unitCost" || col.key === "avgInvoiceValue" || col.key === "mrp" || col.key === "purchasePrice" || col.key === "minRate" || col.key === "maxRate" || col.key === "avgLandingRate" || col.key === "latestRate") {
        continue;
      }
      totals[col.key] = round2(
        rows.reduce((sum, r) => sum + (typeof r[col.key] === "number" ? (r[col.key] as number) : 0), 0)
      );
    }
  }
  return totals;
}

export function paginateResult(
  reportKey: string,
  title: string,
  description: string,
  columns: EnterpriseReportColumn[],
  allRows: EnterpriseReportRow[],
  summary: ReportSummaryItem[],
  query: EnterpriseReportQuery
): EnterpriseReportResult {
  let filtered = allRows;
  if (query.search?.trim()) {
    const needle = query.search.trim().toLowerCase();
    filtered = filtered.filter((row) =>
      columns.some((col) => {
        const val = row[col.key];
        return val != null && String(val).toLowerCase().includes(needle);
      })
    );
  }

  const sortCol = query.groupBy ? query.groupBy : query.sortBy;
  const sorted = sortRows(filtered, sortCol, query.sortDir ?? "desc");

  if (query.groupBy) {
    for (const row of sorted) {
      row._groupKey = String(row[query.groupBy] ?? "Unassigned");
    }
  }

  const totals = computeColumnTotals(sorted, columns);
  const page = Math.max(1, query.page || 1);
  const pageSize = Math.max(1, query.pageSize || 50);
  const start = (page - 1) * pageSize;
  const paged = sorted.slice(start, start + pageSize);

  return {
    reportKey,
    title,
    description,
    columns,
    rows: paged,
    totals,
    summary,
    totalCount: sorted.length,
    page,
    pageSize,
    groupBy: query.groupBy ?? null,
  };
}
