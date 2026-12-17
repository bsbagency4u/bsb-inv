import type {
  Customer,
  Product,
  ProductBatch,
  PurchaseInvoice,
  SalesInvoice,
  SellableLot,
  Supplier,
} from "@/types/domain";

export type ExpiryBucket = "expired" | "critical_30" | "warning_90" | "safe";

export interface ExpiryReportRow {
  productId: string;
  productName: string;
  sku: string | null;
  batchId: string | null;
  batchNo: string;
  expiryDate: string;
  daysLeft: number;
  bucket: ExpiryBucket;
  quantity: number;
  unit: string;
  mrp: number | null;
  costPrice: number;
  stockValue: number;
}

export interface DrugScheduleReportRow {
  invoiceId: string;
  invoiceNo: string;
  invoiceDate: string;
  customerName: string;
  productId: string;
  productName: string;
  manufacturer: string | null;
  schedule: string;
  batchNo: string | null;
  expiryDate: string | null;
  quantity: number;
  unit: string;
  amount: number;
}

export interface PurchaseDealReportRow {
  invoiceId: string;
  billNo: string;
  invoiceDate: string;
  supplierName: string;
  productId: string;
  productName: string;
  billedQty: number;
  freeQty: number;
  dealLabel: string | null;
  unit: string;
  unitPrice: number;
  freeSavings: number;
  taxableAmount: number;
  taxAmount: number;
  total: number;
}

const MS_PER_DAY = 86_400_000;

function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso.slice(0, 10)}T00:00:00Z`).getTime();
  const to = new Date(`${toIso.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((to - from) / MS_PER_DAY);
}

export function classifyExpiryBucket(daysLeft: number): ExpiryBucket {
  if (daysLeft <= 0) return "expired";
  if (daysLeft <= 30) return "critical_30";
  if (daysLeft <= 90) return "warning_90";
  return "safe";
}

export function buildExpiryReport(
  lots: SellableLot[],
  products: Product[],
  asOfDate: string = new Date().toISOString().slice(0, 10),
  horizonDays?: number | null
): ExpiryReportRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const rows: ExpiryReportRow[] = [];

  for (const lot of lots) {
    if (lot.quantity <= 0 || !lot.expiryDate) continue;
    const product = productById.get(lot.productId);
    const daysLeft = daysBetweenIso(asOfDate, lot.expiryDate);
    if (horizonDays != null && daysLeft > horizonDays) continue;

    const costPrice = lot.purchasePrice ?? product?.purchasePrice ?? 0;
    rows.push({
      productId: lot.productId,
      productName: product?.name ?? lot.productId,
      sku: product?.sku ?? null,
      batchId: lot.batchId,
      batchNo: lot.batchNo ?? "—",
      expiryDate: lot.expiryDate.slice(0, 10),
      daysLeft,
      bucket: classifyExpiryBucket(daysLeft),
      quantity: lot.quantity,
      unit: product?.unit ?? "pcs",
      mrp: lot.mrp ?? product?.mrp ?? null,
      costPrice,
      stockValue: Math.round(lot.quantity * costPrice * 100) / 100,
    });
  }

  return rows.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function buildDrugScheduleReport(
  invoices: SalesInvoice[],
  products: Product[],
  batches: ProductBatch[],
  customers: Customer[],
  options: { from?: string; to?: string; schedule?: string } = {}
): DrugScheduleReportRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const batchById = new Map(batches.map((b) => [b.id, b]));
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const rows: DrugScheduleReportRow[] = [];
  const filterSchedule = options.schedule?.trim().toUpperCase();

  for (const invoice of invoices) {
    if (invoice.status === "draft" || invoice.status === "cancelled") continue;
    const date = invoice.invoiceDate.slice(0, 10);
    if (options.from && date < options.from) continue;
    if (options.to && date > options.to) continue;

    const customerName =
      (invoice.customerId ? customerById.get(invoice.customerId)?.name : null) ??
      "Walk-in Customer";

    for (const item of invoice.items) {
      const product = productById.get(item.productId);
      const rawSchedule = product?.attributes?.schedule;
      const schedule =
        typeof rawSchedule === "string" && rawSchedule.trim()
          ? rawSchedule.trim().toUpperCase()
          : "";
      if (!schedule) continue;
      if (filterSchedule && filterSchedule !== "ALL" && schedule !== filterSchedule) {
        continue;
      }

      const batch = item.batchId ? batchById.get(item.batchId) : undefined;
      const manufacturer =
        typeof product?.attributes?.manufacturer === "string"
          ? product.attributes.manufacturer
          : null;

      rows.push({
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        invoiceDate: date,
        customerName,
        productId: item.productId,
        productName: product?.name ?? item.productId,
        manufacturer,
        schedule,
        batchNo: batch?.batchNo ?? null,
        expiryDate: batch?.expiryDate?.slice(0, 10) ?? null,
        quantity: item.quantity,
        unit: item.saleUnit ?? product?.unit ?? "pcs",
        amount: item.amount,
      });
    }
  }

  return rows.sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
}

export function buildPurchaseDealsReport(
  invoices: PurchaseInvoice[],
  products: Product[],
  suppliers: Supplier[],
  options: { from?: string; to?: string; supplierId?: string; dealsOnly?: boolean } = {}
): PurchaseDealReportRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const supplierById = new Map(suppliers.map((s) => [s.id, s]));
  const rows: PurchaseDealReportRow[] = [];

  for (const invoice of invoices) {
    if (invoice.status === "draft" || invoice.status === "cancelled") continue;
    const date = invoice.invoiceDate.slice(0, 10);
    if (options.from && date < options.from) continue;
    if (options.to && date > options.to) continue;
    if (options.supplierId && invoice.supplierId !== options.supplierId) continue;

    const supplierName =
      (invoice.supplierId ? supplierById.get(invoice.supplierId)?.name : null) ??
      "Supplier";

    for (const item of invoice.items) {
      const freeQty = item.freeQuantity ?? 0;
      if (options.dealsOnly && freeQty <= 0 && !item.dealLabel) continue;
      const product = productById.get(item.productId);
      const freeSavings = Math.round(freeQty * item.unitPrice * 100) / 100;

      rows.push({
        invoiceId: invoice.id,
        billNo: invoice.billNo,
        invoiceDate: date,
        supplierName,
        productId: item.productId,
        productName: product?.name ?? item.productId,
        billedQty: item.quantity,
        freeQty,
        dealLabel: item.dealLabel ?? (freeQty > 0 ? `${item.quantity}+${freeQty}` : null),
        unit: item.saleUnit ?? product?.unit ?? "pcs",
        unitPrice: item.unitPrice,
        freeSavings,
        taxableAmount: item.taxableAmount,
        taxAmount: item.taxAmount,
        total: item.amount,
      });
    }
  }

  return rows.sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
}
