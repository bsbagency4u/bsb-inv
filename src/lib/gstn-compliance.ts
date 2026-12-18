import type {
  BusinessProfile,
  Customer,
  GstRegistrationType,
  PurchaseInvoice,
  PurchaseReturn,
  ReportPeriod,
  SalesInvoice,
  SalesReturn,
  Supplier,
} from "@/types/domain";
import { countsAsPurchase, countsAsSale, isWithin } from "@/lib/dashboard";
import { roundMoney } from "@/lib/party-ledger";
import { lineTax, lineTaxable, splitTax } from "@/lib/gst-recon";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Effective Aug 2024 GSTN threshold for B2C Large (inter-state). */
export const GSTN_B2CL_THRESHOLD = 100_000;

export type ImsStatus = "pending" | "accepted" | "rejected";

export interface GstnValidationIssue {
  severity: "error" | "warning";
  table: string;
  documentNo: string | null;
  message: string;
}

// ── GSTR-1 OFFICIAL TABLES ───────────────────────────────────────────────────
export interface Gstr1B2bRow {
  table: "4A" | "4B" | "4C";
  gstin: string;
  partyName: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceValue: number;
  placeOfSupply: string;
  reverseCharge: boolean;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface Gstr1B2clRow {
  table: "5";
  invoiceNo: string;
  invoiceDate: string;
  invoiceValue: number;
  placeOfSupply: string;
  taxableValue: number;
  igst: number;
}

export interface Gstr1ExpRow {
  table: "6A" | "6B" | "6C";
  exportType: "WPAY" | "WOPAY" | "SEZWP" | "SEZWOP" | "DEEMED";
  invoiceNo: string;
  invoiceDate: string;
  invoiceValue: number;
  taxableValue: number;
  igst: number;
}

export interface Gstr1B2csRow {
  table: "7";
  supplyType: "INTRA" | "INTER";
  placeOfSupply: string;
  rate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface Gstr1NilRow {
  table: "8";
  category: string;
  nilRated: number;
  exempted: number;
  nonGst: number;
}

export interface Gstr1CdnRow {
  table: "9B";
  noteKind: "CDNR" | "CDNUR";
  gstin: string | null;
  partyName: string;
  noteNo: string;
  noteDate: string;
  originalInvoiceNo: string | null;
  placeOfSupply: string;
  noteValue: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface Gstr1HsnSplitRow {
  table: "12";
  segment: "B2B" | "B2C";
  hsn: string;
  description: string;
  uqc: string;
  totalQty: number;
  rate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalValue: number;
}

export interface Gstr1DocRow {
  table: "13";
  nature: string;
  fromNo: string;
  toNo: string;
  totalNumber: number;
  cancelled: number;
  netIssued: number;
}

export interface Gstr1FullReport {
  filingStatus: "DRAFT_NOT_FILED";
  applicable: boolean;
  reason?: string;
  period: ReportPeriod;
  b2b: Gstr1B2bRow[];        // 4A, 4B, 4C
  b2cl: Gstr1B2clRow[];      // 5
  exp: Gstr1ExpRow[];        // 6A, 6B, 6C
  b2cs: Gstr1B2csRow[];      // 7
  nilExempt: Gstr1NilRow[];  // 8
  cdn: Gstr1CdnRow[];        // 9B (CDNR + CDNUR)
  amendmentsCount: number;   // 9A/9C placeholder count from actual notes/revisions
  advancesCount: number;     // 11A/11B
  ecoCount: number;          // 14/15
  hsnB2b: Gstr1HsnSplitRow[]; // 12 (B2B split)
  hsnB2c: Gstr1HsnSplitRow[]; // 12 (B2C split)
  docs: Gstr1DocRow[];       // 13
  validations: GstnValidationIssue[];
  totals: {
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalTax: number;
    invoiceValue: number;
  };
}

// ── GSTR-3B OFFICIAL SECTIONS ────────────────────────────────────────────────
export interface Gstr3bSectionRow {
  section: string;
  description: string;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
}

export interface Gstr3bFullReport {
  filingStatus: "DRAFT_NOT_FILED";
  applicable: boolean;
  reason?: string;
  section31: Gstr3bSectionRow[];   // 3.1(a)-(e)
  section311: Gstr3bSectionRow[];  // 3.1.1 Sec 9(5)
  section32: Array<{ placeOfSupply: string; recipientType: string; taxableValue: number; igst: number }>;
  section4: Gstr3bSectionRow[];    // 4(A)-(D) ITC
  section5: Array<{ nature: string; interState: number; intraState: number }>;
  section51: { interest: number; lateFee: number };
  section61: {
    calculatedOutputTax: { igst: number; cgst: number; sgst: number; total: number };
    eligibleItc: { igst: number; cgst: number; sgst: number; total: number };
    rcmPayableCash: number;
    netTaxPayableEstimate: number;
    actualTaxPaidRecorded: number;
    note: string;
  };
  validations: GstnValidationIssue[];
}

// ── GSTR-2A / 2B & IMS RECONCILIATION ────────────────────────────────────────
export interface Portal2bInvoice {
  gstin: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceValue: number;
  taxableValue: number;
  gstRate?: number;
  igst: number;
  cgst: number;
  sgst: number;
  reverseCharge: boolean;
  placeOfSupply?: string;
  itcAvailable?: boolean;
}

export type Recon2bCategory =
  | "matched"
  | "missing_in_books"
  | "missing_in_portal"
  | "gstin_mismatch"
  | "date_mismatch"
  | "taxable_mismatch"
  | "tax_mismatch"
  | "ineligible_itc";

export interface Recon2bItem {
  id: string;
  category: Recon2bCategory;
  books: {
    billId: string;
    billNo: string;
    invoiceDate: string;
    supplierName: string;
    gstin: string;
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    invoiceValue: number;
    itcEligible: boolean;
  } | null;
  portal: Portal2bInvoice | null;
  differences: string[];
  imsStatus: ImsStatus;
}

export interface Recon2bSummary {
  totalBooks: number;
  totalPortal: number;
  matched: number;
  missingInBooks: number;
  missingInPortal: number;
  mismatched: number;
  ineligible: number;
  booksItcTotal: number;
  portalItcTotal: number;
  items: Recon2bItem[];
}

// ── COMPOSITION (CMP-08 / GSTR-4) & ANNUAL (GSTR-9 / 9C) ─────────────────────
export interface CompositionComplianceReport {
  filingStatus: "DRAFT_NOT_FILED";
  applicable: boolean;
  registrationType: GstRegistrationType;
  levyRatePct: number;
  billOfSupplyCount: number;
  outwardTurnover: number;
  compositionTaxPayable: number;
  cgstPayable: number;
  sgstPayable: number;
  inwardPurchaseTurnover: number;
  inwardRcmTaxable: number;
  inwardRcmTax: number;
  purchaseTaxWithoutItc: number;
  totalCashLiabilityEstimate: number;
  validations: GstnValidationIssue[];
}

export interface Gstr9AnnualReport {
  filingStatus: "DRAFT_NOT_FILED";
  applicable: boolean;
  financialYear: string;
  gstr9OptionalNotice: string;
  gstr9cApplicableNotice: string;
  annualOutwardTurnover: number;
  table4OutwardTaxable: { taxable: number; cgst: number; sgst: number; igst: number };
  table5OutwardExemptNil: number;
  table6ItcAvailedBooks: { cgst: number; sgst: number; igst: number; total: number };
  table7ItcReversed: number;
  table9TaxPayable: number;
  table9TaxPaidBooks: number;
  hsnReconciledTotal: number;
  validations: GstnValidationIssue[];
}

function m(v: number): number {
  return roundMoney(v);
}

function docNorm(no: string): string {
  return no.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// ── BUILD GSTR-1 ─────────────────────────────────────────────────────────────
export function buildGstr1FullReport(
  business: Pick<BusinessProfile, "gstRegistrationType" | "state" | "gstin">,
  period: ReportPeriod,
  salesInvoices: SalesInvoice[],
  salesReturns: SalesReturn[],
  customers: Customer[]
): Gstr1FullReport {
  const regType = business.gstRegistrationType;
  const validations: GstnValidationIssue[] = [];

  if (regType === "composition" || regType === "unregistered") {
    return {
      filingStatus: "DRAFT_NOT_FILED",
      applicable: false,
      reason: `Business is registered as "${regType}". Regular GSTR-1 does not apply.`,
      period,
      b2b: [],
      b2cl: [],
      exp: [],
      b2cs: [],
      nilExempt: [],
      cdn: [],
      amendmentsCount: 0,
      advancesCount: 0,
      ecoCount: 0,
      hsnB2b: [],
      hsnB2c: [],
      docs: [],
      validations,
      totals: { taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0, invoiceValue: 0 },
    };
  }

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const posted = salesInvoices.filter(
    (inv) => inv.status !== "draft" && isWithin(inv.invoiceDate, period.from, period.to)
  );
  const active = posted.filter((inv) => countsAsSale(inv));

  const b2b: Gstr1B2bRow[] = [];
  const b2cl: Gstr1B2clRow[] = [];
  const exp: Gstr1ExpRow[] = [];
  const b2csMap = new Map<string, Gstr1B2csRow>();
  const hsnB2bMap = new Map<string, Gstr1HsnSplitRow>();
  const hsnB2cMap = new Map<string, Gstr1HsnSplitRow>();
  let nilAmt = 0;
  let exemptAmt = 0;
  let nonGstAmt = 0;

  for (const inv of active) {
    const cust = inv.customerId ? custMap.get(inv.customerId) : undefined;
    const gstin = (inv.partyGstinSnapshot || cust?.gstin || "").trim().toUpperCase();
    const partyName = inv.partyNameSnapshot || cust?.name || "Walk-in Customer";
    const pos = inv.placeOfSupplySnapshot || inv.placeOfSupplyState || cust?.placeOfSupplyState || cust?.state || business.state || "Local";
    const intra = inv.intraState ?? true;
    const taxable = m(Math.max(0, inv.subtotal - inv.discount));
    const split = splitTax(inv.taxTotal, intra);

    if (gstin && !GSTIN_REGEX.test(gstin)) {
      validations.push({
        severity: "error",
        table: "4A",
        documentNo: inv.invoiceNo,
        message: `Invalid customer GSTIN "${gstin}" on invoice ${inv.invoiceNo}.`,
      });
    }

    const isExport = inv.gstDocumentType === "export_invoice" || cust?.gstRegistrationType === "overseas";
    const isSez = cust?.gstRegistrationType === "sez";
    const isB2b = Boolean(gstin && (cust?.gstRegistrationType === "registered" || cust?.gstRegistrationType === "composition" || inv.recipientClassificationSnapshot?.startsWith("b2b")));

    if (isExport) {
      exp.push({
        table: "6A",
        exportType: inv.taxTotal > 0 ? "WPAY" : "WOPAY",
        invoiceNo: inv.invoiceNo,
        invoiceDate: inv.invoiceDate,
        invoiceValue: m(inv.total),
        taxableValue: taxable,
        igst: split.igst,
      });
    } else if (isSez) {
      exp.push({
        table: "6B",
        exportType: inv.taxTotal > 0 ? "SEZWP" : "SEZWOP",
        invoiceNo: inv.invoiceNo,
        invoiceDate: inv.invoiceDate,
        invoiceValue: m(inv.total),
        taxableValue: taxable,
        igst: split.igst,
      });
      if (isB2b) {
        b2b.push({
          table: "4C",
          gstin,
          partyName,
          invoiceNo: inv.invoiceNo,
          invoiceDate: inv.invoiceDate,
          invoiceValue: m(inv.total),
          placeOfSupply: pos,
          reverseCharge: inv.reverseCharge ?? false,
          taxableValue: taxable,
          ...split,
        });
      }
    } else if (isB2b) {
      b2b.push({
        table: inv.reverseCharge ? "4B" : "4A",
        gstin,
        partyName,
        invoiceNo: inv.invoiceNo,
        invoiceDate: inv.invoiceDate,
        invoiceValue: m(inv.total),
        placeOfSupply: pos,
        reverseCharge: inv.reverseCharge ?? false,
        taxableValue: taxable,
        ...split,
      });
    } else if (!intra && inv.total > GSTN_B2CL_THRESHOLD) {
      b2cl.push({
        table: "5",
        invoiceNo: inv.invoiceNo,
        invoiceDate: inv.invoiceDate,
        invoiceValue: m(inv.total),
        placeOfSupply: pos,
        taxableValue: taxable,
        igst: split.igst,
      });
    } else {
      // Table 7 B2CS aggregated by POS + rate
      for (const item of inv.items) {
        const sType = item.gstSupplyType ?? "taxable";
        if (sType === "nil_rated") {
          nilAmt = m(nilAmt + lineTaxable(item));
          continue;
        }
        if (sType === "exempt") {
          exemptAmt = m(exemptAmt + lineTaxable(item));
          continue;
        }
        if (sType === "out_of_scope") {
          nonGstAmt = m(nonGstAmt + lineTaxable(item));
          continue;
        }
        const key = `${intra ? "INTRA" : "INTER"}::${pos}::${item.gstRate}`;
        const cur = b2csMap.get(key) ?? {
          table: "7" as const,
          supplyType: intra ? ("INTRA" as const) : ("INTER" as const),
          placeOfSupply: pos,
          rate: item.gstRate,
          taxableValue: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
        };
        const lTax = splitTax(lineTax(item), intra);
        cur.taxableValue = m(cur.taxableValue + lineTaxable(item));
        cur.cgst = m(cur.cgst + lTax.cgst);
        cur.sgst = m(cur.sgst + lTax.sgst);
        cur.igst = m(cur.igst + lTax.igst);
        b2csMap.set(key, cur);
      }
    }

    // Table 12 HSN split (B2B vs B2C)
    const targetHsnMap = isB2b || isSez ? hsnB2bMap : hsnB2cMap;
    const seg: "B2B" | "B2C" = isB2b || isSez ? "B2B" : "B2C";
    for (const item of inv.items) {
      const hsn = (item.hsn ?? "").trim() || "UNSPECIFIED";
      if (hsn === "UNSPECIFIED") {
        validations.push({
          severity: "warning",
          table: "12",
          documentNo: inv.invoiceNo,
          message: `Missing HSN on line item in invoice ${inv.invoiceNo}.`,
        });
      }
      const key = `${seg}::${hsn}::${item.gstRate}`;
      const cur = targetHsnMap.get(key) ?? {
        table: "12" as const,
        segment: seg,
        hsn,
        description: "Goods",
        uqc: item.saleUnit ?? "OTH",
        totalQty: 0,
        rate: item.gstRate,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalValue: 0,
      };
      const lTaxable = lineTaxable(item);
      const lTaxVal = lineTax(item);
      const lSplit = splitTax(lTaxVal, intra);
      cur.totalQty = m(cur.totalQty + item.quantity);
      cur.taxableValue = m(cur.taxableValue + lTaxable);
      cur.cgst = m(cur.cgst + lSplit.cgst);
      cur.sgst = m(cur.sgst + lSplit.sgst);
      cur.igst = m(cur.igst + lSplit.igst);
      cur.totalValue = m(cur.totalValue + lTaxable + lTaxVal);
      targetHsnMap.set(key, cur);
    }
  }

  // Table 9B CDNR / CDNUR from Sales Returns
  const invMap = new Map(salesInvoices.map((i) => [i.id, i]));
  const cdn: Gstr1CdnRow[] = [];
  for (const ret of salesReturns) {
    if (!isWithin(ret.returnDate, period.from, period.to)) continue;
    const orig = ret.salesInvoiceId ? invMap.get(ret.salesInvoiceId) : undefined;
    const cust = ret.customerId ? custMap.get(ret.customerId) : undefined;
    const gstin = (orig?.partyGstinSnapshot || cust?.gstin || "").trim().toUpperCase() || null;
    const partyName = orig?.partyNameSnapshot || cust?.name || "Walk-in Customer";
    const pos = orig?.placeOfSupplySnapshot || orig?.placeOfSupplyState || cust?.state || business.state || "Local";
    const intra = orig?.intraState ?? true;
    // Pro-rate tax if original invoice had tax
    const origTaxRatio = orig && orig.total > 0 ? orig.taxTotal / orig.total : 0;
    const taxEst = m(ret.total * origTaxRatio);
    const taxableEst = m(ret.total - taxEst);
    const split = splitTax(taxEst, intra);
    const isCdnr = Boolean(gstin);
    if (isCdnr || (!intra && ret.total > GSTN_B2CL_THRESHOLD)) {
      cdn.push({
        table: "9B",
        noteKind: isCdnr ? "CDNR" : "CDNUR",
        gstin,
        partyName,
        noteNo: ret.returnNo,
        noteDate: ret.returnDate,
        originalInvoiceNo: orig?.invoiceNo ?? null,
        placeOfSupply: pos,
        noteValue: m(ret.total),
        taxableValue: taxableEst,
        ...split,
      });
    }
  }

  // Table 8 Nil / Exempt / Non-GST
  const nilExempt: Gstr1NilRow[] = [
    { table: "8", category: "Outward Nil / Exempt / Non-GST Supplies", nilRated: nilAmt, exempted: exemptAmt, nonGst: nonGstAmt },
  ];

  // Table 13 Document Series
  const docs: Gstr1DocRow[] = [];
  if (posted.length > 0) {
    const sorted = [...posted].sort((a, b) => a.invoiceNo.localeCompare(b.invoiceNo));
    const cancelled = posted.filter((i) => i.status === "cancelled").length;
    docs.push({
      table: "13",
      nature: "Invoices for outward supply",
      fromNo: sorted[0].invoiceNo,
      toNo: sorted[sorted.length - 1].invoiceNo,
      totalNumber: posted.length,
      cancelled,
      netIssued: posted.length - cancelled,
    });
  }
  const periodReturns = salesReturns.filter((r) => isWithin(r.returnDate, period.from, period.to));
  if (periodReturns.length > 0) {
    const sortedR = [...periodReturns].sort((a, b) => a.returnNo.localeCompare(b.returnNo));
    docs.push({
      table: "13",
      nature: "Credit Notes",
      fromNo: sortedR[0].returnNo,
      toNo: sortedR[sortedR.length - 1].returnNo,
      totalNumber: periodReturns.length,
      cancelled: 0,
      netIssued: periodReturns.length,
    });
  }

  const b2cs = [...b2csMap.values()];
  const totalTaxable = m(
    b2b.reduce((s, r) => s + r.taxableValue, 0) +
      b2cl.reduce((s, r) => s + r.taxableValue, 0) +
      exp.reduce((s, r) => s + r.taxableValue, 0) +
      b2cs.reduce((s, r) => s + r.taxableValue, 0)
  );
  const totalCgst = m(b2b.reduce((s, r) => s + r.cgst, 0) + b2cs.reduce((s, r) => s + r.cgst, 0));
  const totalSgst = m(b2b.reduce((s, r) => s + r.sgst, 0) + b2cs.reduce((s, r) => s + r.sgst, 0));
  const totalIgst = m(
    b2b.reduce((s, r) => s + r.igst, 0) +
      b2cl.reduce((s, r) => s + r.igst, 0) +
      exp.reduce((s, r) => s + r.igst, 0) +
      b2cs.reduce((s, r) => s + r.igst, 0)
  );

  return {
    filingStatus: "DRAFT_NOT_FILED",
    applicable: true,
    period,
    b2b,
    b2cl,
    exp,
    b2cs,
    nilExempt,
    cdn,
    amendmentsCount: 0,
    advancesCount: 0,
    ecoCount: 0,
    hsnB2b: [...hsnB2bMap.values()],
    hsnB2c: [...hsnB2cMap.values()],
    docs,
    validations,
    totals: {
      taxableValue: totalTaxable,
      cgst: totalCgst,
      sgst: totalSgst,
      igst: totalIgst,
      totalTax: m(totalCgst + totalSgst + totalIgst),
      invoiceValue: m(active.reduce((s, i) => s + i.total, 0)),
    },
  };
}

export function buildGstr1JsonPayload(
  gstin: string | null | undefined,
  fpMmYyyy: string,
  report: Gstr1FullReport
): string {
  const payload = {
    gstin: gstin ?? "",
    fp: fpMmYyyy,
    gt: report.totals.invoiceValue,
    cur_gt: report.totals.invoiceValue,
    b2b: report.b2b.map((r) => ({
      ctin: r.gstin,
      inv: [{ inum: r.invoiceNo, idt: r.invoiceDate, val: r.invoiceValue, pos: r.placeOfSupply, rchrg: r.reverseCharge ? "Y" : "N", txval: r.taxableValue, camt: r.cgst, samt: r.sgst, iamt: r.igst }],
    })),
    b2cl: report.b2cl.map((r) => ({
      pos: r.placeOfSupply,
      inv: [{ inum: r.invoiceNo, idt: r.invoiceDate, val: r.invoiceValue, txval: r.taxableValue, iamt: r.igst }],
    })),
    b2cs: report.b2cs.map((r) => ({
      sply_ty: r.supplyType,
      pos: r.placeOfSupply,
      rt: r.rate,
      txval: r.taxableValue,
      camt: r.cgst,
      samt: r.sgst,
      iamt: r.igst,
    })),
    exp: report.exp,
    cdnr: report.cdn.filter((c) => c.noteKind === "CDNR"),
    cdnur: report.cdn.filter((c) => c.noteKind === "CDNUR"),
    nil: report.nilExempt,
    hsn: {
      hsn_b2b: report.hsnB2b,
      hsn_b2c: report.hsnB2c,
    },
    doc_issue: {
      doc_det: report.docs,
    },
  };
  return JSON.stringify(payload, null, 2);
}

// ── BUILD GSTR-3B ────────────────────────────────────────────────────────────
export function buildGstr3bFullReport(
  business: Pick<BusinessProfile, "gstRegistrationType" | "state">,
  period: ReportPeriod,
  gstr1: Gstr1FullReport,
  purchaseInvoices: PurchaseInvoice[],
  purchaseReturns: PurchaseReturn[],
  taxPaidRecorded = 0,
  interestAndLateFee = { interest: 0, lateFee: 0 }
): Gstr3bFullReport {
  const regType = business.gstRegistrationType;
  const validations: GstnValidationIssue[] = [];

  if (regType === "composition" || regType === "unregistered") {
    return {
      filingStatus: "DRAFT_NOT_FILED",
      applicable: false,
      reason: `Business is "${regType}". GSTR-3B applies only to Regular / SEZ / Casual taxpayers.`,
      section31: [],
      section311: [],
      section32: [],
      section4: [],
      section5: [],
      section51: interestAndLateFee,
      section61: {
        calculatedOutputTax: { igst: 0, cgst: 0, sgst: 0, total: 0 },
        eligibleItc: { igst: 0, cgst: 0, sgst: 0, total: 0 },
        rcmPayableCash: 0,
        netTaxPayableEstimate: 0,
        actualTaxPaidRecorded: taxPaidRecorded,
        note: "Not applicable for composition/unregistered.",
      },
      validations,
    };
  }

  // 3.1 Outward & RCM
  const zeroRatedTaxable = m(gstr1.exp.reduce((s, r) => s + r.taxableValue, 0));
  const zeroRatedIgst = m(gstr1.exp.reduce((s, r) => s + r.igst, 0));
  const nilTotal = m(gstr1.nilExempt.reduce((s, r) => s + r.nilRated + r.exempted, 0));
  const nonGstTotal = m(gstr1.nilExempt.reduce((s, r) => s + r.nonGst, 0));
  const taxableOut = m(gstr1.totals.taxableValue - zeroRatedTaxable);
  const outIgst = m(gstr1.totals.igst - zeroRatedIgst);

  const activePurchases = purchaseInvoices.filter(
    (p) => countsAsPurchase(p) && isWithin(p.invoiceDate, period.from, period.to)
  );

  let rcmTaxable = 0;
  let rcmIgst = 0;
  let rcmCgst = 0;
  let rcmSgst = 0;
  let itcOtherTaxable = 0;
  let itcOtherIgst = 0;
  let itcOtherCgst = 0;
  let itcOtherSgst = 0;
  let itcIneligibleTotal = 0;
  let inwardInterExempt = 0;
  let inwardIntraExempt = 0;

  for (const pur of activePurchases) {
    const intra = pur.intraState ?? true;
    const taxable = m(Math.max(0, pur.subtotal - pur.discount));
    const sp = splitTax(pur.taxTotal, intra);
    if (pur.reverseCharge) {
      rcmTaxable = m(rcmTaxable + taxable);
      rcmIgst = m(rcmIgst + sp.igst);
      rcmCgst = m(rcmCgst + sp.cgst);
      rcmSgst = m(rcmSgst + sp.sgst);
    } else if (pur.itcEligible) {
      itcOtherTaxable = m(itcOtherTaxable + taxable);
      itcOtherIgst = m(itcOtherIgst + sp.igst);
      itcOtherCgst = m(itcOtherCgst + sp.cgst);
      itcOtherSgst = m(itcOtherSgst + sp.sgst);
    } else if (pur.taxTotal > 0) {
      itcIneligibleTotal = m(itcIneligibleTotal + pur.taxTotal);
    }

    for (const item of pur.items) {
      if (item.gstSupplyType === "exempt" || item.gstSupplyType === "nil_rated" || item.gstSupplyType === "out_of_scope") {
        if (intra) inwardIntraExempt = m(inwardIntraExempt + lineTaxable(item));
        else inwardInterExempt = m(inwardInterExempt + lineTaxable(item));
      }
    }
  }

  // Purchase Return ITC reversal
  let prItcReversal = 0;
  for (const pr of purchaseReturns) {
    if (!isWithin(pr.returnDate, period.from, period.to)) continue;
    prItcReversal = m(prItcReversal + pr.total * 0.05); // conservative reversal note if tax not separated on return
  }

  const section31: Gstr3bSectionRow[] = [
    { section: "3.1(a)", description: "Outward taxable supplies (other than zero rated, nil & exempted)", taxableValue: taxableOut, igst: outIgst, cgst: gstr1.totals.cgst, sgst: gstr1.totals.sgst, cess: 0 },
    { section: "3.1(b)", description: "Outward taxable supplies (zero rated)", taxableValue: zeroRatedTaxable, igst: zeroRatedIgst, cgst: 0, sgst: 0, cess: 0 },
    { section: "3.1(c)", description: "Other outward supplies (Nil rated, exempted)", taxableValue: nilTotal, igst: 0, cgst: 0, sgst: 0, cess: 0 },
    { section: "3.1(d)", description: "Inward supplies (liable to reverse charge)", taxableValue: rcmTaxable, igst: rcmIgst, cgst: rcmCgst, sgst: rcmSgst, cess: 0 },
    { section: "3.1(e)", description: "Non-GST outward supplies", taxableValue: nonGstTotal, igst: 0, cgst: 0, sgst: 0, cess: 0 },
  ];

  const section311: Gstr3bSectionRow[] = [
    { section: "3.1.1(i)", description: "Taxable supplies on which e-commerce operator pays tax u/s 9(5)", taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
    { section: "3.1.1(ii)", description: "Taxable supplies made by registered person through ECO u/s 9(5)", taxableValue: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
  ];

  // 3.2 Inter-state to unregistered / composition
  const s32Map = new Map<string, { placeOfSupply: string; recipientType: string; taxableValue: number; igst: number }>();
  for (const r of gstr1.b2cl) {
    const k = `UNREG::${r.placeOfSupply}`;
    const cur = s32Map.get(k) ?? { placeOfSupply: r.placeOfSupply, recipientType: "Unregistered (B2CL)", taxableValue: 0, igst: 0 };
    cur.taxableValue = m(cur.taxableValue + r.taxableValue);
    cur.igst = m(cur.igst + r.igst);
    s32Map.set(k, cur);
  }
  for (const r of gstr1.b2cs.filter((x) => x.supplyType === "INTER")) {
    const k = `UNREG_S::${r.placeOfSupply}`;
    const cur = s32Map.get(k) ?? { placeOfSupply: r.placeOfSupply, recipientType: "Unregistered (B2CS)", taxableValue: 0, igst: 0 };
    cur.taxableValue = m(cur.taxableValue + r.taxableValue);
    cur.igst = m(cur.igst + r.igst);
    s32Map.set(k, cur);
  }

  const netItcIgst = m(itcOtherIgst + rcmIgst);
  const netItcCgst = m(itcOtherCgst + rcmCgst);
  const netItcSgst = m(itcOtherSgst + rcmSgst);

  const section4: Gstr3bSectionRow[] = [
    { section: "4(A)(3)", description: "Inward supplies liable to reverse charge", taxableValue: rcmTaxable, igst: rcmIgst, cgst: rcmCgst, sgst: rcmSgst, cess: 0 },
    { section: "4(A)(5)", description: "All other ITC (eligible purchase bills)", taxableValue: itcOtherTaxable, igst: itcOtherIgst, cgst: itcOtherCgst, sgst: itcOtherSgst, cess: 0 },
    { section: "4(B)(2)", description: "ITC reversed (others / purchase returns)", taxableValue: 0, igst: 0, cgst: m(prItcReversal / 2), sgst: m(prItcReversal / 2), cess: 0 },
    { section: "4(C)", description: "Net ITC Available", taxableValue: m(rcmTaxable + itcOtherTaxable), igst: netItcIgst, cgst: m(Math.max(0, netItcCgst - prItcReversal / 2)), sgst: m(Math.max(0, netItcSgst - prItcReversal / 2)), cess: 0 },
    { section: "4(D)(1)", description: "Ineligible ITC (Section 17(5) / non-creditable)", taxableValue: 0, igst: 0, cgst: m(itcIneligibleTotal / 2), sgst: m(itcIneligibleTotal / 2), cess: 0 },
  ];

  const outTotal = m(gstr1.totals.totalTax);
  const itcTotal = m(netItcIgst + netItcCgst + netItcSgst);
  const rcmCash = m(rcmIgst + rcmCgst + rcmSgst);

  return {
    filingStatus: "DRAFT_NOT_FILED",
    applicable: true,
    section31,
    section311,
    section32: [...s32Map.values()],
    section4,
    section5: [
      { nature: "From a supplier under composition scheme, Exempt and Nil rated supply", interState: inwardInterExempt, intraState: inwardIntraExempt },
    ],
    section51: interestAndLateFee,
    section61: {
      calculatedOutputTax: { igst: gstr1.totals.igst, cgst: gstr1.totals.cgst, sgst: gstr1.totals.sgst, total: outTotal },
      eligibleItc: { igst: netItcIgst, cgst: netItcCgst, sgst: netItcSgst, total: itcTotal },
      rcmPayableCash: rcmCash,
      netTaxPayableEstimate: m(Math.max(0, outTotal - itcTotal) + rcmCash + interestAndLateFee.interest + interestAndLateFee.lateFee),
      actualTaxPaidRecorded: m(taxPaidRecorded),
      note: "Calculated books liability is separated from actual tax paid on GSTN.",
    },
    validations,
  };
}

// ── GSTR-2A / 2B & IMS RECONCILIATION ────────────────────────────────────────
export function parseGstr2bInput(raw: string): Portal2bInvoice[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    // Support standard GSTN GSTR-2B JSON structure: data.docdata.b2b
    const docdataB2b = parsed?.data?.docdata?.b2b ?? parsed?.docdata?.b2b;
    if (Array.isArray(docdataB2b)) {
      const out: Portal2bInvoice[] = [];
      for (const sup of docdataB2b) {
        const ctin = String(sup.ctin ?? "").toUpperCase();
        const trdnm = String(sup.trdnm ?? sup.cname ?? "Supplier");
        const invs = Array.isArray(sup.inv) ? sup.inv : [];
        for (const inv of invs) {
          const items = Array.isArray(inv.items) ? inv.items : [inv];
          const taxable = items.reduce((s: number, it: Record<string, unknown>) => s + Number(it.txval ?? 0), 0);
          const igst = items.reduce((s: number, it: Record<string, unknown>) => s + Number(it.igst ?? 0), 0);
          const cgst = items.reduce((s: number, it: Record<string, unknown>) => s + Number(it.cgst ?? 0), 0);
          const sgst = items.reduce((s: number, it: Record<string, unknown>) => s + Number(it.sgst ?? 0), 0);
          out.push({
            gstin: ctin,
            supplierName: trdnm,
            invoiceNo: String(inv.inum ?? ""),
            invoiceDate: String(inv.dt ?? ""),
            invoiceValue: Number(inv.val ?? taxable + igst + cgst + sgst),
            taxableValue: m(taxable),
            igst: m(igst),
            cgst: m(cgst),
            sgst: m(sgst),
            reverseCharge: inv.rev === "Y",
            placeOfSupply: String(inv.pos ?? ""),
            itcAvailable: inv.itcavl !== "N",
          });
        }
      }
      return out;
    }
    if (Array.isArray(parsed)) {
      return parsed.map((row) => ({
        gstin: String(row.gstin ?? "").toUpperCase(),
        supplierName: String(row.supplierName ?? "Supplier"),
        invoiceNo: String(row.invoiceNo ?? ""),
        invoiceDate: String(row.invoiceDate ?? ""),
        invoiceValue: Number(row.invoiceValue ?? 0),
        taxableValue: Number(row.taxableValue ?? 0),
        igst: Number(row.igst ?? 0),
        cgst: Number(row.cgst ?? 0),
        sgst: Number(row.sgst ?? 0),
        reverseCharge: Boolean(row.reverseCharge),
        itcAvailable: row.itcAvailable !== false,
      }));
    }
  }

  // Fallback CSV parser: gstin,supplierName,invoiceNo,invoiceDate,taxableValue,cgst,sgst,igst,invoiceValue
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  const startIdx = lines[0]?.toLowerCase().includes("gstin") ? 1 : 0;
  return lines.slice(startIdx).map((line) => {
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const taxable = Number(cols[4] ?? 0);
    const cgst = Number(cols[5] ?? 0);
    const sgst = Number(cols[6] ?? 0);
    const igst = Number(cols[7] ?? 0);
    const invVal = Number(cols[8] ?? taxable + cgst + sgst + igst);
    return {
      gstin: (cols[0] ?? "").toUpperCase(),
      supplierName: cols[1] ?? "Supplier",
      invoiceNo: cols[2] ?? "",
      invoiceDate: cols[3] ?? "",
      taxableValue: m(taxable),
      cgst: m(cgst),
      sgst: m(sgst),
      igst: m(igst),
      invoiceValue: m(invVal),
      reverseCharge: false,
      itcAvailable: true,
    };
  });
}

export function reconcileGstr2b(
  period: ReportPeriod,
  purchaseInvoices: PurchaseInvoice[],
  suppliers: Supplier[],
  portalInvoices: Portal2bInvoice[],
  imsOverrides: Record<string, ImsStatus> = {}
): Recon2bSummary {
  const supMap = new Map(suppliers.map((s) => [s.id, s]));
  const books = purchaseInvoices.filter(
    (p) => countsAsPurchase(p) && isWithin(p.invoiceDate, period.from, period.to)
  );
  const usedPortal = new Set<number>();
  const items: Recon2bItem[] = [];
  let matched = 0;
  let missingInPortal = 0;
  let missingInBooks = 0;
  let mismatched = 0;
  let ineligible = 0;

  for (const bill of books) {
    const sup = bill.supplierId ? supMap.get(bill.supplierId) : undefined;
    const gstin = (bill.supplierGstin || sup?.gstin || "").trim().toUpperCase();
    const supName = sup?.name ?? "Unassigned Supplier";
    const taxable = m(Math.max(0, bill.subtotal - bill.discount));
    const sp = splitTax(bill.taxTotal, bill.intraState ?? true);

    const bView = {
      billId: bill.id,
      billNo: bill.billNo,
      invoiceDate: bill.invoiceDate,
      supplierName: supName,
      gstin,
      taxableValue: taxable,
      ...sp,
      invoiceValue: m(bill.total),
      itcEligible: Boolean(bill.itcEligible),
    };

    const pIdx = portalInvoices.findIndex(
      (p, idx) => !usedPortal.has(idx) && docNorm(p.invoiceNo) === docNorm(bill.billNo)
    );

    if (pIdx < 0) {
      missingInPortal += 1;
      items.push({
        id: `b-${bill.id}`,
        category: bill.itcEligible ? "missing_in_portal" : "ineligible_itc",
        books: bView,
        portal: null,
        differences: [bill.itcEligible ? "Missing in supplier GSTR-2B" : "ITC marked ineligible in books"],
        imsStatus: imsOverrides[`b-${bill.id}`] ?? "pending",
      });
      if (!bill.itcEligible) ineligible += 1;
      continue;
    }

    usedPortal.add(pIdx);
    const p = portalInvoices[pIdx];
    const diffs: string[] = [];
    let category: Recon2bCategory = "matched";

    if (!bill.itcEligible || p.itcAvailable === false) {
      category = "ineligible_itc";
      diffs.push("ITC ineligible");
    } else if (gstin !== p.gstin.toUpperCase()) {
      category = "gstin_mismatch";
      diffs.push(`GSTIN: Books ${gstin || "—"} vs 2B ${p.gstin}`);
    } else if (bill.invoiceDate !== p.invoiceDate) {
      category = "date_mismatch";
      diffs.push(`Date: Books ${bill.invoiceDate} vs 2B ${p.invoiceDate}`);
    } else if (Math.abs(taxable - p.taxableValue) > 1) {
      category = "taxable_mismatch";
      diffs.push(`Taxable: Books ${taxable} vs 2B ${p.taxableValue}`);
    } else if (Math.abs(bill.taxTotal - (p.cgst + p.sgst + p.igst)) > 1) {
      category = "tax_mismatch";
      diffs.push(`Tax: Books ${m(bill.taxTotal)} vs 2B ${m(p.cgst + p.sgst + p.igst)}`);
    }

    if (category === "matched") matched += 1;
    else if (category === "ineligible_itc") ineligible += 1;
    else mismatched += 1;

    items.push({
      id: `m-${bill.id}`,
      category,
      books: bView,
      portal: p,
      differences: diffs,
      imsStatus: imsOverrides[`m-${bill.id}`] ?? (category === "matched" ? "accepted" : "pending"),
    });
  }

  portalInvoices.forEach((p, idx) => {
    if (usedPortal.has(idx)) return;
    missingInBooks += 1;
    const id = `p-${idx}-${docNorm(p.invoiceNo)}`;
    items.push({
      id,
      category: "missing_in_books",
      books: null,
      portal: p,
      differences: ["Present in GSTR-2B; missing in purchase register"],
      imsStatus: imsOverrides[id] ?? "pending",
    });
  });

  return {
    totalBooks: books.length,
    totalPortal: portalInvoices.length,
    matched,
    missingInBooks,
    missingInPortal,
    mismatched,
    ineligible,
    booksItcTotal: m(books.filter((b) => b.itcEligible).reduce((s, b) => s + b.taxTotal, 0)),
    portalItcTotal: m(portalInvoices.reduce((s, p) => s + p.cgst + p.sgst + p.igst, 0)),
    items,
  };
}

// ── COMPOSITION (CMP-08 / GSTR-4) ────────────────────────────────────────────
export function buildCompositionReport(
  business: Pick<BusinessProfile, "gstRegistrationType">,
  period: ReportPeriod,
  salesInvoices: SalesInvoice[],
  purchaseInvoices: PurchaseInvoice[],
  levyRatePct = 1
): CompositionComplianceReport {
  const regType = business.gstRegistrationType;
  const validations: GstnValidationIssue[] = [];
  if (regType !== "composition") {
    return {
      filingStatus: "DRAFT_NOT_FILED",
      applicable: false,
      registrationType: regType,
      levyRatePct,
      billOfSupplyCount: 0,
      outwardTurnover: 0,
      compositionTaxPayable: 0,
      cgstPayable: 0,
      sgstPayable: 0,
      inwardPurchaseTurnover: 0,
      inwardRcmTaxable: 0,
      inwardRcmTax: 0,
      purchaseTaxWithoutItc: 0,
      totalCashLiabilityEstimate: 0,
      validations,
    };
  }

  const activeSales = salesInvoices.filter(
    (s) => countsAsSale(s) && isWithin(s.invoiceDate, period.from, period.to)
  );
  for (const s of activeSales) {
    if (s.taxTotal > 0) {
      validations.push({
        severity: "error",
        table: "CMP-08",
        documentNo: s.invoiceNo,
        message: `Composition dealer collected tax (${s.taxTotal}) on ${s.invoiceNo}; must issue Bill of Supply without tax.`,
      });
    }
  }
  const outwardTurnover = m(activeSales.reduce((s, i) => s + i.total, 0));
  const compTax = m((outwardTurnover * levyRatePct) / 100);
  const cgstPayable = m(compTax / 2);
  const sgstPayable = m(compTax - cgstPayable);

  const activePur = purchaseInvoices.filter(
    (p) => countsAsPurchase(p) && isWithin(p.invoiceDate, period.from, period.to)
  );
  const inwardPurchaseTurnover = m(activePur.reduce((s, p) => s + p.total, 0));
  const inwardRcmTaxable = m(activePur.filter((p) => p.reverseCharge).reduce((s, p) => s + p.subtotal - p.discount, 0));
  const inwardRcmTax = m(activePur.filter((p) => p.reverseCharge).reduce((s, p) => s + p.taxTotal, 0));
  const purchaseTaxWithoutItc = m(activePur.filter((p) => !p.reverseCharge).reduce((s, p) => s + p.taxTotal, 0));

  return {
    filingStatus: "DRAFT_NOT_FILED",
    applicable: true,
    registrationType: regType,
    levyRatePct,
    billOfSupplyCount: activeSales.length,
    outwardTurnover,
    compositionTaxPayable: compTax,
    cgstPayable,
    sgstPayable,
    inwardPurchaseTurnover,
    inwardRcmTaxable,
    inwardRcmTax: inwardRcmTax,
    purchaseTaxWithoutItc,
    totalCashLiabilityEstimate: m(compTax + inwardRcmTax),
    validations,
  };
}

// ── ANNUAL RETURNS (GSTR-9 / 9C) ─────────────────────────────────────────────
export function buildGstr9AnnualReport(
  business: Pick<BusinessProfile, "gstRegistrationType" | "state" | "gstin">,
  financialYear: string,
  period: ReportPeriod,
  salesInvoices: SalesInvoice[],
  salesReturns: SalesReturn[],
  purchaseInvoices: PurchaseInvoice[],
  purchaseReturns: PurchaseReturn[],
  customers: Customer[]
): Gstr9AnnualReport {
  const gstr1 = buildGstr1FullReport(business, period, salesInvoices, salesReturns, customers);
  const gstr3b = buildGstr3bFullReport(business, period, gstr1, purchaseInvoices, purchaseReturns);
  const annualOutwardTurnover = m(gstr1.totals.taxableValue + gstr1.nilExempt.reduce((s, n) => s + n.nilRated + n.exempted + n.nonGst, 0));
  const hsnReconciledTotal = m(
    gstr1.hsnB2b.reduce((s, h) => s + h.taxableValue, 0) +
      gstr1.hsnB2c.reduce((s, h) => s + h.taxableValue, 0)
  );

  return {
    filingStatus: "DRAFT_NOT_FILED",
    applicable: business.gstRegistrationType === "regular" || business.gstRegistrationType === "sez",
    financialYear,
    gstr9OptionalNotice:
      annualOutwardTurnover <= 20_000_000
        ? "Aggregate turnover in books is ≤ ₹2 Cr (GSTR-9 generally optional per current CBIC notifications)."
        : "Aggregate turnover > ₹2 Cr (GSTR-9 mandatory).",
    gstr9cApplicableNotice:
      annualOutwardTurnover > 50_000_000
        ? "Aggregate turnover > ₹5 Cr (GSTR-9C self-certified reconciliation statement applicable)."
        : "Aggregate turnover ≤ ₹5 Cr (GSTR-9C not required per current threshold).",
    annualOutwardTurnover,
    table4OutwardTaxable: {
      taxable: gstr1.totals.taxableValue,
      cgst: gstr1.totals.cgst,
      sgst: gstr1.totals.sgst,
      igst: gstr1.totals.igst,
    },
    table5OutwardExemptNil: m(gstr1.nilExempt.reduce((s, n) => s + n.nilRated + n.exempted + n.nonGst, 0)),
    table6ItcAvailedBooks: gstr3b.section61.eligibleItc,
    table7ItcReversed: m(gstr3b.section4.find((r) => r.section === "4(B)(2)")?.cgst ?? 0) * 2,
    table9TaxPayable: gstr3b.section61.netTaxPayableEstimate,
    table9TaxPaidBooks: gstr3b.section61.actualTaxPaidRecorded,
    hsnReconciledTotal,
    validations: [...gstr1.validations, ...gstr3b.validations],
  };
}
