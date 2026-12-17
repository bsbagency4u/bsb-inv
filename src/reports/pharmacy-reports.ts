import type {
  Customer,
  Payment,
  Product,
  ProductBatch,
  PurchaseInvoice,
  SalesInvoice,
  SellableLot,
  Supplier,
  TeamMember,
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
  dealQty: number;
  manualFreeQty: number;
  freeQty: number;
  totalReceivedQty: number;
  effectiveLandingRate: number;
  dealLabel: string | null;
  unit: string;
  unitPrice: number;
  freeSavings: number;
  taxableAmount: number;
  taxAmount: number;
  total: number;
}

export interface DoctorMedicineRow {
  doctorName: string;
  productId: string;
  productName: string;
  manufacturer: string | null;
  billCount: number;
  totalQty: number;
  unit: string;
  totalAmount: number;
}

export interface TopMedicineRow {
  rank: number;
  productId: string;
  productName: string;
  sku: string | null;
  manufacturer: string | null;
  invoiceCount: number;
  qtySold: number;
  unit: string;
  grossSales: number;
  estimatedCost: number;
  estimatedProfit: number;
  marginPercent: number;
}

export interface UserCollectionSummaryRow {
  userId: string;
  userName: string;
  receiptCount: number;
  payoutCount: number;
  cancelledCount: number;
  cashIn: number;
  upiIn: number;
  cardIn: number;
  bankIn: number;
  otherIn: number;
  totalIn: number;
  totalOut: number;
  netCollection: number;
}

export interface DailyCollectionEntry {
  id: string;
  documentNo: string | null;
  paymentDate: string;
  userId: string;
  userName: string;
  direction: "in" | "out";
  mode: string;
  amount: number;
  status: "posted" | "cancelled";
  reference: string | null;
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
      const isDeal = item.purchaseScheme === "deal" || Boolean(item.dealLabel);
      const dealQty = isDeal ? freeQty : 0;
      const manualFreeQty = !isDeal ? freeQty : 0;
      const totalReceivedQty =
        item.totalReceivedQuantity ?? item.quantity + freeQty;
      const totalBaseQty = (item.baseQuantity ?? item.quantity) + (item.freeBaseQuantity ?? freeQty);
      const fallbackRate =
        totalBaseQty > 0 ? Math.round((item.taxableAmount / totalBaseQty) * 10000) / 10000 : item.unitPrice;
      const effectiveLandingRate = item.effectiveLandingRate ?? fallbackRate;
      const freeSavings = Math.round(freeQty * item.unitPrice * 100) / 100;

      rows.push({
        invoiceId: invoice.id,
        billNo: invoice.billNo,
        invoiceDate: date,
        supplierName,
        productId: item.productId,
        productName: product?.name ?? item.productId,
        billedQty: item.quantity,
        dealQty,
        manualFreeQty,
        freeQty,
        totalReceivedQty,
        effectiveLandingRate,
        dealLabel: item.dealLabel ?? null,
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

export function extractDoctorName(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const match = notes.match(/^Doctor:\s*(.+)$/m);
  return match?.[1]?.trim() || null;
}

export function buildDoctorMedicineReport(
  invoices: SalesInvoice[],
  products: Product[],
  options: { from?: string; to?: string; doctor?: string; includeDirect?: boolean } = {}
): DoctorMedicineRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const map = new Map<string, DoctorMedicineRow & { bills: Set<string> }>();
  const doctorFilter = options.doctor?.trim().toLowerCase();

  for (const invoice of invoices) {
    if (invoice.status === "draft" || invoice.status === "cancelled") continue;
    const date = invoice.invoiceDate.slice(0, 10);
    if (options.from && date < options.from) continue;
    if (options.to && date > options.to) continue;

    const extracted = extractDoctorName(invoice.notes);
    if (!extracted && !options.includeDirect) continue;
    const doctorName = extracted ?? "Direct / Walk-in (No Doctor)";
    if (doctorFilter && !doctorName.toLowerCase().includes(doctorFilter)) continue;

    for (const item of invoice.items) {
      const product = productById.get(item.productId);
      const key = `${doctorName.toLowerCase()}::${item.productId}`;
      const existing = map.get(key) ?? {
        doctorName,
        productId: item.productId,
        productName: product?.name ?? item.productId,
        manufacturer:
          typeof product?.attributes?.manufacturer === "string"
            ? product.attributes.manufacturer
            : null,
        billCount: 0,
        totalQty: 0,
        unit: product?.unit ?? item.saleUnit ?? "pcs",
        totalAmount: 0,
        bills: new Set<string>(),
      };
      existing.bills.add(invoice.id);
      existing.billCount = existing.bills.size;
      existing.totalQty += item.baseQuantity ?? item.quantity;
      existing.totalAmount = Math.round((existing.totalAmount + item.amount) * 100) / 100;
      map.set(key, existing);
    }
  }

  return Array.from(map.values())
    .map(({ bills: _b, ...row }) => row)
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function buildTopMedicinesReport(
  invoices: SalesInvoice[],
  products: Product[],
  options: { from?: string; to?: string; limit?: number; sortBy?: "sales" | "qty" } = {}
): TopMedicineRow[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const map = new Map<
    string,
    Omit<TopMedicineRow, "rank" | "estimatedProfit" | "marginPercent"> & { bills: Set<string> }
  >();

  for (const invoice of invoices) {
    if (invoice.status === "draft" || invoice.status === "cancelled") continue;
    const date = invoice.invoiceDate.slice(0, 10);
    if (options.from && date < options.from) continue;
    if (options.to && date > options.to) continue;

    for (const item of invoice.items) {
      const product = productById.get(item.productId);
      const qty = item.baseQuantity ?? item.quantity;
      const costPerUnit = product?.purchasePrice ?? 0;
      const existing = map.get(item.productId) ?? {
        productId: item.productId,
        productName: product?.name ?? item.productId,
        sku: product?.sku ?? null,
        manufacturer:
          typeof product?.attributes?.manufacturer === "string"
            ? product.attributes.manufacturer
            : null,
        invoiceCount: 0,
        qtySold: 0,
        unit: product?.unit ?? item.saleUnit ?? "pcs",
        grossSales: 0,
        estimatedCost: 0,
        bills: new Set<string>(),
      };
      existing.bills.add(invoice.id);
      existing.invoiceCount = existing.bills.size;
      existing.qtySold += qty;
      existing.grossSales = Math.round((existing.grossSales + item.amount) * 100) / 100;
      existing.estimatedCost = Math.round((existing.estimatedCost + qty * costPerUnit) * 100) / 100;
      map.set(item.productId, existing);
    }
  }

  const sortBy = options.sortBy ?? "sales";
  const sorted = Array.from(map.values())
    .map(({ bills: _b, ...row }) => {
      const estimatedProfit = Math.round((row.grossSales - row.estimatedCost) * 100) / 100;
      const marginPercent =
        row.grossSales > 0 ? Math.round((estimatedProfit / row.grossSales) * 10000) / 100 : 0;
      return { ...row, estimatedProfit, marginPercent };
    })
    .sort((a, b) => (sortBy === "qty" ? b.qtySold - a.qtySold : b.grossSales - a.grossSales));

  const limit = options.limit ?? 10;
  const sliced = limit > 0 ? sorted.slice(0, limit) : sorted;
  return sliced.map((row, index) => ({ ...row, rank: index + 1 }));
}

export function buildUserDailyCollectionReport(
  payments: Payment[],
  members: TeamMember[],
  options: { from: string; to: string; userId?: string }
): { summaries: UserCollectionSummaryRow[]; entries: DailyCollectionEntry[] } {
  const memberById = new Map(members.map((m) => [m.userId, m]));
  const byUser = new Map<string, UserCollectionSummaryRow>();
  const entries: DailyCollectionEntry[] = [];

  for (const payment of payments) {
    const date = payment.paymentDate.slice(0, 10);
    if (options.from && date < options.from) continue;
    if (options.to && date > options.to) continue;

    const uid = payment.createdBy ?? "unassigned";
    if (options.userId && uid !== options.userId) continue;

    const member = payment.createdBy ? memberById.get(payment.createdBy) : undefined;
    const userName = member
      ? member.fullName || member.email
      : uid === "unassigned"
        ? "Counter / Default User"
        : uid;

    const status = payment.status === "cancelled" ? "cancelled" : "posted";
    const summary = byUser.get(uid) ?? {
      userId: uid,
      userName,
      receiptCount: 0,
      payoutCount: 0,
      cancelledCount: 0,
      cashIn: 0,
      upiIn: 0,
      cardIn: 0,
      bankIn: 0,
      otherIn: 0,
      totalIn: 0,
      totalOut: 0,
      netCollection: 0,
    };

    if (status === "cancelled") {
      summary.cancelledCount += 1;
    } else if (payment.direction === "in") {
      summary.receiptCount += 1;
      summary.totalIn = round2(summary.totalIn + payment.amount);
      const mode = payment.mode.toLowerCase();
      if (mode === "cash") summary.cashIn = round2(summary.cashIn + payment.amount);
      else if (mode === "upi") summary.upiIn = round2(summary.upiIn + payment.amount);
      else if (mode === "card") summary.cardIn = round2(summary.cardIn + payment.amount);
      else if (mode === "bank_transfer" || mode === "bank")
        summary.bankIn = round2(summary.bankIn + payment.amount);
      else summary.otherIn = round2(summary.otherIn + payment.amount);
    } else {
      summary.payoutCount += 1;
      summary.totalOut = round2(summary.totalOut + payment.amount);
    }
    summary.netCollection = round2(summary.totalIn - summary.totalOut);
    byUser.set(uid, summary);

    entries.push({
      id: payment.id,
      documentNo: payment.documentNo ?? null,
      paymentDate: date,
      userId: uid,
      userName,
      direction: payment.direction,
      mode: payment.mode,
      amount: payment.amount,
      status,
      reference: payment.reference ?? null,
    });
  }

  return {
    summaries: Array.from(byUser.values()).sort((a, b) => b.netCollection - a.netCollection),
    entries: entries.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
