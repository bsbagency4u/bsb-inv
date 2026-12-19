import type {
  LineItem,
  Payment,
  PaymentAllocation,
  PaymentMode,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseReturn,
  Quotation,
  QuotationLine,
  QuotationStatus,
  SalesInvoice,
  SalesInvoiceStatus,
  SalesReturn,
} from "@/types/domain";
import type {
  PaymentInput,
  PurchaseInvoiceHeaderInput,
  PurchaseOrderHeaderInput,
  QuotationHeaderInput,
  QuotationLineInput,
  ReceiptItemInput,
  ReturnItemInput,
  SalesHeaderInput,
  LineItemInput,
  TransactionRepository,
} from "../transaction.repository";
import { allocateReceivedQuantities, receivingStatusForItems } from "@/lib/purchase-receiving";
import { readStorage, writeStorage } from "./local-data";
import { LocalPartyRepository } from "./party.repository";

const SALES_KEY = "demo-sales-invoices";
const ORDERS_KEY = "demo-purchase-orders";
const PURCHASES_KEY = "demo-purchase-invoices";
const PAYMENTS_KEY = "demo-payments";
const PAYMENT_MODES_KEY = "demo-payment-modes";
const RECEIPTS_KEY = "demo-purchase-receipts";
const PURCHASE_RETURNS_KEY = "demo-purchase-returns";
const SALES_RETURNS_KEY = "demo-sales-returns";
const QUOTATIONS_KEY = "demo-quotations";

const lineToModel = (item: LineItemInput): LineItem => {
  const gross = item.quantity * item.unitPrice;
  const taxable = item.taxableAmount ?? Math.max(0, gross - (item.discount ?? 0));
  const tax = item.taxAmount ?? (taxable * item.gstRate) / 100;
  return {
    productId: item.productId,
    variantId: item.variantId ?? null,
    batchId: item.batchId ?? null,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    gstRate: item.gstRate,
    discount: item.discount ?? 0,
    taxableAmount: taxable,
    taxAmount: tax,
    amount: item.amount ?? taxable + tax,
    saleUnit: item.saleUnit ?? null,
    baseQuantity: item.baseQuantity ?? item.quantity,
    receivedQuantity: 0,
    gstSupplyType: item.gstSupplyType ? (item.gstSupplyType as LineItem["gstSupplyType"]) : null,
    hsn: item.hsn ?? null,
  };
};

const lineToPurchaseModel = (item: LineItemInput): LineItem => ({
  ...lineToModel(item),
  purchaseScheme: item.purchaseScheme ?? "normal",
  freeQuantity: item.freeQuantity ?? 0,
  freeBaseQuantity: item.freeBaseQuantity ?? item.freeQuantity ?? 0,
  totalReceivedQuantity:
    item.totalReceivedQuantity ?? item.quantity + (item.freeQuantity ?? 0),
  effectiveLandingRate: item.effectiveLandingRate ?? null,
  dealLabel: item.dealLabel ?? null,
  receivedQuantity: undefined,
});

export class LocalTransactionRepository implements TransactionRepository {
  private readSales(): SalesInvoice[] {
    return readStorage<SalesInvoice[]>(SALES_KEY, []);
  }
  private saveSales(invoices: SalesInvoice[]): void {
    writeStorage(SALES_KEY, invoices);
  }
  private readOrders(): PurchaseOrder[] {
    return readStorage<PurchaseOrder[]>(ORDERS_KEY, []);
  }
  private saveOrders(orders: PurchaseOrder[]): void {
    writeStorage(ORDERS_KEY, orders);
  }
  private readPurchases(): PurchaseInvoice[] {
    return readStorage<PurchaseInvoice[]>(PURCHASES_KEY, []);
  }
  private savePurchases(invoices: PurchaseInvoice[]): void {
    writeStorage(PURCHASES_KEY, invoices);
  }
  private readPayments(): Payment[] {
    return readStorage<Payment[]>(PAYMENTS_KEY, []);
  }
  private savePayments(payments: Payment[]): void {
    writeStorage(PAYMENTS_KEY, payments);
  }
  private readPaymentModes(): PaymentMode[] {
    return readStorage<PaymentMode[]>(PAYMENT_MODES_KEY, []);
  }
  private savePaymentModes(modes: PaymentMode[]): void {
    writeStorage(PAYMENT_MODES_KEY, modes);
  }
  private readReceipts(): PurchaseReceipt[] {
    return readStorage<PurchaseReceipt[]>(RECEIPTS_KEY, []);
  }
  private saveReceipts(receipts: PurchaseReceipt[]): void {
    writeStorage(RECEIPTS_KEY, receipts);
  }
  private readPurchaseReturns(): PurchaseReturn[] {
    return readStorage<PurchaseReturn[]>(PURCHASE_RETURNS_KEY, []);
  }
  private savePurchaseReturns(returns: PurchaseReturn[]): void {
    writeStorage(PURCHASE_RETURNS_KEY, returns);
  }
  private readSalesReturns(): SalesReturn[] {
    return readStorage<SalesReturn[]>(SALES_RETURNS_KEY, []);
  }
  private saveSalesReturns(returns: SalesReturn[]): void {
    writeStorage(SALES_RETURNS_KEY, returns);
  }

  private defaultPaymentModes(businessId: string): PaymentMode[] {
    const now = new Date().toISOString();
    return [
      { id: `mode-1-${businessId}`, businessId, code: "cash", name: "Cash", isActive: true, sortOrder: 10, createdAt: now, updatedAt: now },
      { id: `mode-2-${businessId}`, businessId, code: "upi", name: "UPI", isActive: true, sortOrder: 20, createdAt: now, updatedAt: now },
      { id: `mode-3-${businessId}`, businessId, code: "card", name: "Card", isActive: true, sortOrder: 30, createdAt: now, updatedAt: now },
      { id: `mode-4-${businessId}`, businessId, code: "bank_transfer", name: "Bank Transfer", isActive: true, sortOrder: 40, createdAt: now, updatedAt: now },
      { id: `mode-5-${businessId}`, businessId, code: "credit", name: "Credit", isActive: true, sortOrder: 50, createdAt: now, updatedAt: now },
      { id: `mode-6-${businessId}`, businessId, code: "other", name: "Other", isActive: true, sortOrder: 60, createdAt: now, updatedAt: now },
    ];
  }

  async listSalesInvoices(businessId: string): Promise<SalesInvoice[]> {
    return this.readSales()
      .filter((i) => i.businessId === businessId)
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  }

  async getSalesInvoice(businessId: string, invoiceId: string): Promise<SalesInvoice | null> {
    return (
      this.readSales().find((i) => i.businessId === businessId && i.id === invoiceId) ?? null
    );
  }

  async createSalesInvoice(
    businessId: string,
    userId: string,
    header: SalesHeaderInput,
    items: LineItemInput[]
  ): Promise<SalesInvoice> {
    const now = new Date().toISOString();
    const invoice: SalesInvoice = {
      id: `inv-${crypto.randomUUID()}`,
      businessId,
      invoiceNo: header.invoiceNo,
      customerId: header.customerId ?? null,
      invoiceDate: header.invoiceDate,
      dueDate: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      paidAmount: header.paidAmount,
      paymentMode: header.paymentMode ?? null,
      notes: header.notes ?? null,
      items: items.map(lineToModel),
      gstDocumentType: header.gst?.gstDocumentType,
      placeOfSupplyState: header.gst?.placeOfSupplyState ?? null,
      gstRegistrationSnapshot: header.gst?.gstRegistrationSnapshot ?? null,
      intraState: header.gst?.intraState ?? true,
      reverseCharge: header.gst?.reverseCharge ?? false,
      createdAt: now,
      updatedAt: now,
    };
    const all = this.readSales();
    all.push(invoice);
    this.saveSales(all);
    return invoice;
  }

  async updateSalesInvoice(
    businessId: string,
    invoiceId: string,
    header: SalesHeaderInput,
    items: LineItemInput[]
  ): Promise<SalesInvoice> {
    const all = this.readSales();
    const index = all.findIndex((i) => i.businessId === businessId && i.id === invoiceId);
    if (index === -1) throw new Error("Invoice not found.");
    const now = new Date().toISOString();
    all[index] = {
      ...all[index],
      customerId: header.customerId ?? null,
      invoiceDate: header.invoiceDate,
      dueDate: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      paidAmount: header.paidAmount,
      paymentMode: header.paymentMode ?? null,
      notes: header.notes ?? null,
      items: items.map(lineToModel),
      gstDocumentType: header.gst?.gstDocumentType ?? all[index].gstDocumentType,
      placeOfSupplyState: header.gst?.placeOfSupplyState ?? all[index].placeOfSupplyState,
      gstRegistrationSnapshot: header.gst?.gstRegistrationSnapshot ?? all[index].gstRegistrationSnapshot,
      intraState: header.gst?.intraState ?? all[index].intraState,
      reverseCharge: header.gst?.reverseCharge ?? all[index].reverseCharge,
      updatedAt: now,
    };
    this.saveSales(all);
    return all[index];
  }

  async updateSalesInvoiceStatus(
    businessId: string,
    invoiceId: string,
    status: SalesInvoiceStatus,
    paidAmount?: number
  ): Promise<void> {
    const all = this.readSales();
    const index = all.findIndex((i) => i.businessId === businessId && i.id === invoiceId);
    if (index === -1) throw new Error("Invoice not found.");
    all[index] = {
      ...all[index],
      status,
      paidAmount: paidAmount ?? all[index].paidAmount,
      updatedAt: new Date().toISOString(),
    };
    this.saveSales(all);
  }

  async deleteSalesInvoice(businessId: string, invoiceId: string): Promise<void> {
    this.saveSales(this.readSales().filter((i) => !(i.businessId === businessId && i.id === invoiceId)));
  }

  async listPurchaseOrders(businessId: string): Promise<PurchaseOrder[]> {
    return this.readOrders()
      .filter((o) => o.businessId === businessId)
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  }

  async createPurchaseOrder(
    businessId: string,
    userId: string,
    header: PurchaseOrderHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseOrder> {
    const now = new Date().toISOString();
    const order: PurchaseOrder = {
      id: `po-${crypto.randomUUID()}`,
      businessId,
      orderNo: header.orderNo,
      supplierId: header.supplierId ?? null,
      warehouseId: header.warehouseId ?? null,
      orderDate: header.orderDate,
      expectedDate: header.expectedDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      notes: header.notes ?? null,
      items: items.map(lineToModel),
      createdAt: now,
      updatedAt: now,
    };
    const all = this.readOrders();
    all.push(order);
    this.saveOrders(all);
    return order;
  }

  async getPurchaseOrder(businessId: string, orderId: string): Promise<PurchaseOrder | null> {
    return this.readOrders().find((order) => order.businessId === businessId && order.id === orderId) ?? null;
  }

  async applyPurchaseReceiptQuantities(
    businessId: string,
    purchaseOrderId: string,
    items: Array<{ productId: string; quantity: number }>
  ): Promise<PurchaseOrder> {
    const all = this.readOrders();
    const index = all.findIndex((order) => order.businessId === businessId && order.id === purchaseOrderId);
    if (index === -1) throw new Error("Purchase order not found.");
    const order = all[index];
    const nextItems = allocateReceivedQuantities(order.items, items);
    const status = receivingStatusForItems(nextItems);
    const updated: PurchaseOrder = {
      ...order,
      items: nextItems,
      status,
      updatedAt: new Date().toISOString(),
    };
    all[index] = updated;
    this.saveOrders(all);
    return updated;
  }

  async listPurchaseInvoices(businessId: string): Promise<PurchaseInvoice[]> {
    return this.readPurchases()
      .filter((i) => i.businessId === businessId)
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  }

  async getPurchaseInvoice(businessId: string, invoiceId: string): Promise<PurchaseInvoice | null> {
    return (
      this.readPurchases().find((i) => i.businessId === businessId && i.id === invoiceId) ?? null
    );
  }

  async createPurchaseInvoice(
    businessId: string,
    userId: string,
    header: PurchaseInvoiceHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseInvoice> {
    const now = new Date().toISOString();
    const invoice: PurchaseInvoice = {
      id: `purch-${crypto.randomUUID()}`,
      businessId,
      billNo: header.billNo,
      supplierId: header.supplierId ?? null,
      purchaseOrderId: header.purchaseOrderId ?? null,
      invoiceDate: header.invoiceDate,
      dueDate: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      paidAmount: header.paidAmount,
      notes: header.notes ?? null,
      items: items.map(lineToPurchaseModel),
      gstDocumentType: header.gst?.gstDocumentType,
      placeOfSupplyState: header.gst?.placeOfSupplyState ?? null,
      supplierGstin: header.gst?.supplierGstin ?? null,
      gstRegistrationSnapshot: header.gst?.gstRegistrationSnapshot ?? null,
      intraState: header.gst?.intraState ?? true,
      reverseCharge: header.gst?.reverseCharge ?? false,
      itcEligible: header.gst?.itcEligible ?? false,
      createdAt: now,
      updatedAt: now,
    };
    const all = this.readPurchases();
    all.push(invoice);
    this.savePurchases(all);
    return invoice;
  }

  async updatePurchaseInvoice(
    businessId: string,
    invoiceId: string,
    header: PurchaseInvoiceHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseInvoice> {
    const all = this.readPurchases();
    const index = all.findIndex((i) => i.businessId === businessId && i.id === invoiceId);
    if (index === -1) throw new Error("Purchase invoice not found.");
    const now = new Date().toISOString();
    all[index] = {
      ...all[index],
      supplierId: header.supplierId ?? null,
      purchaseOrderId: header.purchaseOrderId ?? null,
      invoiceDate: header.invoiceDate,
      dueDate: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      paidAmount: header.paidAmount,
      notes: header.notes ?? null,
      items: items.map(lineToPurchaseModel),
      gstDocumentType: header.gst?.gstDocumentType ?? all[index].gstDocumentType,
      placeOfSupplyState: header.gst?.placeOfSupplyState ?? all[index].placeOfSupplyState,
      supplierGstin: header.gst?.supplierGstin ?? all[index].supplierGstin,
      gstRegistrationSnapshot: header.gst?.gstRegistrationSnapshot ?? all[index].gstRegistrationSnapshot,
      intraState: header.gst?.intraState ?? all[index].intraState,
      reverseCharge: header.gst?.reverseCharge ?? all[index].reverseCharge,
      itcEligible: header.gst?.itcEligible ?? all[index].itcEligible,
      updatedAt: now,
    };
    this.savePurchases(all);
    return all[index];
  }

  async updatePurchaseInvoiceStatus(
    businessId: string,
    invoiceId: string,
    status: string,
    paidAmount?: number
  ): Promise<void> {
    const all = this.readPurchases();
    const index = all.findIndex((i) => i.businessId === businessId && i.id === invoiceId);
    if (index === -1) throw new Error("Purchase invoice not found.");
    all[index] = {
      ...all[index],
      status,
      paidAmount: paidAmount ?? all[index].paidAmount,
      updatedAt: new Date().toISOString(),
    };
    this.savePurchases(all);
  }

  async deletePurchaseInvoice(businessId: string, invoiceId: string): Promise<void> {
    this.savePurchases(this.readPurchases().filter((i) => !(i.businessId === businessId && i.id === invoiceId)));
  }

  async listPayments(businessId: string): Promise<Payment[]> {
    return this.readPayments()
      .filter((p) => p.businessId === businessId)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }

  async getPayment(businessId: string, paymentId: string): Promise<Payment | null> {
    return this.readPayments().find((p) => p.businessId === businessId && p.id === paymentId) ?? null;
  }

  private allocationsFor(businessId: string, paymentId: string, input: PaymentInput): PaymentAllocation[] {
    const now = new Date().toISOString();
    const rows = (input.allocations ?? []).filter((row) => row.amount > 0);
    if (rows.length > 0) {
      return rows.map((row) => ({
        id: `alloc-${crypto.randomUUID()}`,
        businessId,
        paymentId,
        salesInvoiceId: row.salesInvoiceId ?? null,
        purchaseInvoiceId: row.purchaseInvoiceId ?? null,
        amount: row.amount,
        createdAt: now,
      }));
    }
    if (input.salesInvoiceId) {
      return [{
        id: `alloc-${crypto.randomUUID()}`,
        businessId,
        paymentId,
        salesInvoiceId: input.salesInvoiceId,
        purchaseInvoiceId: null,
        amount: input.amount,
        createdAt: now,
      }];
    }
    if (input.purchaseInvoiceId) {
      return [{
        id: `alloc-${crypto.randomUUID()}`,
        businessId,
        paymentId,
        salesInvoiceId: null,
        purchaseInvoiceId: input.purchaseInvoiceId,
        amount: input.amount,
        createdAt: now,
      }];
    }
    return [];
  }

  async createPayment(businessId: string, userId: string, input: PaymentInput): Promise<Payment> {
    const id = `pay-${crypto.randomUUID()}`;
    const payment: Payment = {
      id,
      businessId,
      documentNo: input.documentNo ?? null,
      direction: input.direction,
      partyType: input.partyType,
      partyId: input.partyId ?? null,
      salesInvoiceId: input.salesInvoiceId ?? null,
      purchaseInvoiceId: input.purchaseInvoiceId ?? null,
      amount: input.amount,
      mode: input.mode,
      reference: input.reference ?? null,
      paymentDate: input.paymentDate,
      notes: input.notes ?? null,
      status: input.status ?? "posted",
      cancelledAt: null,
      cancelledBy: null,
      createdBy: userId,
      allocations: this.allocationsFor(businessId, id, input),
      createdAt: new Date().toISOString(),
    };
    const all = this.readPayments();
    all.push(payment);
    this.savePayments(all);
    return payment;
  }

  async addPaymentAllocations(
    businessId: string,
    paymentId: string,
    allocations: Array<{ salesInvoiceId?: string | null; purchaseInvoiceId?: string | null; amount: number }>
  ): Promise<Payment> {
    const all = this.readPayments();
    const idx = all.findIndex((p) => p.businessId === businessId && p.id === paymentId);
    if (idx === -1) throw new Error("Payment not found.");
    const now = new Date().toISOString();
    const nextAllocs: PaymentAllocation[] = [
      ...(all[idx].allocations ?? []),
      ...allocations
        .filter((a) => a.amount > 0)
        .map((a) => ({
          id: `alloc-${crypto.randomUUID()}`,
          businessId,
          paymentId,
          salesInvoiceId: a.salesInvoiceId ?? null,
          purchaseInvoiceId: a.purchaseInvoiceId ?? null,
          amount: a.amount,
          createdAt: now,
        })),
    ];
    all[idx] = { ...all[idx], allocations: nextAllocs };
    this.savePayments(all);
    return all[idx];
  }

  async cancelPayment(businessId: string, userId: string, paymentId: string): Promise<Payment> {
    const all = this.readPayments();
    const index = all.findIndex((p) => p.businessId === businessId && p.id === paymentId);
    if (index === -1) throw new Error("Payment not found.");
    if (all[index].status === "cancelled") return all[index];
    all[index] = {
      ...all[index],
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
      cancelledBy: userId,
    };
    this.savePayments(all);
    return all[index];
  }

  async deletePaymentsForDocument(
    businessId: string,
    input: { salesInvoiceId?: string | null; purchaseInvoiceId?: string | null }
  ): Promise<void> {
    await this.cancelPaymentsForDocument(businessId, "", input);
  }

  async cancelPaymentsForDocument(
    businessId: string,
    userId: string,
    input: { salesInvoiceId?: string | null; purchaseInvoiceId?: string | null }
  ): Promise<void> {
    const all = this.readPayments();
    const now = new Date().toISOString();
    this.savePayments(
      all.map((payment) => {
        if (payment.businessId !== businessId || payment.status === "cancelled") return payment;
        const matchesInvoice = input.salesInvoiceId
          ? payment.salesInvoiceId === input.salesInvoiceId
            || (payment.allocations ?? []).some((row) => row.salesInvoiceId === input.salesInvoiceId)
          : input.purchaseInvoiceId
            ? payment.purchaseInvoiceId === input.purchaseInvoiceId
              || (payment.allocations ?? []).some((row) => row.purchaseInvoiceId === input.purchaseInvoiceId)
            : false;
        if (!matchesInvoice) return payment;
        return { ...payment, status: "cancelled" as const, cancelledAt: now, cancelledBy: userId || null };
      })
    );
  }

  async listPaymentModes(businessId: string): Promise<PaymentMode[]> {
    const all = this.readPaymentModes();
    if (all.length === 0) {
      const defaults = this.defaultPaymentModes(businessId);
      this.savePaymentModes(defaults);
      return defaults;
    }
    return all
      .filter((m) => m.businessId === businessId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async createPaymentMode(
    businessId: string,
    input: { code: string; name: string; sortOrder?: number }
  ): Promise<PaymentMode> {
    const now = new Date().toISOString();
    const mode: PaymentMode = {
      id: `mode-${crypto.randomUUID()}`,
      businessId,
      code: input.code,
      name: input.name,
      isActive: true,
      sortOrder: input.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
    };
    const all = this.readPaymentModes();
    all.push(mode);
    this.savePaymentModes(all);
    return mode;
  }

  async updatePaymentMode(
    businessId: string,
    modeId: string,
    input: { name?: string; isActive?: boolean }
  ): Promise<PaymentMode> {
    const all = this.readPaymentModes();
    const index = all.findIndex((m) => m.businessId === businessId && m.id === modeId);
    if (index === -1) throw new Error("Payment mode not found.");
    all[index] = {
      ...all[index],
      name: input.name ?? all[index].name,
      isActive: input.isActive ?? all[index].isActive,
      updatedAt: new Date().toISOString(),
    };
    this.savePaymentModes(all);
    return all[index];
  }

  async nextDocumentNumber(businessId: string, kind: string, prefix: string): Promise<string> {
    const year = new Date().getFullYear();
    const key = `demo-document-sequences`;
    const sequences = readStorage<Record<string, number>>(key, {});
    const sequenceKey = `${businessId}:${kind}`;
    const next = (sequences[sequenceKey] ?? 0) + 1;
    sequences[sequenceKey] = next;
    writeStorage(key, sequences);
    return `${prefix.toUpperCase()}-${year}-${String(next).padStart(6, "0")}`;
  }

  async createPurchaseReceipt(
    businessId: string,
    userId: string,
    input: {
      purchaseOrderId?: string | null;
      warehouseId?: string | null;
      locationId?: string | null;
      receiptNo: string;
      receivedAt: string;
      notes?: string | null;
    },
    items: ReceiptItemInput[]
  ): Promise<PurchaseReceipt> {
    const receipt: PurchaseReceipt = {
      id: `rcpt-${crypto.randomUUID()}`,
      businessId,
      purchaseOrderId: input.purchaseOrderId ?? null,
      warehouseId: input.warehouseId ?? null,
      locationId: input.locationId ?? null,
      receiptNo: input.receiptNo,
      receivedAt: input.receivedAt,
      notes: input.notes ?? null,
      items: items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId ?? null,
        quantity: item.quantity,
        unitCost: item.unitCost,
      })),
      createdAt: new Date().toISOString(),
    };
    const all = this.readReceipts();
    all.push(receipt);
    this.saveReceipts(all);
    return receipt;
  }

  async listPurchaseReceipts(businessId: string): Promise<PurchaseReceipt[]> {
    return this.readReceipts()
      .filter((r) => r.businessId === businessId)
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  }

  async createPurchaseReturn(
    businessId: string,
    userId: string,
    input: {
      purchaseInvoiceId?: string | null;
      supplierId?: string | null;
      returnNo: string;
      returnDate: string;
      reason?: string | null;
      total: number;
      notes?: string | null;
    },
    items: ReturnItemInput[]
  ): Promise<PurchaseReturn> {
    const result: PurchaseReturn = {
      id: `preturn-${crypto.randomUUID()}`,
      businessId,
      purchaseInvoiceId: input.purchaseInvoiceId ?? null,
      supplierId: input.supplierId ?? null,
      returnNo: input.returnNo,
      returnDate: input.returnDate,
      reason: input.reason ?? null,
      total: input.total,
      notes: input.notes ?? null,
      items: items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId ?? null,
        batchId: item.batchId ?? null,
        quantity: item.quantity,
        freeQuantity: item.freeQuantity ?? 0,
        unitCost: item.unitPrice,
      })),
      createdAt: new Date().toISOString(),
    };
    const all = this.readPurchaseReturns();
    all.push(result);
    this.savePurchaseReturns(all);
    return result;
  }

  async listPurchaseReturns(businessId: string): Promise<PurchaseReturn[]> {
    return this.readPurchaseReturns()
      .filter((r) => r.businessId === businessId)
      .sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  }

  async createSalesReturn(
    businessId: string,
    userId: string,
    input: {
      salesInvoiceId?: string | null;
      customerId?: string | null;
      returnNo: string;
      returnDate: string;
      reason?: string | null;
      total: number;
      notes?: string | null;
    },
    items: ReturnItemInput[]
  ): Promise<SalesReturn> {
    const result: SalesReturn = {
      id: `sreturn-${crypto.randomUUID()}`,
      businessId,
      salesInvoiceId: input.salesInvoiceId ?? null,
      customerId: input.customerId ?? null,
      returnNo: input.returnNo,
      returnDate: input.returnDate,
      reason: input.reason ?? null,
      total: input.total,
      notes: input.notes ?? null,
      items: items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId ?? null,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      createdAt: new Date().toISOString(),
    };
    const all = this.readSalesReturns();
    all.push(result);
    this.saveSalesReturns(all);
    return result;
  }

  async listSalesReturns(businessId: string): Promise<SalesReturn[]> {
    return this.readSalesReturns()
      .filter((r) => r.businessId === businessId)
      .sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  }

  async listSalesInvoicesForSearch(
    businessId: string,
    query: string
  ): Promise<Array<{ id: string; invoiceNo: string; customerName: string | null }>> {
    const [invoices, party] = await Promise.all([
      this.readSales(),
      new LocalPartyRepository().listCustomers(businessId),
    ]);
    const names = new Map(party.map((c) => [c.id, c.name]));
    return invoices
      .filter((i) => i.businessId === businessId && i.invoiceNo.toLowerCase().includes(query))
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        invoiceNo: i.invoiceNo,
        customerName: i.customerId ? (names.get(i.customerId) ?? null) : null,
      }));
  }

  async listPurchaseInvoicesForSearch(
    businessId: string,
    query: string
  ): Promise<Array<{ id: string; billNo: string; supplierName: string | null }>> {
    const [invoices, party] = await Promise.all([
      this.readPurchases(),
      new LocalPartyRepository().listSuppliers(businessId),
    ]);
    const names = new Map(party.map((s) => [s.id, s.name]));
    return invoices
      .filter((i) => i.businessId === businessId && i.billNo.toLowerCase().includes(query))
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        billNo: i.billNo,
        supplierName: i.supplierId ? (names.get(i.supplierId) ?? null) : null,
      }));
  }

  private readQuotations(): Quotation[] {
    return readStorage<Quotation[]>(QUOTATIONS_KEY, []);
  }
  private saveQuotations(quotations: Quotation[]): void {
    writeStorage(QUOTATIONS_KEY, quotations);
  }

  private quotationLineToModel(item: QuotationLineInput): QuotationLine {
    const gross = item.quantity * item.unitPrice;
    const taxable = item.taxableAmount ?? Math.max(0, gross - (item.discount ?? 0));
    const tax = item.taxAmount ?? (taxable * item.gstRate) / 100;
    return {
      productId: item.productId ?? null,
      name: item.name,
      description: item.description ?? null,
      sku: item.sku ?? null,
      hsn: item.hsn ?? null,
      quantity: item.quantity,
      unit: item.unit ?? null,
      unitPrice: item.unitPrice,
      gstRate: item.gstRate,
      discount: item.discount ?? 0,
      taxableAmount: taxable,
      taxAmount: tax,
      amount: item.amount ?? taxable + tax,
      gstSupplyType: item.gstSupplyType ? (item.gstSupplyType as QuotationLine["gstSupplyType"]) : null,
    };
  }

  async listQuotations(businessId: string): Promise<Quotation[]> {
    return this.readQuotations()
      .filter((item) => item.businessId === businessId)
      .sort((a, b) => b.quotationDate.localeCompare(a.quotationDate));
  }

  async getQuotation(businessId: string, quotationId: string): Promise<Quotation | null> {
    return this.readQuotations().find((item) => item.businessId === businessId && item.id === quotationId) ?? null;
  }

  async createQuotation(
    businessId: string,
    _userId: string,
    header: QuotationHeaderInput,
    items: QuotationLineInput[]
  ): Promise<Quotation> {
    const now = new Date().toISOString();
    const quotation: Quotation = {
      id: `qtn-${crypto.randomUUID()}`,
      businessId,
      quotationNo: header.quotationNo,
      customerId: header.customerId ?? null,
      partyName: header.partyName,
      partyGstin: header.partyGstin ?? null,
      partyPhone: header.partyPhone ?? null,
      partyEmail: header.partyEmail ?? null,
      quotationDate: header.quotationDate,
      validUntil: header.validUntil ?? null,
      status: header.status,
      format: header.format,
      templateId: header.templateId ?? null,
      title: header.title ?? null,
      intro: header.intro ?? null,
      scope: header.scope ?? null,
      timeline: header.timeline ?? null,
      assumptions: header.assumptions ?? null,
      termsAndConditions: header.termsAndConditions ?? null,
      notes: header.notes ?? null,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      intraState: header.intraState ?? true,
      placeOfSupplyState: header.placeOfSupplyState ?? null,
      gstRegistrationSnapshot: header.gstRegistrationSnapshot ?? null,
      convertedSalesInvoiceId: header.convertedSalesInvoiceId ?? null,
      items: items.map((item) => this.quotationLineToModel(item)),
      createdAt: now,
      updatedAt: now,
    };
    const all = this.readQuotations();
    all.push(quotation);
    this.saveQuotations(all);
    return quotation;
  }

  async updateQuotation(
    businessId: string,
    quotationId: string,
    header: QuotationHeaderInput,
    items: QuotationLineInput[]
  ): Promise<Quotation> {
    const all = this.readQuotations();
    const index = all.findIndex((item) => item.businessId === businessId && item.id === quotationId);
    if (index === -1) throw new Error("Quotation not found.");
    const now = new Date().toISOString();
    all[index] = {
      ...all[index],
      customerId: header.customerId ?? null,
      partyName: header.partyName,
      partyGstin: header.partyGstin ?? null,
      partyPhone: header.partyPhone ?? null,
      partyEmail: header.partyEmail ?? null,
      quotationDate: header.quotationDate,
      validUntil: header.validUntil ?? null,
      status: header.status,
      format: header.format,
      templateId: header.templateId ?? null,
      title: header.title ?? null,
      intro: header.intro ?? null,
      scope: header.scope ?? null,
      timeline: header.timeline ?? null,
      assumptions: header.assumptions ?? null,
      termsAndConditions: header.termsAndConditions ?? null,
      notes: header.notes ?? null,
      subtotal: header.subtotal,
      discount: header.discount,
      taxTotal: header.taxTotal,
      total: header.total,
      intraState: header.intraState ?? true,
      placeOfSupplyState: header.placeOfSupplyState ?? null,
      gstRegistrationSnapshot: header.gstRegistrationSnapshot ?? all[index].gstRegistrationSnapshot,
      convertedSalesInvoiceId: header.convertedSalesInvoiceId ?? all[index].convertedSalesInvoiceId,
      items: items.map((item) => this.quotationLineToModel(item)),
      updatedAt: now,
    };
    this.saveQuotations(all);
    return all[index];
  }

  async updateQuotationStatus(
    businessId: string,
    quotationId: string,
    status: QuotationStatus,
    extra?: { convertedSalesInvoiceId?: string | null }
  ): Promise<void> {
    const all = this.readQuotations();
    const index = all.findIndex((item) => item.businessId === businessId && item.id === quotationId);
    if (index === -1) throw new Error("Quotation not found.");
    all[index] = {
      ...all[index],
      status,
      convertedSalesInvoiceId:
        extra && "convertedSalesInvoiceId" in extra
          ? extra.convertedSalesInvoiceId ?? null
          : all[index].convertedSalesInvoiceId,
      updatedAt: new Date().toISOString(),
    };
    this.saveQuotations(all);
  }

  async deleteQuotation(businessId: string, quotationId: string): Promise<void> {
    this.saveQuotations(
      this.readQuotations().filter((item) => !(item.businessId === businessId && item.id === quotationId))
    );
  }
}
