import type { Repositories } from "@/repositories/types";
import type {
  GstRegistrationType,
  GstReportRow,
  Payment,
  ReportPeriod,
  SalesReportRow,
  StockReportRow,
  StockMovementType,
} from "@/types/domain";
import { LedgerService, type OutstandingFilters } from "./ledger.service";
import { runStockReport, listStockReportDefinitions } from "@/reports/engine";
import { runCustomReport, runEnterpriseReport } from "@/reports/enterprise-engine";
import type { EnterpriseDataset } from "@/reports/enterprise-helpers";
import type {
  CustomReportConfig,
  EnterpriseFilterOptions,
  EnterpriseReportQuery,
  EnterpriseReportResult,
} from "@/reports/enterprise-types";
import {
  buildCompositionReport,
  buildGstr1FullReport,
  buildGstr3bFullReport,
  buildGstr9AnnualReport,
  parseGstr2bInput,
  reconcileGstr2b,
  type CompositionComplianceReport,
  type Gstr1FullReport,
  type Gstr3bFullReport,
  type Gstr9AnnualReport,
  type ImsStatus,
  type Recon2bSummary,
} from "@/lib/gstn-compliance";
import type { ReportCatalog } from "@/reports/engine";
import type {
  ReportDefinition,
  ReportResult,
  StockFilterOptions,
  StockReportQuery,
} from "@/reports/types";
import { DEFAULT_PAGE_SIZE } from "@/reports/stock-math";
import { DOCUMENT_CONTROL_KEY, parseDocumentControlDefaults } from "@/lib/document-control";
import { sumPurchases, sumSales } from "@/lib/dashboard";
import {
  advanceTotals,
  cashMovement,
  customerReconSummaries,
  overdueFromRows,
  outstandingTotal,
  periodPaymentRows,
  postedPeriodPurchases,
  postedPeriodSales,
  supplierReconSummaries,
  type CashMovement,
  type AdvanceTotals,
  type PartyReconSummary,
} from "@/lib/finance";
import { customerOutstanding, supplierOutstanding, type OutstandingRow } from "@/lib/party-ledger";
import {
  booksPurchaseRegister,
  booksSalesRegister,
  filingCapability,
  GST_RECON_NOTES_KEY,
  gstTotals,
  notesForPeriod,
  parseGstReconNotes,
  salesReturnCreditNotes,
  type GstBooksLine,
  type GstFilingCapability,
  type GstReconNote,
} from "@/lib/gst-recon";
import {
  buildCmp08,
  buildGstr1Prep,
  buildGstr3bPrep,
  buildGstr4,
  debitNoteLines,
  documentSeriesFromInvoices,
  hsnFromInvoices,
  nilExemptFromInvoices,
  placeOfSupplyFromLines,
  rateWiseFromInvoices,
  rcmLines,
  splitB2bB2c,
  type Cmp08Result,
  type GstDocumentSeriesRow,
  type GstHsnRow,
  type GstNilExemptRow,
  type GstPosRow,
  type GstRateRow,
  type Gstr1PrepResult,
  type Gstr3bPrepResult,
  type Gstr4Result,
} from "@/lib/gst-reports";


import { extractDoctorFromNotes } from "@/reports/enterprise-helpers";

export interface GstnCompliancePack {
  period: ReportPeriod;
  businessGstin: string | null;
  registrationType: GstRegistrationType;
  gstr1: Gstr1FullReport;
  gstr3b: Gstr3bFullReport;
  composition: CompositionComplianceReport;
  gstr9: Gstr9AnnualReport;
}

export interface FinanceSnapshot {
  period: ReportPeriod;
  registrationType: GstRegistrationType;
  filing: GstFilingCapability;
  salesTotal: number;
  purchaseTotal: number;
  salesCount: number;
  purchaseCount: number;
  receivables: OutstandingRow[];
  payables: OutstandingRow[];
  receivableTotal: number;
  payableTotal: number;
  receivableOverdue: number;
  payableOverdue: number;
  cash: CashMovement;
  advances: AdvanceTotals;
  payments: Payment[];
  customers: PartyReconSummary[];
  suppliers: PartyReconSummary[];
  salesGst: GstBooksLine[];
  purchaseGst: GstBooksLine[];
  creditNotes: GstBooksLine[];
  salesGstTotals: ReturnType<typeof gstTotals>;
  purchaseGstTotals: ReturnType<typeof gstTotals>;
  reconNotes: GstReconNote[];
  lockedSalesCount: number;
  lockedPurchaseCount: number;
}

export interface GstReportsSnapshot {
  period: ReportPeriod;
  registrationType: GstRegistrationType;
  filing: GstFilingCapability;
  sales: GstBooksLine[];
  purchases: GstBooksLine[];
  creditNotes: GstBooksLine[];
  debitNotes: GstBooksLine[];
  salesTotals: ReturnType<typeof gstTotals>;
  purchaseTotals: ReturnType<typeof gstTotals>;
  creditTotals: ReturnType<typeof gstTotals>;
  gstr1: Gstr1PrepResult;
  gstr3b: Gstr3bPrepResult;
  gstr4: Gstr4Result;
  cmp08: Cmp08Result;
  hsn: GstHsnRow[];
  rateWise: GstRateRow[];
  b2b: GstBooksLine[];
  b2c: GstBooksLine[];
  b2bTotals: ReturnType<typeof gstTotals>;
  b2cTotals: ReturnType<typeof gstTotals>;
  rcm: GstBooksLine[];
  nilExempt: GstNilExemptRow[];
  placeOfSupply: GstPosRow[];
  documentSeries: GstDocumentSeriesRow[];
  lockedSalesCount: number;
  lockedPurchaseCount: number;
}

const MOVEMENT_TYPE_LABELS: { value: StockMovementType; label: string }[] = [
  { value: "OPENING", label: "Opening" },
  { value: "PURCHASE", label: "Purchase" },
  { value: "SALE", label: "Sale" },
  { value: "PURCHASE_RETURN", label: "Purchase return" },
  { value: "SALE_RETURN", label: "Sale return" },
  { value: "ADJUSTMENT", label: "Adjustment" },
  { value: "TRANSFER_IN", label: "Transfer in" },
  { value: "TRANSFER_OUT", label: "Transfer out" },
  { value: "SCRAP", label: "Scrap" },
];

const STOCK_STATUSES = [
  { value: "in", label: "In stock" },
  { value: "low", label: "Low stock" },
  { value: "out", label: "Out of stock" },
  { value: "negative", label: "Negative" },
];

export class ReportService {
  private ledger: LedgerService;

  constructor(private repos: Repositories) {
    this.ledger = new LedgerService(repos);
  }

  private partyName(
    customers: { id: string; name: string }[],
    suppliers: { id: string; name: string }[],
    partyType: "customer" | "supplier",
    id: string | null
  ): string {
    if (!id) return "Walk-in";
    const list = partyType === "customer" ? customers : suppliers;
    return list.find((p) => p.id === id)?.name ?? "Unknown";
  }

  async salesReport(businessId: string, period: ReportPeriod): Promise<SalesReportRow[]> {
    const [invoices, customers] = await Promise.all([
      this.repos.transactions.listSalesInvoices(businessId),
      this.repos.parties.listCustomers(businessId),
    ]);
    return invoices
      .filter((i) => i.invoiceDate >= period.from && i.invoiceDate <= period.to)
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))
      .map((invoice) => ({
        invoiceNo: invoice.invoiceNo,
        invoiceDate: invoice.invoiceDate,
        customerId: invoice.customerId,
        customerName: this.partyName(customers, [], "customer", invoice.customerId),
        total: invoice.total,
        taxTotal: invoice.taxTotal,
        status: invoice.status,
      }));
  }

  async stockReport(businessId: string): Promise<StockReportRow[]> {
    const products = await this.repos.products.listProducts(businessId);
    const stock = await this.repos.products.listStock(businessId);
    const byProduct = new Map(stock.map((s) => [s.productId, s.quantity]));
    return products.map((product) => {
      const quantity = byProduct.get(product.id) ?? 0;
      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        unit: product.unit,
        quantity,
        purchasePrice: product.purchasePrice,
        stockValue: quantity * product.purchasePrice,
        lowStockThreshold: product.lowStockThreshold,
      };
    });
  }

  async receivables(businessId: string, filters: OutstandingFilters = {}) {
    return this.ledger.receivables(businessId, filters);
  }

  async payables(businessId: string, filters: OutstandingFilters = {}) {
    return this.ledger.payables(businessId, filters);
  }

  async gstReport(businessId: string, period: ReportPeriod): Promise<GstReportRow[]> {
    const [invoices, customers] = await Promise.all([
      this.repos.transactions.listSalesInvoices(businessId),
      this.repos.parties.listCustomers(businessId),
    ]);
    const byCustomer = new Map(customers.map((customer) => [customer.id, customer]));
    return invoices
      .filter(
        (i) =>
          i.invoiceDate >= period.from &&
          i.invoiceDate <= period.to &&
          i.status !== "cancelled"
      )
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))
      .map((invoice) => {
        const customer = invoice.customerId ? byCustomer.get(invoice.customerId) : null;
        const intraState = invoice.intraState ?? true;
        const taxAmount = invoice.taxTotal;
        return {
          invoiceNo: invoice.invoiceNo,
          invoiceDate: invoice.invoiceDate,
          customerName: this.partyName(customers, [], "customer", invoice.customerId),
          customerGstin: customer?.gstin ?? null,
          documentType: invoice.gstDocumentType ?? "tax_invoice",
          placeOfSupplyState: invoice.placeOfSupplyState ?? customer?.placeOfSupplyState ?? null,
          reverseCharge: invoice.reverseCharge ?? false,
          taxableAmount: Math.max(0, invoice.total - taxAmount),
          taxAmount,
          cgst: intraState ? taxAmount / 2 : 0,
          sgst: intraState ? taxAmount / 2 : 0,
          igst: intraState ? 0 : taxAmount,
        };
      });
  }

  async financeSnapshot(businessId: string, period: ReportPeriod, today?: string): Promise<FinanceSnapshot> {
    const [books, business, lockStored, notesStored] = await Promise.all([
      this.ledger.loadBooks(businessId),
      this.repos.businesses.getById(businessId),
      this.repos.businesses.getSetting(businessId, DOCUMENT_CONTROL_KEY),
      this.repos.businesses.getSetting(businessId, GST_RECON_NOTES_KEY),
    ]);
    if (!business) throw new Error("Business not found.");

    const customerNames = new Map(books.customers.map((customer) => [customer.id, customer.name]));
    const supplierNames = new Map(books.suppliers.map((supplier) => [supplier.id, supplier.name]));
    const customerGstin = new Map(books.customers.map((customer) => [customer.id, customer.gstin]));
    const supplierGstin = new Map(books.suppliers.map((supplier) => [supplier.id, supplier.gstin]));
    const lockSettings = parseDocumentControlDefaults(lockStored);
    const registrationType = business.gstRegistrationType;
    const capability = filingCapability(registrationType);

    const receivables = customerOutstanding(
      books.sales,
      books.payments,
      books.salesReturns,
      customerNames,
      today
    );
    const payables = supplierOutstanding(
      books.purchases,
      books.payments,
      books.purchaseReturns,
      supplierNames,
      today
    );
    const receivableOverdue = overdueFromRows(receivables);
    const payableOverdue = overdueFromRows(payables);
    const cash = cashMovement(books.payments, period);
    const advances = advanceTotals(books.payments);
    const salesLines = booksSalesRegister(
      books.sales,
      period,
      customerNames,
      customerGstin,
      lockSettings
    );
    const purchaseLines = booksPurchaseRegister(
      books.purchases,
      period,
      supplierNames,
      supplierGstin,
      lockSettings
    );
    const creditNotes = salesReturnCreditNotes(
      books.salesReturns,
      books.sales,
      period,
      customerNames,
      customerGstin
    );
    const notes = notesForPeriod(parseGstReconNotes(notesStored), period);

    return {
      period,
      registrationType,
      filing: capability,
      salesTotal: sumSales(books.sales, period.from, period.to),
      purchaseTotal: sumPurchases(books.purchases, period.from, period.to),
      salesCount: postedPeriodSales(books.sales, period).length,
      purchaseCount: postedPeriodPurchases(books.purchases, period).length,
      receivables,
      payables,
      receivableTotal: outstandingTotal(receivables),
      payableTotal: outstandingTotal(payables),
      receivableOverdue: receivableOverdue.total,
      payableOverdue: payableOverdue.total,
      cash,
      advances,
      payments: periodPaymentRows(books.payments, period),
      customers: customerReconSummaries(books.customers, books.sales, books.salesReturns, books.payments, today),
      suppliers: supplierReconSummaries(books.suppliers, books.purchases, books.purchaseReturns, books.payments, today),
      salesGst: salesLines,
      purchaseGst: purchaseLines,
      creditNotes,
      salesGstTotals: gstTotals(salesLines),
      purchaseGstTotals: gstTotals(purchaseLines),
      reconNotes: notes,
      lockedSalesCount: salesLines.filter((line) => line.locked).length,
      lockedPurchaseCount: purchaseLines.filter((line) => line.locked).length,
    };
  }

  async gstReportsSnapshot(businessId: string, period: ReportPeriod): Promise<GstReportsSnapshot> {
    const snapshot = await this.financeSnapshot(businessId, period);
    const books = await this.ledger.loadBooks(businessId);
    const einvoices = this.repos.compliance
      ? await this.repos.compliance.listEinvoices(businessId).catch(() => [])
      : [];
    const irnByKey = new Map(
      einvoices
        .filter((item) => item.status === "generated" && item.irn)
        .map((item) => [`${item.documentKind}:${item.documentId}`, item.irn as string])
    );
    const withIrn = (lines: GstBooksLine[], kind: "sales_invoice" | "sales_return") =>
      lines.map((line) => ({ ...line, irn: irnByKey.get(`${kind}:${line.id}`) ?? null }));
    const sales = withIrn(snapshot.salesGst, "sales_invoice");
    const creditNotes = withIrn(snapshot.creditNotes, "sales_return");
    const split = splitB2bB2c(sales);
    const debitNotes = debitNoteLines(sales, snapshot.purchaseGst);
    const hsn = hsnFromInvoices(books.sales, period);
    const documentSeries = [
      ...documentSeriesFromInvoices(books.sales, period, "Invoices for outward supply"),
      ...documentSeriesFromInvoices(
        books.salesReturns.map((item) => ({
          invoiceNo: item.returnNo,
          invoiceDate: item.returnDate,
          status: "posted",
        })),
        period,
        "Credit notes (sales returns)"
      ),
    ];
    const gstr1 = buildGstr1Prep({
      sales,
      creditNotes,
      debitNotes,
      hsn,
      docs: documentSeries,
    });
    return {
      period,
      registrationType: snapshot.registrationType,
      filing: snapshot.filing,
      sales,
      purchases: snapshot.purchaseGst,
      creditNotes,
      debitNotes,
      salesTotals: snapshot.salesGstTotals,
      purchaseTotals: snapshot.purchaseGstTotals,
      creditTotals: gstTotals(creditNotes),
      gstr1,
      gstr3b: buildGstr3bPrep({
        sales,
        creditNotes,
        purchaseTotals: snapshot.purchaseGstTotals,
        itcAllowed: snapshot.filing.itcAllowed,
        gstr1,
      }),
      gstr4: buildGstr4({ sales, purchases: snapshot.purchaseGst }),
      cmp08: buildCmp08({ sales, purchases: snapshot.purchaseGst }),
      hsn,
      rateWise: rateWiseFromInvoices(books.sales, period),
      b2b: split.b2b,
      b2c: split.b2c,
      b2bTotals: split.b2bTotals,
      b2cTotals: split.b2cTotals,
      rcm: rcmLines(snapshot.purchaseGst),
      nilExempt: nilExemptFromInvoices(books.sales, period),
      placeOfSupply: placeOfSupplyFromLines(sales),
      documentSeries,
      lockedSalesCount: snapshot.lockedSalesCount,
      lockedPurchaseCount: snapshot.lockedPurchaseCount,
    };
  }

  async saveGstReconNote(
    businessId: string,
    userId: string,
    period: ReportPeriod,
    documentNo: string,
    note: string
  ): Promise<GstReconNote> {
    const trimmed = note.trim();
    if (!trimmed) throw new Error("Enter a reconciliation note.");
    const stored = parseGstReconNotes(await this.repos.businesses.getSetting(businessId, GST_RECON_NOTES_KEY));
    const entry: GstReconNote = {
      id: `gst-note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      periodFrom: period.from,
      periodTo: period.to,
      documentNo: documentNo.trim(),
      note: trimmed,
      createdAt: new Date().toISOString(),
      createdBy: userId,
    };
    await this.repos.businesses.setSetting(businessId, GST_RECON_NOTES_KEY, [...stored, entry], userId);
    return entry;
  }

  listStockReportDefinitions(): ReportDefinition[] {
    return listStockReportDefinitions();
  }

  private async loadCatalog(businessId: string): Promise<ReportCatalog> {
    const [products, movements, batches, warehouses, locations, categories, brands] =
      await Promise.all([
        this.repos.products.listProducts(businessId),
        this.repos.products.listMovements(businessId, undefined, 20_000),
        this.repos.products.listBatches(businessId),
        this.repos.inventory.listWarehouses(businessId),
        this.repos.inventory.listLocations(businessId),
        this.repos.products.listCategories(businessId),
        this.repos.inventory.listBrands(businessId),
      ]);
    return { products, movements, batches, warehouses, locations, categories, brands };
  }

  async runStockReport(businessId: string, query: StockReportQuery): Promise<ReportResult> {
    const catalog = await this.loadCatalog(businessId);
    let movements = catalog.movements;
    if (query.supplierId) {
      const [purchases, purchaseReturns] = await Promise.all([
        this.repos.transactions.listPurchaseInvoices(businessId),
        this.repos.transactions.listPurchaseReturns(businessId),
      ]);
      const allowed = new Set<string>();
      for (const invoice of purchases) {
        if (invoice.supplierId === query.supplierId) allowed.add(invoice.id);
      }
      for (const ret of purchaseReturns) {
        if (ret.supplierId === query.supplierId) allowed.add(ret.id);
      }
      movements = movements.filter(
        (movement) => !movement.referenceId || allowed.has(movement.referenceId)
      );
    }
    return runStockReport({ ...catalog, movements }, {
      ...query,
      page: query.page || 1,
      pageSize: query.pageSize || DEFAULT_PAGE_SIZE,
    });
  }

  async stockFilterOptions(businessId: string): Promise<StockFilterOptions> {
    const catalog = await this.loadCatalog(businessId);
    return {
      warehouses: catalog.warehouses.map((item) => ({ value: item.id, label: item.name })),
      locations: catalog.locations.map((item) => ({
        value: item.id,
        label: item.name,
        warehouseId: item.warehouseId,
      })),
      categories: catalog.categories.map((item) => ({ value: item.id, label: item.name })),
      brands: catalog.brands.map((item) => ({ value: item.id, label: item.name })),
      products: catalog.products.map((item) => ({
        value: item.id,
        label: item.sku ? `${item.name} (${item.sku})` : item.name,
      })),
      suppliers: (await this.repos.parties.listSuppliers(businessId)).map((item) => ({
        value: item.id,
        label: item.name,
      })),
      batches: catalog.batches.map((item) => ({ value: item.id, label: item.batchNo })),
      statuses: STOCK_STATUSES,
      movementTypes: MOVEMENT_TYPE_LABELS.map((item) => ({ value: item.value, label: item.label })),
    };
  }

  private async loadEnterpriseDataset(businessId: string): Promise<EnterpriseDataset> {
    const [
      salesInvoices,
      salesReturns,
      purchaseInvoices,
      purchaseOrders,
      purchaseReturns,
      customers,
      suppliers,
      products,
      batches,
      categories,
      brands,
      warehouses,
      locations,
      movements,
      payments,
      members,
    ] = await Promise.all([
      this.repos.transactions.listSalesInvoices(businessId),
      this.repos.transactions.listSalesReturns(businessId),
      this.repos.transactions.listPurchaseInvoices(businessId),
      this.repos.transactions.listPurchaseOrders(businessId),
      this.repos.transactions.listPurchaseReturns(businessId),
      this.repos.parties.listCustomers(businessId),
      this.repos.parties.listSuppliers(businessId),
      this.repos.products.listProducts(businessId),
      this.repos.products.listBatches(businessId),
      this.repos.products.listCategories(businessId),
      this.repos.inventory.listBrands(businessId),
      this.repos.inventory.listWarehouses(businessId),
      this.repos.inventory.listLocations(businessId),
      this.repos.products.listMovements(businessId, undefined, 20_000),
      this.repos.transactions.listPayments(businessId),
      this.repos.team.listMembers(businessId).catch(() => []),
    ]);

    return {
      salesInvoices,
      salesReturns,
      purchaseInvoices,
      purchaseOrders,
      purchaseReturns,
      customers,
      suppliers,
      products,
      batches,
      categories,
      brands,
      warehouses,
      locations,
      movements,
      payments,
      cashiers: members.map((m) => ({
        userId: m.userId,
        name: m.fullName || m.email || m.userId.slice(0, 8),
      })),
    };
  }

  async runEnterpriseReport(
    businessId: string,
    query: EnterpriseReportQuery
  ): Promise<EnterpriseReportResult> {
    const dataset = await this.loadEnterpriseDataset(businessId);
    return runEnterpriseReport(dataset, query);
  }

  async runCustomReport(
    businessId: string,
    config: CustomReportConfig
  ): Promise<EnterpriseReportResult> {
    const dataset = await this.loadEnterpriseDataset(businessId);
    return runCustomReport(dataset, config);
  }

  async enterpriseFilterOptions(businessId: string): Promise<EnterpriseFilterOptions> {
    const [customers, suppliers, products, categories, brands, warehouses, locations, batches, modes, members, sales] =
      await Promise.all([
        this.repos.parties.listCustomers(businessId),
        this.repos.parties.listSuppliers(businessId),
        this.repos.products.listProducts(businessId),
        this.repos.products.listCategories(businessId),
        this.repos.inventory.listBrands(businessId),
        this.repos.inventory.listWarehouses(businessId),
        this.repos.inventory.listLocations(businessId),
        this.repos.products.listBatches(businessId),
        this.repos.transactions.listPaymentModes(businessId).catch(() => []),
        this.repos.team.listMembers(businessId).catch(() => []),
        this.repos.transactions.listSalesInvoices(businessId),
      ]);

    const salts = new Set<string>();
    const hsns = new Set<string>();
    const gstRates = new Set<number>();
    for (const p of products) {
      const salt = String(p.attributes?.salt ?? p.attributes?.genericName ?? p.attributes?.composition ?? "").trim();
      if (salt) salts.add(salt);
      if (p.hsn) hsns.add(p.hsn);
      gstRates.add(p.gstRate);
    }
    const doctors = new Set<string>();
    for (const inv of sales) {
      const doc = extractDoctorFromNotes(inv.notes);
      if (doc) doctors.add(doc);
    }

    return {
      customers: customers.map((c) => ({ value: c.id, label: c.name })),
      suppliers: suppliers.map((s) => ({ value: s.id, label: s.name })),
      products: products.map((p) => ({ value: p.id, label: p.sku ? `${p.name} (${p.sku})` : p.name })),
      categories: categories.map((c) => ({ value: c.id, label: c.name })),
      brands: brands.map((b) => ({ value: b.id, label: b.name })),
      warehouses: warehouses.map((w) => ({ value: w.id, label: w.name })),
      locations: locations.map((l) => ({ value: l.id, label: l.name })),
      batches: batches.map((b) => ({ value: b.id, label: b.batchNo })),
      paymentModes: modes.length > 0
        ? modes.map((m) => ({ value: m.code, label: m.name }))
        : [
            { value: "cash", label: "Cash" },
            { value: "upi", label: "UPI" },
            { value: "card", label: "Card" },
            { value: "bank", label: "Bank Transfer" },
          ],
      cashiers: members.map((m) => ({
        value: m.userId,
        label: m.fullName || m.email || m.userId.slice(0, 8),
      })),
      doctors: [...doctors].sort().map((d) => ({ value: d, label: d })),
      salts: [...salts].sort().map((s) => ({ value: s, label: s })),
      hsns: [...hsns].sort().map((h) => ({ value: h, label: h })),
      gstRates: [...gstRates].sort((a, b) => a - b).map((r) => ({ value: String(r), label: `${r}%` })),
    };
  }

  async gstnCompliancePack(
    businessId: string,
    period: ReportPeriod,
    options?: { compositionRatePct?: number; financialYear?: string }
  ): Promise<GstnCompliancePack> {
    const [business, salesInvoices, salesReturns, purchaseInvoices, purchaseReturns, customers] =
      await Promise.all([
        this.repos.businesses.getById(businessId),
        this.repos.transactions.listSalesInvoices(businessId),
        this.repos.transactions.listSalesReturns(businessId),
        this.repos.transactions.listPurchaseInvoices(businessId),
        this.repos.transactions.listPurchaseReturns(businessId),
        this.repos.parties.listCustomers(businessId),
      ]);
    const regType = business?.gstRegistrationType ?? "unregistered";
    const profile = {
      gstRegistrationType: regType,
      state: business?.state ?? null,
      gstin: business?.gstin ?? null,
    };
    const gstr1 = buildGstr1FullReport(profile, period, salesInvoices, salesReturns, customers);
    const gstr3b = buildGstr3bFullReport(profile, period, gstr1, purchaseInvoices, purchaseReturns);
    const composition = buildCompositionReport(
      profile,
      period,
      salesInvoices,
      purchaseInvoices,
      options?.compositionRatePct ?? 1
    );
    const gstr9 = buildGstr9AnnualReport(
      profile,
      options?.financialYear ?? business?.financialYear ?? "2026-27",
      period,
      salesInvoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      customers
    );

    return {
      period,
      businessGstin: business?.gstin ?? null,
      registrationType: regType,
      gstr1,
      gstr3b,
      composition,
      gstr9,
    };
  }

  async reconcileGstr2bFromText(
    businessId: string,
    period: ReportPeriod,
    rawPortalText: string,
    imsOverrides: Record<string, ImsStatus> = {}
  ): Promise<Recon2bSummary> {
    const [purchaseInvoices, suppliers] = await Promise.all([
      this.repos.transactions.listPurchaseInvoices(businessId),
      this.repos.parties.listSuppliers(businessId),
    ]);
    const portalInvoices = parseGstr2bInput(rawPortalText);
    return reconcileGstr2b(period, purchaseInvoices, suppliers, portalInvoices, imsOverrides);
  }
}
