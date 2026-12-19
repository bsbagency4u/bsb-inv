import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type {
  GstDocumentType,
  GstRegistrationType,
  LineItem,
  Payment,
  PaymentAllocation,
  PaymentMode,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseReturn,
  Quotation,
  QuotationFormat,
  QuotationLine,
  QuotationStatus,
  SalesInvoice,
  SalesInvoiceStatus,
  SalesReturn,
} from "@/types/domain";
import {
  normalizeGstDocumentType,
  normalizeGstRegistrationType,
  normalizeGstSupplyType,
} from "@/lib/gst";
import {
  mapPayment,
  mapPaymentAllocation,
  mapPaymentMode,
  mapPurchaseInvoice,
  mapPurchaseOrder,
  mapPurchaseReceipt,
  mapPurchaseReceiptItem,
  mapPurchaseReturn,
  mapPurchaseReturnItem,
  mapQuotation,
  mapQuotationItem,
  mapSalesInvoice,
  mapSalesReturn,
  mapSalesReturnItem,
} from "./mappers";
import { allocateReceivedQuantities, receivingStatusForItems } from "@/lib/purchase-receiving";
import { annotateDatabaseError } from "@/lib/errors";
import { isMissingColumnError, isMissingRelationError, omitColumns } from "@/lib/supabase/missing-column";

export interface LineItemInput {
  productId: string;
  variantId?: string | null;
  batchId?: string | null;
  quantity: number;
  purchaseScheme?: "normal" | "deal" | "free_qty";
  freeQuantity?: number;
  freeBaseQuantity?: number | null;
  totalReceivedQuantity?: number | null;
  effectiveLandingRate?: number | null;
  dealLabel?: string | null;
  unitPrice: number;
  gstRate: number;
  discount?: number;
  taxableAmount?: number;
  taxAmount?: number;
  amount?: number;
  saleUnit?: string | null;
  baseQuantity?: number | null;
  gstSupplyType?: string | null;
  hsn?: string | null;
  itcEligible?: boolean;
}

export interface GstDocumentSnapshot {
  gstDocumentType?: GstDocumentType;
  placeOfSupplyState?: string | null;
  gstRegistrationSnapshot?: GstRegistrationType | null;
  intraState?: boolean;
  reverseCharge?: boolean;
  itcEligible?: boolean;
  supplierGstin?: string | null;
}

export interface SalesHeaderInput {
  invoiceNo: string;
  customerId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  status: SalesInvoiceStatus;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  paidAmount: number;
  paymentMode?: string | null;
  notes?: string | null;
  gst?: GstDocumentSnapshot;
  partyNameSnapshot?: string | null;
  partyPhoneSnapshot?: string | null;
  partyAddressSnapshot?: string | null;
  partyGstinSnapshot?: string | null;
  partyRegistrationTypeSnapshot?: string | null;
  partyStateSnapshot?: string | null;
  placeOfSupplySnapshot?: string | null;
  recipientClassificationSnapshot?: string | null;
}

export interface PurchaseOrderHeaderInput {
  orderNo: string;
  supplierId?: string | null;
  warehouseId?: string | null;
  orderDate: string;
  expectedDate?: string | null;
  status: string;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  notes?: string | null;
}

export interface PurchaseInvoiceHeaderInput {
  billNo: string;
  supplierId?: string | null;
  purchaseOrderId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  status: string;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  paidAmount: number;
  notes?: string | null;
  gst?: GstDocumentSnapshot;
  partyNameSnapshot?: string | null;
  partyPhoneSnapshot?: string | null;
  partyAddressSnapshot?: string | null;
  partyGstinSnapshot?: string | null;
  partyRegistrationTypeSnapshot?: string | null;
  partyStateSnapshot?: string | null;
  placeOfSupplySnapshot?: string | null;
  recipientClassificationSnapshot?: string | null;
}

export interface PaymentAllocationInput {
  salesInvoiceId?: string | null;
  purchaseInvoiceId?: string | null;
  amount: number;
}

export interface PaymentInput {
  direction: "in" | "out";
  partyType: "customer" | "supplier";
  partyId?: string | null;
  salesInvoiceId?: string | null;
  purchaseInvoiceId?: string | null;
  amount: number;
  mode: string;
  reference?: string | null;
  paymentDate: string;
  notes?: string | null;
  documentNo?: string | null;
  status?: "posted" | "cancelled";
  allocations?: PaymentAllocationInput[];
}

export interface QuotationHeaderInput {
  quotationNo: string;
  customerId?: string | null;
  partyName: string;
  partyGstin?: string | null;
  partyPhone?: string | null;
  partyEmail?: string | null;
  quotationDate: string;
  validUntil?: string | null;
  status: QuotationStatus;
  format: QuotationFormat;
  templateId?: string | null;
  title?: string | null;
  intro?: string | null;
  scope?: string | null;
  timeline?: string | null;
  assumptions?: string | null;
  termsAndConditions?: string | null;
  notes?: string | null;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  intraState?: boolean;
  placeOfSupplyState?: string | null;
  gstRegistrationSnapshot?: GstRegistrationType | null;
  convertedSalesInvoiceId?: string | null;
}

export interface QuotationLineInput {
  productId?: string | null;
  name: string;
  description?: string | null;
  sku?: string | null;
  hsn?: string | null;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  gstRate: number;
  discount?: number;
  taxableAmount?: number;
  taxAmount?: number;
  amount?: number;
  gstSupplyType?: string | null;
}

export interface ReceiptItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  unitCost: number;
}

export interface ReturnItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  unitPrice: number;
  batchId?: string | null;
  freeQuantity?: number;
}

export interface TransactionRepository {
  listSalesInvoices(businessId: string): Promise<SalesInvoice[]>;
  getSalesInvoice(businessId: string, invoiceId: string): Promise<SalesInvoice | null>;
  createSalesInvoice(businessId: string, userId: string, header: SalesHeaderInput, items: LineItemInput[]): Promise<SalesInvoice>;
  updateSalesInvoice(businessId: string, invoiceId: string, header: SalesHeaderInput, items: LineItemInput[]): Promise<SalesInvoice>;
  updateSalesInvoiceStatus(businessId: string, invoiceId: string, status: SalesInvoiceStatus, paidAmount?: number): Promise<void>;
  deleteSalesInvoice(businessId: string, invoiceId: string): Promise<void>;
  listPurchaseOrders(businessId: string): Promise<PurchaseOrder[]>;
  getPurchaseOrder(businessId: string, orderId: string): Promise<PurchaseOrder | null>;
  createPurchaseOrder(businessId: string, userId: string, header: PurchaseOrderHeaderInput, items: LineItemInput[]): Promise<PurchaseOrder>;
  applyPurchaseReceiptQuantities(
    businessId: string,
    purchaseOrderId: string,
    items: Array<{ productId: string; quantity: number }>
  ): Promise<PurchaseOrder>;
  listPurchaseInvoices(businessId: string): Promise<PurchaseInvoice[]>;
  getPurchaseInvoice(businessId: string, invoiceId: string): Promise<PurchaseInvoice | null>;
  createPurchaseInvoice(businessId: string, userId: string, header: PurchaseInvoiceHeaderInput, items: LineItemInput[]): Promise<PurchaseInvoice>;
  updatePurchaseInvoice(businessId: string, invoiceId: string, header: PurchaseInvoiceHeaderInput, items: LineItemInput[]): Promise<PurchaseInvoice>;
  updatePurchaseInvoiceStatus(businessId: string, invoiceId: string, status: string, paidAmount?: number): Promise<void>;
  deletePurchaseInvoice(businessId: string, invoiceId: string): Promise<void>;
  listPayments(businessId: string): Promise<Payment[]>;
  getPayment(businessId: string, paymentId: string): Promise<Payment | null>;
  createPayment(businessId: string, userId: string, input: PaymentInput): Promise<Payment>;
  addPaymentAllocations?(
    businessId: string,
    paymentId: string,
    allocations: Array<{ salesInvoiceId?: string | null; purchaseInvoiceId?: string | null; amount: number }>
  ): Promise<Payment>;
  cancelPayment(businessId: string, userId: string, paymentId: string): Promise<Payment>;
  deletePaymentsForDocument(businessId: string, input: { salesInvoiceId?: string | null; purchaseInvoiceId?: string | null }): Promise<void>;
  cancelPaymentsForDocument(businessId: string, userId: string, input: { salesInvoiceId?: string | null; purchaseInvoiceId?: string | null }): Promise<void>;
  listPaymentModes(businessId: string): Promise<PaymentMode[]>;
  createPaymentMode(businessId: string, input: { code: string; name: string; sortOrder?: number }): Promise<PaymentMode>;
  updatePaymentMode(businessId: string, modeId: string, input: { name?: string; isActive?: boolean }): Promise<PaymentMode>;
  nextDocumentNumber(businessId: string, kind: string, prefix: string): Promise<string>;
  createPurchaseReceipt(businessId: string, userId: string, input: { purchaseOrderId?: string | null; warehouseId?: string | null; locationId?: string | null; receiptNo: string; receivedAt: string; notes?: string | null }, items: ReceiptItemInput[]): Promise<PurchaseReceipt>;
  listPurchaseReceipts(businessId: string): Promise<PurchaseReceipt[]>;
  createPurchaseReturn(businessId: string, userId: string, input: { purchaseInvoiceId?: string | null; supplierId?: string | null; returnNo: string; returnDate: string; reason?: string | null; total: number; notes?: string | null }, items: ReturnItemInput[]): Promise<PurchaseReturn>;
  listPurchaseReturns(businessId: string): Promise<PurchaseReturn[]>;
  createSalesReturn(businessId: string, userId: string, input: { salesInvoiceId?: string | null; customerId?: string | null; returnNo: string; returnDate: string; reason?: string | null; total: number; notes?: string | null }, items: ReturnItemInput[]): Promise<SalesReturn>;
  listSalesReturns(businessId: string): Promise<SalesReturn[]>;
  listSalesInvoicesForSearch(businessId: string, query: string): Promise<Array<{ id: string; invoiceNo: string; customerName: string | null }>>;
  listPurchaseInvoicesForSearch(businessId: string, query: string): Promise<Array<{ id: string; billNo: string; supplierName: string | null }>>;
  listQuotations(businessId: string): Promise<Quotation[]>;
  getQuotation(businessId: string, quotationId: string): Promise<Quotation | null>;
  createQuotation(businessId: string, userId: string, header: QuotationHeaderInput, items: QuotationLineInput[]): Promise<Quotation>;
  updateQuotation(businessId: string, quotationId: string, header: QuotationHeaderInput, items: QuotationLineInput[]): Promise<Quotation>;
  updateQuotationStatus(
    businessId: string,
    quotationId: string,
    status: QuotationStatus,
    extra?: { convertedSalesInvoiceId?: string | null }
  ): Promise<void>;
  deleteQuotation(businessId: string, quotationId: string): Promise<void>;
}

const GST_SNAPSHOT_COLUMNS = [
  "gst_document_type",
  "place_of_supply_state",
  "gst_registration_snapshot",
  "intra_state",
  "reverse_charge",
  "supplier_gstin",
  "itc_eligible",
  "party_name_snapshot",
  "party_phone_snapshot",
  "party_address_snapshot",
  "party_gstin_snapshot",
  "party_registration_type_snapshot",
  "party_state_snapshot",
  "place_of_supply_snapshot",
  "recipient_classification_snapshot",
] as const;

function partySnapshotColumns(header: SalesHeaderInput) {
  return {
    party_name_snapshot: header.partyNameSnapshot ?? null,
    party_phone_snapshot: header.partyPhoneSnapshot ?? null,
    party_address_snapshot: header.partyAddressSnapshot ?? null,
    party_gstin_snapshot: header.partyGstinSnapshot ?? null,
    party_registration_type_snapshot: header.partyRegistrationTypeSnapshot ?? null,
    party_state_snapshot: header.partyStateSnapshot ?? null,
    place_of_supply_snapshot: header.placeOfSupplySnapshot ?? header.gst?.placeOfSupplyState ?? null,
    recipient_classification_snapshot: header.recipientClassificationSnapshot ?? null,
  };
}

const GST_ITEM_COLUMNS = ["gst_supply_type", "hsn", "itc_eligible"] as const;
const PURCHASE_ITEM_TAX_COLUMNS = ["discount", "taxable_amount", "tax_amount"] as const;

function gstHeaderColumns(gst: GstDocumentSnapshot | undefined) {
  return {
    gst_document_type: normalizeGstDocumentType(gst?.gstDocumentType),
    place_of_supply_state: gst?.placeOfSupplyState ?? null,
    gst_registration_snapshot:
      gst?.gstRegistrationSnapshot == null
        ? null
        : normalizeGstRegistrationType(gst.gstRegistrationSnapshot),
    intra_state: gst?.intraState ?? true,
    reverse_charge: gst?.reverseCharge ?? false,
  };
}

const lineItemToSalesRow = (invoiceId: string, item: LineItemInput) => {
  const gross = item.quantity * item.unitPrice;
  const taxable = item.taxableAmount ?? Math.max(0, gross - (item.discount ?? 0));
  const tax = item.taxAmount ?? (taxable * item.gstRate) / 100;
  return {
    sales_invoice_id: invoiceId,
    product_id: item.productId,
    batch_id: item.batchId ?? null,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    gst_rate: item.gstRate,
    discount: item.discount ?? 0,
    taxable_amount: taxable,
    tax_amount: tax,
    amount: item.amount ?? taxable + tax,
    sale_unit: item.saleUnit ?? null,
    base_quantity: item.baseQuantity ?? item.quantity,
    gst_supply_type: item.gstSupplyType ?? null,
    hsn: item.hsn ?? null,
  };
};

const lineItemToPurchaseRow = (invoiceId: string, item: LineItemInput) => {
  const gross = item.quantity * item.unitPrice;
  const taxable = item.taxableAmount ?? Math.max(0, gross - (item.discount ?? 0));
  const tax = item.taxAmount ?? (taxable * item.gstRate) / 100;
  return {
    purchase_invoice_id: invoiceId,
    product_id: item.productId,
    batch_id: item.batchId ?? null,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    gst_rate: item.gstRate,
    discount: item.discount ?? 0,
    taxable_amount: taxable,
    tax_amount: tax,
    amount: item.amount ?? taxable + tax,
    sale_unit: item.saleUnit ?? null,
    base_quantity: item.baseQuantity ?? item.quantity,
    purchase_scheme: item.purchaseScheme ?? "normal",
    free_quantity: item.freeQuantity ?? 0,
    free_base_quantity: item.freeBaseQuantity ?? item.freeQuantity ?? 0,
    total_received_quantity:
      item.totalReceivedQuantity ?? item.quantity + (item.freeQuantity ?? 0),
    effective_landing_rate: item.effectiveLandingRate ?? null,
    deal_label: item.dealLabel ?? null,
    gst_supply_type: item.gstSupplyType ?? null,
    hsn: item.hsn ?? null,
    itc_eligible: item.itcEligible ?? false,
  };
};

const PURCHASE_DEAL_COLUMNS = [
  "purchase_scheme",
  "free_quantity",
  "free_base_quantity",
  "total_received_quantity",
  "effective_landing_rate",
  "deal_label",
];

const lineItemToOrderRow = (orderId: string, item: LineItemInput) => ({
  purchase_order_id: orderId,
  product_id: item.productId,
  quantity: item.quantity,
  unit_price: item.unitPrice,
  gst_rate: item.gstRate,
  amount: item.quantity * item.unitPrice,
  received_quantity: 0,
});

export class SupabaseTransactionRepository implements TransactionRepository {
  constructor(private client: SupabaseClient<Database>) {}

  private async fetchSalesItems(invoiceId: string) {
    const { data, error } = await this.client
      .from("sales_invoice_items")
      .select("*")
      .eq("sales_invoice_id", invoiceId);
    if (error) throw error;
    return (data ?? []).map((row) => ({
      productId: row.product_id ?? "",
      variantId: null,
      batchId: row.batch_id ?? null,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      gstRate: row.gst_rate,
      discount: row.discount,
      taxableAmount: row.taxable_amount,
      taxAmount: row.tax_amount,
      amount: row.amount,
      saleUnit: row.sale_unit ?? null,
      baseQuantity: row.base_quantity ?? row.quantity,
      gstSupplyType: row.gst_supply_type ? normalizeGstSupplyType(row.gst_supply_type) : null,
      hsn: row.hsn ?? null,
    }));
  }

  async listSalesInvoices(businessId: string): Promise<SalesInvoice[]> {
    const { data, error } = await this.client
      .from("sales_invoices")
      .select("*")
      .eq("business_id", businessId)
      .order("invoice_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const invoices: SalesInvoice[] = [];
    for (const row of rows) {
      invoices.push({ ...mapSalesInvoice(row), items: await this.fetchSalesItems(row.id) });
    }
    return invoices;
  }

  async getSalesInvoice(businessId: string, invoiceId: string): Promise<SalesInvoice | null> {
    const { data, error } = await this.client
      .from("sales_invoices")
      .select("*")
      .eq("business_id", businessId)
      .eq("id", invoiceId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { ...mapSalesInvoice(data), items: await this.fetchSalesItems(data.id) };
  }

  async createSalesInvoice(
    businessId: string,
    userId: string,
    header: SalesHeaderInput,
    items: LineItemInput[]
  ): Promise<SalesInvoice> {
    const payload = {
      business_id: businessId,
      invoice_no: header.invoiceNo,
      customer_id: header.customerId ?? null,
      invoice_date: header.invoiceDate,
      due_date: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      tax_total: header.taxTotal,
      total: header.total,
      paid_amount: header.paidAmount,
      payment_mode: header.paymentMode ?? null,
      notes: header.notes ?? null,
      created_by: userId,
      ...gstHeaderColumns(header.gst),
      ...partySnapshotColumns(header),
    };
    let data;
    {
      const first = await this.client.from("sales_invoices").insert(payload).select().single();
      if (!first.error) {
        data = first.data;
      } else if (isMissingColumnError(first.error)) {
        const fallback = await this.client
          .from("sales_invoices")
          .insert(omitColumns(payload, GST_SNAPSHOT_COLUMNS))
          .select()
          .single();
        if (fallback.error) throw fallback.error;
        data = fallback.data;
      } else {
        throw first.error;
      }
    }

    if (items.length > 0) {
      const rows = items.map((item) => lineItemToSalesRow(data.id, item));
      const first = await this.client.from("sales_invoice_items").insert(rows);
      if (first.error) {
        if (!isMissingColumnError(first.error)) throw first.error;
        const fallback = await this.client
          .from("sales_invoice_items")
          .insert(rows.map((row) => omitColumns(row, GST_ITEM_COLUMNS)));
        if (fallback.error) throw fallback.error;
      }
    }

    return { ...mapSalesInvoice(data), items: await this.fetchSalesItems(data.id) };
  }

  async updateSalesInvoice(
    businessId: string,
    invoiceId: string,
    header: SalesHeaderInput,
    items: LineItemInput[]
  ): Promise<SalesInvoice> {
    const payload = {
      customer_id: header.customerId ?? null,
      invoice_date: header.invoiceDate,
      due_date: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      tax_total: header.taxTotal,
      total: header.total,
      paid_amount: header.paidAmount,
      payment_mode: header.paymentMode ?? null,
      notes: header.notes ?? null,
      ...gstHeaderColumns(header.gst),
      ...partySnapshotColumns(header),
    };
    let data;
    {
      const first = await this.client
        .from("sales_invoices")
        .update(payload)
        .eq("business_id", businessId)
        .eq("id", invoiceId)
        .select()
        .single();
      if (!first.error) {
        data = first.data;
      } else if (isMissingColumnError(first.error)) {
        const fallback = await this.client
          .from("sales_invoices")
          .update(omitColumns(payload, GST_SNAPSHOT_COLUMNS))
          .eq("business_id", businessId)
          .eq("id", invoiceId)
          .select()
          .single();
        if (fallback.error) throw fallback.error;
        data = fallback.data;
      } else {
        throw first.error;
      }
    }

    const { error: deleteError } = await this.client
      .from("sales_invoice_items")
      .delete()
      .eq("sales_invoice_id", invoiceId);
    if (deleteError) throw deleteError;

    if (items.length > 0) {
      const rows = items.map((item) => lineItemToSalesRow(invoiceId, item));
      const first = await this.client.from("sales_invoice_items").insert(rows);
      if (first.error) {
        if (!isMissingColumnError(first.error)) throw first.error;
        const fallback = await this.client
          .from("sales_invoice_items")
          .insert(rows.map((row) => omitColumns(row, GST_ITEM_COLUMNS)));
        if (fallback.error) throw fallback.error;
      }
    }

    return { ...mapSalesInvoice(data), items: await this.fetchSalesItems(invoiceId) };
  }

  async updateSalesInvoiceStatus(
    businessId: string,
    invoiceId: string,
    status: SalesInvoiceStatus,
    paidAmount?: number
  ): Promise<void> {
    const patch: { status: SalesInvoiceStatus; paid_amount?: number } = { status };
    if (paidAmount != null) patch.paid_amount = paidAmount;
    const { error } = await this.client
      .from("sales_invoices")
      .update(patch)
      .eq("business_id", businessId)
      .eq("id", invoiceId);
    if (error) throw error;
  }

  async deleteSalesInvoice(businessId: string, invoiceId: string): Promise<void> {
    const { error } = await this.client
      .from("sales_invoices")
      .delete()
      .eq("business_id", businessId)
      .eq("id", invoiceId);
    if (error) throw error;
  }

  private async fetchOrderItems(orderId: string): Promise<LineItem[]> {
    const { data, error } = await this.client
      .from("purchase_order_items")
      .select("*")
      .eq("purchase_order_id", orderId);
    if (error) throw error;
    return (data ?? []).map((row) => ({
      productId: row.product_id ?? "",
      quantity: row.quantity,
      unitPrice: row.unit_price,
      gstRate: row.gst_rate,
      discount: 0,
      taxableAmount: row.quantity * row.unit_price,
      taxAmount: row.quantity * row.unit_price * (row.gst_rate / 100),
      amount: row.amount,
      receivedQuantity: row.received_quantity ?? 0,
    }));
  }

  async listPurchaseOrders(businessId: string): Promise<PurchaseOrder[]> {
    const { data, error } = await this.client
      .from("purchase_orders")
      .select("*")
      .eq("business_id", businessId)
      .order("order_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const orders: PurchaseOrder[] = [];
    for (const row of rows) {
      orders.push({ ...mapPurchaseOrder(row), items: await this.fetchOrderItems(row.id) });
    }
    return orders;
  }

  async createPurchaseOrder(
    businessId: string,
    userId: string,
    header: PurchaseOrderHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseOrder> {
    const { data, error } = await this.client
      .from("purchase_orders")
      .insert({
        business_id: businessId,
        order_no: header.orderNo,
        supplier_id: header.supplierId ?? null,
        warehouse_id: header.warehouseId ?? null,
        order_date: header.orderDate,
        expected_date: header.expectedDate ?? null,
        status: header.status,
        subtotal: header.subtotal,
        discount: header.discount,
        tax_total: header.taxTotal,
        total: header.total,
        notes: header.notes ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;

    if (items.length > 0) {
      const { error: itemError } = await this.client
        .from("purchase_order_items")
        .insert(items.map((item) => lineItemToOrderRow(data.id, item)));
      if (itemError) throw itemError;
    }

    return { ...mapPurchaseOrder(data), items: await this.fetchOrderItems(data.id) };
  }

  async getPurchaseOrder(businessId: string, orderId: string): Promise<PurchaseOrder | null> {
    const { data, error } = await this.client
      .from("purchase_orders")
      .select("*")
      .eq("business_id", businessId)
      .eq("id", orderId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { ...mapPurchaseOrder(data), items: await this.fetchOrderItems(data.id) };
  }

  async applyPurchaseReceiptQuantities(
    businessId: string,
    purchaseOrderId: string,
    items: Array<{ productId: string; quantity: number }>
  ): Promise<PurchaseOrder> {
    const { data: rows, error: fetchError } = await this.client
      .from("purchase_order_items")
      .select("*")
      .eq("purchase_order_id", purchaseOrderId);
    if (fetchError) throw fetchError;
    const allocated = allocateReceivedQuantities(
      (rows ?? []).map((row) => ({
        id: row.id,
        productId: row.product_id ?? "",
        quantity: row.quantity,
        receivedQuantity: row.received_quantity ?? 0,
      })),
      items
    );
    for (const line of allocated) {
      const { error: updateError } = await this.client
        .from("purchase_order_items")
        .update({ received_quantity: line.receivedQuantity })
        .eq("id", line.id);
      if (updateError) throw updateError;
    }
    const order = await this.getPurchaseOrder(businessId, purchaseOrderId);
    if (!order) throw new Error("Purchase order not found.");
    const status = receivingStatusForItems(order.items);
    const { error: statusError } = await this.client
      .from("purchase_orders")
      .update({ status })
      .eq("business_id", businessId)
      .eq("id", purchaseOrderId);
    if (statusError) throw statusError;
    return { ...order, status };
  }

  private mapPurchaseItemRow(row: {
    product_id: string | null;
    batch_id?: string | null;
    quantity: number;
    purchase_scheme?: string | null;
    free_quantity?: number | null;
    free_base_quantity?: number | null;
    total_received_quantity?: number | null;
    effective_landing_rate?: number | null;
    deal_label?: string | null;
    unit_price: number;
    gst_rate: number;
    discount?: number | null;
    taxable_amount?: number | null;
    tax_amount?: number | null;
    amount: number;
    sale_unit?: string | null;
    base_quantity?: number | null;
    gst_supply_type?: string | null;
    hsn?: string | null;
  }): LineItem {
    return {
      productId: row.product_id ?? "",
      variantId: null,
      batchId: row.batch_id ?? null,
      quantity: row.quantity,
      purchaseScheme:
        row.purchase_scheme === "deal" || row.purchase_scheme === "free_qty"
          ? row.purchase_scheme
          : "normal",
      freeQuantity: row.free_quantity ?? 0,
      freeBaseQuantity: row.free_base_quantity ?? row.free_quantity ?? 0,
      totalReceivedQuantity:
        row.total_received_quantity ?? row.quantity + (row.free_quantity ?? 0),
      effectiveLandingRate: row.effective_landing_rate ?? null,
      dealLabel: row.deal_label ?? null,
      unitPrice: row.unit_price,
      gstRate: row.gst_rate,
      discount: row.discount ?? 0,
      taxableAmount: row.taxable_amount ?? row.quantity * row.unit_price,
      taxAmount: row.tax_amount ?? row.quantity * row.unit_price * (row.gst_rate / 100),
      amount: row.amount,
      saleUnit: row.sale_unit ?? null,
      baseQuantity: row.base_quantity ?? row.quantity,
      gstSupplyType: row.gst_supply_type ? normalizeGstSupplyType(row.gst_supply_type) : null,
      hsn: row.hsn ?? null,
    };
  }

  private async fetchPurchaseItems(invoiceId: string): Promise<LineItem[]> {
    const { data, error } = await this.client
      .from("purchase_invoice_items")
      .select("*")
      .eq("purchase_invoice_id", invoiceId);
    if (error) throw error;
    return (data ?? []).map((row) => this.mapPurchaseItemRow(row));
  }

  async listPurchaseInvoices(businessId: string): Promise<PurchaseInvoice[]> {
    const { data, error } = await this.client
      .from("purchase_invoices")
      .select("*")
      .eq("business_id", businessId)
      .order("invoice_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    if (rows.length === 0) return [];
    const invoiceIds = rows.map((row) => row.id);
    const { data: itemRows, error: itemsError } = await this.client
      .from("purchase_invoice_items")
      .select("*")
      .in("purchase_invoice_id", invoiceIds);
    if (itemsError) throw itemsError;
    const itemsByInvoice = new Map<string, LineItem[]>();
    for (const itemRow of itemRows ?? []) {
      const list = itemsByInvoice.get(itemRow.purchase_invoice_id) ?? [];
      list.push(this.mapPurchaseItemRow(itemRow));
      itemsByInvoice.set(itemRow.purchase_invoice_id, list);
    }
    return rows.map((row) => ({
      ...mapPurchaseInvoice(row),
      items: itemsByInvoice.get(row.id) ?? [],
    }));
  }

  async createPurchaseInvoice(
    businessId: string,
    userId: string,
    header: PurchaseInvoiceHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseInvoice> {
    const payload = {
      business_id: businessId,
      bill_no: header.billNo,
      supplier_id: header.supplierId ?? null,
      purchase_order_id: header.purchaseOrderId ?? null,
      invoice_date: header.invoiceDate,
      due_date: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      tax_total: header.taxTotal,
      total: header.total,
      paid_amount: header.paidAmount,
      notes: header.notes ?? null,
      created_by: userId,
      ...gstHeaderColumns(header.gst),
      supplier_gstin: header.gst?.supplierGstin ?? null,
      itc_eligible: header.gst?.itcEligible ?? false,
    };
    let data;
    {
      const first = await this.client.from("purchase_invoices").insert(payload).select().single();
      if (!first.error) {
        data = first.data;
      } else if (isMissingColumnError(first.error)) {
        const fallback = await this.client
          .from("purchase_invoices")
          .insert(omitColumns(payload, GST_SNAPSHOT_COLUMNS))
          .select()
          .single();
        if (fallback.error) throw annotateDatabaseError(fallback.error, "purchase_invoices", "insert");
        data = fallback.data;
      } else {
        throw annotateDatabaseError(first.error, "purchase_invoices", "insert");
      }
    }

    if (items.length > 0) {
      const rows = items.map((item) => lineItemToPurchaseRow(data.id, item));
      const first = await this.client.from("purchase_invoice_items").insert(rows);
      if (first.error) {
        if (!isMissingColumnError(first.error)) {
          throw annotateDatabaseError(first.error, "purchase_invoice_items", "insert");
        }
        const fallback = await this.client
          .from("purchase_invoice_items")
          .insert(
            rows.map((row) =>
              omitColumns(row, [
                ...GST_ITEM_COLUMNS,
                ...PURCHASE_ITEM_TAX_COLUMNS,
                ...PURCHASE_DEAL_COLUMNS,
                "sale_unit",
                "base_quantity",
              ])
            )
          );
        if (fallback.error) throw annotateDatabaseError(fallback.error, "purchase_invoice_items", "insert");
      }
    }

    return { ...mapPurchaseInvoice(data), items: await this.fetchPurchaseItems(data.id) };
  }

  async updatePurchaseInvoice(
    businessId: string,
    invoiceId: string,
    header: PurchaseInvoiceHeaderInput,
    items: LineItemInput[]
  ): Promise<PurchaseInvoice> {
    const payload = {
      supplier_id: header.supplierId ?? null,
      purchase_order_id: header.purchaseOrderId ?? null,
      invoice_date: header.invoiceDate,
      due_date: header.dueDate ?? null,
      status: header.status,
      subtotal: header.subtotal,
      discount: header.discount,
      tax_total: header.taxTotal,
      total: header.total,
      paid_amount: header.paidAmount,
      notes: header.notes ?? null,
      ...gstHeaderColumns(header.gst),
      supplier_gstin: header.gst?.supplierGstin ?? null,
      itc_eligible: header.gst?.itcEligible ?? false,
    };
    let data;
    {
      const first = await this.client
        .from("purchase_invoices")
        .update(payload)
        .eq("business_id", businessId)
        .eq("id", invoiceId)
        .select()
        .single();
      if (!first.error) {
        data = first.data;
      } else if (isMissingColumnError(first.error)) {
        const fallback = await this.client
          .from("purchase_invoices")
          .update(omitColumns(payload, GST_SNAPSHOT_COLUMNS))
          .eq("business_id", businessId)
          .eq("id", invoiceId)
          .select()
          .single();
        if (fallback.error) throw annotateDatabaseError(fallback.error, "purchase_invoices", "update");
        data = fallback.data;
      } else {
        throw annotateDatabaseError(first.error, "purchase_invoices", "update");
      }
    }

    const { error: deleteError } = await this.client
      .from("purchase_invoice_items")
      .delete()
      .eq("purchase_invoice_id", invoiceId);
    if (deleteError) throw annotateDatabaseError(deleteError, "purchase_invoice_items", "delete");

    if (items.length > 0) {
      const rows = items.map((item) => lineItemToPurchaseRow(invoiceId, item));
      const first = await this.client.from("purchase_invoice_items").insert(rows);
      if (first.error) {
        if (!isMissingColumnError(first.error)) {
          throw annotateDatabaseError(first.error, "purchase_invoice_items", "insert");
        }
        const fallback = await this.client
          .from("purchase_invoice_items")
          .insert(
            rows.map((row) =>
              omitColumns(row, [
                ...GST_ITEM_COLUMNS,
                ...PURCHASE_ITEM_TAX_COLUMNS,
                ...PURCHASE_DEAL_COLUMNS,
                "sale_unit",
                "base_quantity",
              ])
            )
          );
        if (fallback.error) throw annotateDatabaseError(fallback.error, "purchase_invoice_items", "insert");
      }
    }

    return { ...mapPurchaseInvoice(data), items: await this.fetchPurchaseItems(invoiceId) };
  }

  private async listAllocations(businessId: string, paymentIds: string[]): Promise<PaymentAllocation[]> {
    if (paymentIds.length === 0) return [];
    const { data, error } = await this.client
      .from("payment_allocations")
      .select("*")
      .eq("business_id", businessId)
      .in("payment_id", paymentIds);
    if (error) {
      if (isMissingRelationError(error)) return [];
      throw error;
    }
    return (data ?? []).map(mapPaymentAllocation);
  }

  private attachAllocations(payments: Payment[], allocations: PaymentAllocation[]): Payment[] {
    const byPayment = new Map<string, PaymentAllocation[]>();
    for (const row of allocations) {
      const list = byPayment.get(row.paymentId) ?? [];
      list.push(row);
      byPayment.set(row.paymentId, list);
    }
    return payments.map((payment) => ({
      ...payment,
      allocations: byPayment.get(payment.id) ?? payment.allocations ?? [],
    }));
  }

  async listPayments(businessId: string): Promise<Payment[]> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("business_id", businessId)
      .order("payment_date", { ascending: false });
    if (error) throw error;
    const payments = (data ?? []).map((row) => mapPayment(row));
    const allocations = await this.listAllocations(businessId, payments.map((payment) => payment.id));
    return this.attachAllocations(payments, allocations);
  }

  async getPayment(businessId: string, paymentId: string): Promise<Payment | null> {
    const { data, error } = await this.client
      .from("payments")
      .select("*")
      .eq("business_id", businessId)
      .eq("id", paymentId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const payment = mapPayment(data);
    const allocations = await this.listAllocations(businessId, [payment.id]);
    return this.attachAllocations([payment], allocations)[0] ?? payment;
  }

  private allocationRows(businessId: string, paymentId: string, input: PaymentInput) {
    const rows = (input.allocations ?? []).filter((row) => row.amount > 0);
    if (rows.length > 0) {
      return rows.map((row) => ({
        business_id: businessId,
        payment_id: paymentId,
        sales_invoice_id: row.salesInvoiceId ?? null,
        purchase_invoice_id: row.purchaseInvoiceId ?? null,
        amount: row.amount,
      }));
    }
    if (input.salesInvoiceId) {
      return [{
        business_id: businessId,
        payment_id: paymentId,
        sales_invoice_id: input.salesInvoiceId,
        purchase_invoice_id: null,
        amount: input.amount,
      }];
    }
    if (input.purchaseInvoiceId) {
      return [{
        business_id: businessId,
        payment_id: paymentId,
        sales_invoice_id: null,
        purchase_invoice_id: input.purchaseInvoiceId,
        amount: input.amount,
      }];
    }
    return [];
  }

  async createPayment(
    businessId: string,
    userId: string,
    input: PaymentInput
  ): Promise<Payment> {
    const payload = {
      business_id: businessId,
      document_no: input.documentNo ?? null,
      direction: input.direction,
      party_type: input.partyType,
      party_id: input.partyId ?? null,
      sales_invoice_id: input.salesInvoiceId ?? null,
      purchase_invoice_id: input.purchaseInvoiceId ?? null,
      amount: input.amount,
      mode: input.mode,
      reference: input.reference ?? null,
      payment_date: input.paymentDate,
      notes: input.notes ?? null,
      status: input.status ?? "posted",
      created_by: userId,
    };
    let data;
    let error;
    ({ data, error } = await this.client.from("payments").insert(payload).select().single());
    if (error && isMissingColumnError(error)) {
      ({ data, error } = await this.client
        .from("payments")
        .insert(omitColumns(payload, ["document_no", "status"]))
        .select()
        .single());
    }
    if (error || !data) throw error ?? new Error("Payment was not created.");
    const allocationRows = this.allocationRows(businessId, data.id, input);
    if (allocationRows.length > 0) {
      const { error: allocError } = await this.client.from("payment_allocations").insert(allocationRows);
      if (allocError && !isMissingRelationError(allocError)) throw allocError;
    }
    const allocations = await this.listAllocations(businessId, [data.id]);
    return mapPayment(data, allocations);
  }

  async addPaymentAllocations(
    businessId: string,
    paymentId: string,
    allocations: Array<{ salesInvoiceId?: string | null; purchaseInvoiceId?: string | null; amount: number }>
  ): Promise<Payment> {
    const rows = allocations
      .filter((a) => a.amount > 0 && (a.salesInvoiceId || a.purchaseInvoiceId))
      .map((a) => ({
        business_id: businessId,
        payment_id: paymentId,
        sales_invoice_id: a.salesInvoiceId ?? null,
        purchase_invoice_id: a.purchaseInvoiceId ?? null,
        amount: a.amount,
      }));
    if (rows.length > 0) {
      const { error } = await this.client.from("payment_allocations").insert(rows);
      if (error && !isMissingRelationError(error)) throw error;
    }
    const updated = await this.getPayment(businessId, paymentId);
    if (!updated) throw new Error("Payment not found.");
    return updated;
  }

  async cancelPayment(businessId: string, userId: string, paymentId: string): Promise<Payment> {
    const existing = await this.getPayment(businessId, paymentId);
    if (!existing) throw new Error("Payment not found.");
    if (existing.status === "cancelled") return existing;
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from("payments")
      .update({ status: "cancelled", cancelled_at: now, cancelled_by: userId })
      .eq("business_id", businessId)
      .eq("id", paymentId)
      .select()
      .single();
    if (error) {
      if (isMissingColumnError(error)) {
        return { ...existing, status: "cancelled", cancelledAt: now, cancelledBy: userId };
      }
      throw error;
    }
    return mapPayment(data, existing.allocations ?? []);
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
    const payments = await this.listPayments(businessId);
    const matches = payments.filter((payment) => {
      if (payment.status === "cancelled") return false;
      if (input.salesInvoiceId) {
        return payment.salesInvoiceId === input.salesInvoiceId
          || (payment.allocations ?? []).some((row) => row.salesInvoiceId === input.salesInvoiceId);
      }
      if (input.purchaseInvoiceId) {
        return payment.purchaseInvoiceId === input.purchaseInvoiceId
          || (payment.allocations ?? []).some((row) => row.purchaseInvoiceId === input.purchaseInvoiceId);
      }
      return false;
    });
    for (const payment of matches) {
      await this.cancelPayment(businessId, userId, payment.id);
    }
  }

  async listPaymentModes(businessId: string): Promise<PaymentMode[]> {
    const { data, error } = await this.client
      .from("payment_modes")
      .select("*")
      .eq("business_id", businessId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapPaymentMode);
  }

  async createPaymentMode(
    businessId: string,
    input: { code: string; name: string; sortOrder?: number }
  ): Promise<PaymentMode> {
    const { data, error } = await this.client
      .from("payment_modes")
      .insert({
        business_id: businessId,
        code: input.code,
        name: input.name,
        sort_order: input.sortOrder ?? 0,
      })
      .select()
      .single();
    if (error) throw error;
    return mapPaymentMode(data);
  }

  async updatePaymentMode(
    businessId: string,
    modeId: string,
    input: { name?: string; isActive?: boolean }
  ): Promise<PaymentMode> {
    const { data, error } = await this.client
      .from("payment_modes")
      .update({ name: input.name, is_active: input.isActive })
      .eq("business_id", businessId)
      .eq("id", modeId)
      .select()
      .single();
    if (error) throw error;
    return mapPaymentMode(data);
  }

  async nextDocumentNumber(businessId: string, kind: string, prefix: string): Promise<string> {
    const { data, error } = await this.client.rpc("next_document_number", {
      p_business: businessId,
      p_kind: kind,
      p_prefix: prefix,
    });
    if (error) throw error;
    return data as string;
  }

  private async fetchReceiptItems(receiptId: string): Promise<PurchaseReceipt["items"]> {
    const { data, error } = await this.client
      .from("purchase_receipt_items")
      .select("*")
      .eq("receipt_id", receiptId);
    if (error) throw error;
    return (data ?? []).map(mapPurchaseReceiptItem);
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
    const { data, error } = await this.client
      .from("purchase_receipts")
      .insert({
        business_id: businessId,
        purchase_order_id: input.purchaseOrderId ?? null,
        warehouse_id: input.warehouseId ?? null,
        location_id: input.locationId ?? null,
        receipt_no: input.receiptNo,
        received_at: input.receivedAt,
        notes: input.notes ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;

    if (items.length > 0) {
      const { error: itemError } = await this.client.from("purchase_receipt_items").insert(
        items.map((item) => ({
          receipt_id: data.id,
          product_id: item.productId,
          variant_id: item.variantId ?? null,
          quantity: item.quantity,
          unit_cost: item.unitCost,
        }))
      );
      if (itemError) throw itemError;
    }

    return { ...mapPurchaseReceipt(data), items: await this.fetchReceiptItems(data.id) };
  }

  async listPurchaseReceipts(businessId: string): Promise<PurchaseReceipt[]> {
    const { data, error } = await this.client
      .from("purchase_receipts")
      .select("*")
      .eq("business_id", businessId)
      .order("received_at", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const receipts: PurchaseReceipt[] = [];
    for (const row of rows) {
      receipts.push({ ...mapPurchaseReceipt(row), items: await this.fetchReceiptItems(row.id) });
    }
    return receipts;
  }

  private async fetchPurchaseReturnItems(returnId: string): Promise<PurchaseReturn["items"]> {
    const { data, error } = await this.client
      .from("purchase_return_items")
      .select("*")
      .eq("return_id", returnId);
    if (error) throw error;
    return (data ?? []).map(mapPurchaseReturnItem);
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
    const { data, error } = await this.client
      .from("purchase_returns")
      .insert({
        business_id: businessId,
        purchase_invoice_id: input.purchaseInvoiceId ?? null,
        supplier_id: input.supplierId ?? null,
        return_no: input.returnNo,
        return_date: input.returnDate,
        reason: input.reason ?? null,
        total: input.total,
        notes: input.notes ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;

    if (items.length > 0) {
      const rows = items.map((item) => ({
        return_id: data.id,
        product_id: item.productId,
        variant_id: item.variantId ?? null,
        batch_id: item.batchId ?? null,
        quantity: item.quantity,
        free_quantity: item.freeQuantity ?? 0,
        unit_cost: item.unitPrice,
      }));
      const first = await this.client.from("purchase_return_items").insert(rows);
      if (first.error) {
        if (!isMissingColumnError(first.error)) throw first.error;
        const fallback = await this.client
          .from("purchase_return_items")
          .insert(rows.map((row) => omitColumns(row, ["batch_id", "free_quantity"])));
        if (fallback.error) throw fallback.error;
      }
    }

    return { ...mapPurchaseReturn(data), items: await this.fetchPurchaseReturnItems(data.id) };
  }

  async listPurchaseReturns(businessId: string): Promise<PurchaseReturn[]> {
    const { data, error } = await this.client
      .from("purchase_returns")
      .select("*")
      .eq("business_id", businessId)
      .order("return_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const returns: PurchaseReturn[] = [];
    for (const row of rows) {
      returns.push({ ...mapPurchaseReturn(row), items: await this.fetchPurchaseReturnItems(row.id) });
    }
    return returns;
  }

  private async fetchSalesReturnItems(returnId: string): Promise<SalesReturn["items"]> {
    const { data, error } = await this.client
      .from("sales_return_items")
      .select("*")
      .eq("return_id", returnId);
    if (error) throw error;
    return (data ?? []).map(mapSalesReturnItem);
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
    const { data, error } = await this.client
      .from("sales_returns")
      .insert({
        business_id: businessId,
        sales_invoice_id: input.salesInvoiceId ?? null,
        customer_id: input.customerId ?? null,
        return_no: input.returnNo,
        return_date: input.returnDate,
        reason: input.reason ?? null,
        total: input.total,
        notes: input.notes ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw error;

    if (items.length > 0) {
      const { error: itemError } = await this.client.from("sales_return_items").insert(
        items.map((item) => ({
          return_id: data.id,
          product_id: item.productId,
          variant_id: item.variantId ?? null,
          quantity: item.quantity,
          unit_price: item.unitPrice,
        }))
      );
      if (itemError) throw itemError;
    }

    return { ...mapSalesReturn(data), items: await this.fetchSalesReturnItems(data.id) };
  }

  async listSalesReturns(businessId: string): Promise<SalesReturn[]> {
    const { data, error } = await this.client
      .from("sales_returns")
      .select("*")
      .eq("business_id", businessId)
      .order("return_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const returns: SalesReturn[] = [];
    for (const row of rows) {
      returns.push({ ...mapSalesReturn(row), items: await this.fetchSalesReturnItems(row.id) });
    }
    return returns;
  }

  async getPurchaseInvoice(businessId: string, invoiceId: string): Promise<PurchaseInvoice | null> {
    const { data, error } = await this.client
      .from("purchase_invoices")
      .select("*")
      .eq("business_id", businessId)
      .eq("id", invoiceId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { ...mapPurchaseInvoice(data), items: await this.fetchPurchaseItems(data.id) };
  }

  async updatePurchaseInvoiceStatus(
    businessId: string,
    invoiceId: string,
    status: string,
    paidAmount?: number
  ): Promise<void> {
    const patch: { status: string; paid_amount?: number } = { status };
    if (paidAmount != null) patch.paid_amount = paidAmount;
    const { error } = await this.client
      .from("purchase_invoices")
      .update(patch)
      .eq("business_id", businessId)
      .eq("id", invoiceId);
    if (error) throw error;
  }

  async deletePurchaseInvoice(businessId: string, invoiceId: string): Promise<void> {
    const { error } = await this.client
      .from("purchase_invoices")
      .delete()
      .eq("business_id", businessId)
      .eq("id", invoiceId);
    if (error) throw error;
  }

  async listSalesInvoicesForSearch(
    businessId: string,
    query: string
  ): Promise<Array<{ id: string; invoiceNo: string; customerName: string | null }>> {
    const [invoices, customers] = await Promise.all([
      this.listSalesInvoices(businessId),
      this.client.from("customers").select("id, name").eq("business_id", businessId),
    ]);
    const customerNames = new Map((customers.data ?? []).map((c) => [c.id, c.name]));
    return invoices
      .filter((i) => i.invoiceNo.toLowerCase().includes(query))
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        invoiceNo: i.invoiceNo,
        customerName: i.customerId ? (customerNames.get(i.customerId) ?? null) : null,
      }));
  }

  async listPurchaseInvoicesForSearch(
    businessId: string,
    query: string
  ): Promise<Array<{ id: string; billNo: string; supplierName: string | null }>> {
    const [invoices, suppliers] = await Promise.all([
      this.listPurchaseInvoices(businessId),
      this.client.from("suppliers").select("id, name").eq("business_id", businessId),
    ]);
    const supplierNames = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));
    return invoices
      .filter((i) => i.billNo.toLowerCase().includes(query))
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        billNo: i.billNo,
        supplierName: i.supplierId ? (supplierNames.get(i.supplierId) ?? null) : null,
      }));
  }

  private async fetchQuotationItems(quotationId: string): Promise<QuotationLine[]> {
    const { data, error } = await this.client
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", quotationId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapQuotationItem);
  }

  async listQuotations(businessId: string): Promise<Quotation[]> {
    const { data, error } = await this.client
      .from("quotations")
      .select("*")
      .eq("business_id", businessId)
      .order("quotation_date", { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const quotations: Quotation[] = [];
    for (const row of rows) {
      quotations.push({ ...mapQuotation(row), items: await this.fetchQuotationItems(row.id) });
    }
    return quotations;
  }

  async getQuotation(businessId: string, quotationId: string): Promise<Quotation | null> {
    const { data, error } = await this.client
      .from("quotations")
      .select("*")
      .eq("business_id", businessId)
      .eq("id", quotationId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { ...mapQuotation(data), items: await this.fetchQuotationItems(data.id) };
  }

  async createQuotation(
    businessId: string,
    userId: string,
    header: QuotationHeaderInput,
    items: QuotationLineInput[]
  ): Promise<Quotation> {
    const { data, error } = await this.client
      .from("quotations")
      .insert(quotationHeaderToRow(businessId, userId, header))
      .select()
      .single();
    if (error) throw error;
    if (items.length > 0) {
      const { error: itemError } = await this.client
        .from("quotation_items")
        .insert(items.map((item, index) => quotationLineToRow(data.id, item, index)));
      if (itemError) throw itemError;
    }
    return { ...mapQuotation(data), items: await this.fetchQuotationItems(data.id) };
  }

  async updateQuotation(
    businessId: string,
    quotationId: string,
    header: QuotationHeaderInput,
    items: QuotationLineInput[]
  ): Promise<Quotation> {
    const payload = quotationHeaderToRow(businessId, null, header);
    delete (payload as { business_id?: string }).business_id;
    delete (payload as { created_by?: string | null }).created_by;
    const { data, error } = await this.client
      .from("quotations")
      .update(payload)
      .eq("business_id", businessId)
      .eq("id", quotationId)
      .select()
      .single();
    if (error) throw error;
    const { error: deleteError } = await this.client
      .from("quotation_items")
      .delete()
      .eq("quotation_id", quotationId);
    if (deleteError) throw deleteError;
    if (items.length > 0) {
      const { error: itemError } = await this.client
        .from("quotation_items")
        .insert(items.map((item, index) => quotationLineToRow(quotationId, item, index)));
      if (itemError) throw itemError;
    }
    return { ...mapQuotation(data), items: await this.fetchQuotationItems(quotationId) };
  }

  async updateQuotationStatus(
    businessId: string,
    quotationId: string,
    status: QuotationStatus,
    extra?: { convertedSalesInvoiceId?: string | null }
  ): Promise<void> {
    const patch: { status: QuotationStatus; converted_sales_invoice_id?: string | null } = { status };
    if (extra && "convertedSalesInvoiceId" in extra) {
      patch.converted_sales_invoice_id = extra.convertedSalesInvoiceId ?? null;
    }
    const { error } = await this.client
      .from("quotations")
      .update(patch)
      .eq("business_id", businessId)
      .eq("id", quotationId);
    if (error) throw error;
  }

  async deleteQuotation(businessId: string, quotationId: string): Promise<void> {
    const { error } = await this.client
      .from("quotations")
      .delete()
      .eq("business_id", businessId)
      .eq("id", quotationId);
    if (error) throw error;
  }
}

function quotationHeaderToRow(
  businessId: string,
  userId: string | null,
  header: QuotationHeaderInput
) {
  return {
    business_id: businessId,
    quotation_no: header.quotationNo,
    customer_id: header.customerId ?? null,
    party_name: header.partyName,
    party_gstin: header.partyGstin ?? null,
    party_phone: header.partyPhone ?? null,
    party_email: header.partyEmail ?? null,
    quotation_date: header.quotationDate,
    valid_until: header.validUntil ?? null,
    status: header.status,
    format: header.format,
    template_id: header.templateId ?? null,
    title: header.title ?? null,
    intro: header.intro ?? null,
    scope: header.scope ?? null,
    timeline: header.timeline ?? null,
    assumptions: header.assumptions ?? null,
    terms_and_conditions: header.termsAndConditions ?? null,
    notes: header.notes ?? null,
    subtotal: header.subtotal,
    discount: header.discount,
    tax_total: header.taxTotal,
    total: header.total,
    intra_state: header.intraState ?? true,
    place_of_supply_state: header.placeOfSupplyState ?? null,
    gst_registration_snapshot: header.gstRegistrationSnapshot ?? null,
    converted_sales_invoice_id: header.convertedSalesInvoiceId ?? null,
    created_by: userId,
  };
}

function quotationLineToRow(quotationId: string, item: QuotationLineInput, sortOrder: number) {
  const gross = item.quantity * item.unitPrice;
  const taxable = item.taxableAmount ?? Math.max(0, gross - (item.discount ?? 0));
  const tax = item.taxAmount ?? (taxable * item.gstRate) / 100;
  return {
    quotation_id: quotationId,
    product_id: item.productId ?? null,
    name: item.name,
    description: item.description ?? null,
    sku: item.sku ?? null,
    hsn: item.hsn ?? null,
    quantity: item.quantity,
    unit: item.unit ?? null,
    unit_price: item.unitPrice,
    gst_rate: item.gstRate,
    discount: item.discount ?? 0,
    taxable_amount: taxable,
    tax_amount: tax,
    amount: item.amount ?? taxable + tax,
    gst_supply_type: item.gstSupplyType ?? null,
    sort_order: sortOrder,
  };
}
