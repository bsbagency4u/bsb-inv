import type {
  Brand,
  Business,
  BusinessInvitation,
  BusinessMember,
  Category,
  Customer,
  Notification,
  Payment,
  PaymentAllocation,
  PaymentMode,
  Permission,
  Product,
  ProductBatch,
  ProductImage,
  ProductSerial as ProductSerialRow,
  ProductStockView,
  ProductVariant,
  Profile,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseReceiptItem,
  PurchaseReturn,
  PurchaseReturnItem,
  Quotation as QuotationRow,
  QuotationItem as QuotationItemRow,
  Role,
  SalesInvoice,
  SalesReturn,
  SalesReturnItem,
  StockAdjustment as StockAdjustmentRow,
  StockAdjustmentItem as StockAdjustmentItemRow,
  StockBalanceView,
  StockCount as StockCountRow,
  StockCountItem as StockCountItemRow,
  StockLedger,
  StockLocation,
  StockReservation as StockReservationRow,
  StockTransfer as StockTransferRow,
  StockTransferItem as StockTransferItemRow,
  Supplier,
  Unit,
  Warehouse,
} from "@/lib/supabase/types";
import {
  decodePackagingAttribute,
  stripPackagingAttribute,
} from "@/lib/packaging";
import type {
  Brand as BrandModel,
  BusinessMembership,
  BusinessProfile,
  Category as CategoryModel,
  Customer as CustomerModel,
  NotificationItem,
  Payment as PaymentModel,
  PaymentAllocation as PaymentAllocationModel,
  PaymentMode as PaymentModeModel,
  Permission as PermissionModel,
  Product as ProductModel,
  ProductBatch as ProductBatchModel,
  ProductImage as ProductImageModel,
  ProductStock,
  ProductVariant as ProductVariantModel,
  PurchaseInvoice as PurchaseInvoiceModel,
  PurchaseOrder as PurchaseOrderModel,
  PurchaseReceipt as PurchaseReceiptModel,
  PurchaseReturn as PurchaseReturnModel,
  Quotation as QuotationModel,
  QuotationFormat,
  QuotationLine,
  QuotationStatus,
  Role as RoleModel,
  SalesInvoice as SalesInvoiceModel,
  SalesReturn as SalesReturnModel,
  SessionUser,
  StockBalance,
  TeamInvitation,
  ProductSerial as ProductSerialModel,
  ProductSerialStatus,
  StockAdjustment as StockAdjustmentModel,
  StockAdjustmentItem as StockAdjustmentItemModel,
  StockAdjustmentReasonCode,
  StockAdjustmentStatus,
  StockCountItem as StockCountItemModel,
  StockCountSession,
  StockCountStatus,
  StockLocation as StockLocationModel,
  StockLocationKind,
  StockMovement,
  StockReservation as StockReservationModel,
  StockReservationStatus,
  StockTransfer as StockTransferModel,
  StockTransferItem as StockTransferItemModel,
  StockTransferStatus,
  Supplier as SupplierModel,
  Unit as UnitModel,
  Warehouse as WarehouseModel,
} from "@/types/domain";
import { normalizeGstDocumentType, normalizeGstPartyRegistrationType, normalizeGstRegistrationType, normalizeGstSupplyType } from "@/lib/gst";
import { normalizeLocationKind } from "@/lib/inventory-settings";

const asNumber = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

const asNullableString = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

export function mapCategory(row: Category): CategoryModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    description: row.description,
    parentId: row.parent_id,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapUnit(row: Unit): UnitModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    code: row.code,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapBrand(row: Brand): BrandModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    description: row.description,
    logoUrl: row.logo_url,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapWarehouse(row: Warehouse): WarehouseModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    code: row.code,
    address: row.address,
    state: row.state ?? null,
    pincode: row.pincode ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStockLocation(row: StockLocation): StockLocationModel {
  return {
    id: row.id,
    businessId: row.business_id,
    warehouseId: row.warehouse_id,
    parentId: row.parent_id,
    name: row.name,
    code: row.code,
    kind: normalizeLocationKind(row.kind) as StockLocationKind,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductVariant(row: ProductVariant): ProductVariantModel {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    sku: row.sku,
    barcode: row.barcode,
    attributes: (row.attributes ?? {}) as Record<string, string | number | boolean | null>,
    salePrice: row.sale_price === null ? null : asNumber(row.sale_price),
    purchasePrice: row.purchase_price === null ? null : asNumber(row.purchase_price),
    mrp: row.mrp === null ? null : asNumber(row.mrp),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductImage(row: ProductImage): ProductImageModel {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    variantId: row.variant_id,
    storagePath: row.storage_path,
    url: row.url,
    position: asNumber(row.position),
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}

export function mapProduct(row: Product): ProductModel {
  const rawAttributes = (row.attributes ?? {}) as Record<string, unknown>;
  const stored = decodePackagingAttribute(rawAttributes);
  const unitsPerPack = row.units_per_pack ?? stored?.unitsPerPack;
  const minSaleQty = row.min_sale_qty ?? stored?.minSaleQty;
  const maxSaleQty = row.max_sale_qty === undefined ? stored?.maxSaleQty : row.max_sale_qty;
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    description: row.description,
    sku: row.sku,
    barcode: row.barcode,
    categoryId: row.category_id,
    brandId: row.brand_id,
    unitId: row.unit_id,
    unit: row.unit,
    packUnit: row.pack_unit ?? stored?.packUnit ?? null,
    packUnitId: row.pack_unit_id ?? stored?.packUnitId ?? null,
    unitsPerPack: asNumber(unitsPerPack) || 1,
    minSaleQty: asNumber(minSaleQty) || 1,
    maxSaleQty: maxSaleQty === null || maxSaleQty === undefined ? null : asNumber(maxSaleQty),
    allowBaseSale: (row.allow_base_sale ?? stored?.allowBaseSale) !== false,
    allowPackSale: (row.allow_pack_sale ?? stored?.allowPackSale) === true,
    allowPackPurchase: (row.allow_pack_purchase ?? stored?.allowPackPurchase) !== false,
    fixedPacking: (row.fixed_packing ?? stored?.fixedPacking) !== false,
    attributes: stripPackagingAttribute(rawAttributes),
    gstRate: asNumber(row.gst_rate),
    hsn: row.hsn,
    purchasePrice: asNumber(row.purchase_price),
    salePrice: asNumber(row.sale_price),
    mrp: row.mrp === null ? null : asNumber(row.mrp),
    lowStockThreshold: asNumber(row.low_stock_threshold),
    minStock: asNumber(row.min_stock),
    maxStock: row.max_stock === null ? null : asNumber(row.max_stock),
    reorderLevel: asNumber(row.reorder_level),
    trackInventory: row.track_inventory,
    taxable: row.taxable,
    gstSupplyType:
      row.gst_supply_type != null
        ? normalizeGstSupplyType(row.gst_supply_type)
        : row.taxable === false
          ? "exempt"
          : "taxable",
    reverseCharge: row.reverse_charge ?? false,
    productStatus: (row.product_status ?? "active") as ProductModel["productStatus"],
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductBatch(row: ProductBatch): ProductBatchModel {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    batchNo: row.batch_no,
    manufacturingDate: row.manufacturing_date ?? null,
    expiryDate: row.expiry_date,
    mrp: row.mrp === null ? null : asNumber(row.mrp),
    purchasePrice: row.purchase_price === null || row.purchase_price === undefined ? null : asNumber(row.purchase_price),
    supplierId: row.supplier_id ?? null,
    purchaseInvoiceId: row.purchase_invoice_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductStock(row: ProductStockView): ProductStock {
  return {
    productId: row.product_id,
    quantity: asNumber(row.quantity),
    lastMovementAt: row.last_movement_at,
  };
}

export function mapStockBalance(row: StockBalanceView): StockBalance {
  return {
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id ?? null,
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    quantity: asNumber(row.quantity),
    lastMovementAt: row.last_movement_at,
  };
}

export function mapStockMovement(row: StockLedger): StockMovement {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id,
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    toWarehouseId: row.to_warehouse_id,
    toLocationId: row.to_location_id,
    change: asNumber(row.change),
    movementType: (row.movement_type ?? "ADJUSTMENT") as StockMovement["movementType"],
    reason: row.reason,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

const TRANSFER_STATUSES: StockTransferStatus[] = [
  "draft",
  "requested",
  "approved",
  "dispatched",
  "in_transit",
  "partially_received",
  "completed",
  "cancelled",
];

const ADJUSTMENT_STATUSES: StockAdjustmentStatus[] = ["draft", "pending_approval", "posted", "cancelled"];
const ADJUSTMENT_REASONS: StockAdjustmentReasonCode[] = [
  "physical_count",
  "damage",
  "expiry",
  "theft",
  "found",
  "opening_correction",
  "other",
];
const COUNT_STATUSES: StockCountStatus[] = [
  "draft",
  "counting",
  "review",
  "pending_approval",
  "posted",
  "cancelled",
];
const RESERVATION_STATUSES: StockReservationStatus[] = ["open", "consumed", "released"];
const SERIAL_STATUSES: ProductSerialStatus[] = ["in_stock", "reserved", "sold", "returned", "scrapped"];

function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function mapStockTransferItem(row: StockTransferItemRow): StockTransferItemModel {
  return {
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id,
    quantity: asNumber(row.quantity),
    dispatchedQuantity: asNumber(row.dispatched_quantity),
    receivedQuantity: asNumber(row.received_quantity),
    shortageQuantity: asNumber(row.shortage_quantity),
    unit: row.unit,
    notes: row.notes,
  };
}

export function mapStockTransfer(row: StockTransferRow, items: StockTransferItemRow[] = []): StockTransferModel {
  return {
    id: row.id,
    businessId: row.business_id,
    transferNo: row.transfer_no,
    status: asEnum(row.status, TRANSFER_STATUSES, "draft"),
    fromWarehouseId: row.from_warehouse_id,
    fromLocationId: row.from_location_id,
    toWarehouseId: row.to_warehouse_id,
    toLocationId: row.to_location_id,
    requestedBy: row.requested_by,
    dispatchedBy: row.dispatched_by,
    receivedBy: row.received_by,
    requestedAt: row.requested_at,
    dispatchedAt: row.dispatched_at,
    receivedAt: row.received_at,
    notes: row.notes,
    shortageReason: row.shortage_reason,
    items: items.map(mapStockTransferItem),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStockAdjustmentItem(row: StockAdjustmentItemRow): StockAdjustmentItemModel {
  return {
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id,
    change: asNumber(row.change),
    unit: row.unit,
    notes: row.notes,
  };
}

export function mapStockAdjustment(row: StockAdjustmentRow, items: StockAdjustmentItemRow[] = []): StockAdjustmentModel {
  return {
    id: row.id,
    businessId: row.business_id,
    adjustmentNo: row.adjustment_no,
    status: asEnum(row.status, ADJUSTMENT_STATUSES, "draft"),
    reason: asEnum(row.reason, ADJUSTMENT_REASONS, "other"),
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    notes: row.notes,
    requestedBy: row.requested_by,
    approvedBy: row.approved_by,
    postedAt: row.posted_at,
    items: items.map(mapStockAdjustmentItem),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStockCountItem(row: StockCountItemRow): StockCountItemModel {
  return {
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id,
    systemQuantity: asNumber(row.system_quantity),
    countedQuantity: row.counted_quantity === null || row.counted_quantity === undefined ? null : asNumber(row.counted_quantity),
    unit: row.unit,
    notes: row.notes,
  };
}

export function mapStockCount(row: StockCountRow, items: StockCountItemRow[] = []): StockCountSession {
  return {
    id: row.id,
    businessId: row.business_id,
    countNo: row.count_no,
    status: asEnum(row.status, COUNT_STATUSES, "draft"),
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    notes: row.notes,
    countedBy: row.counted_by,
    approvedBy: row.approved_by,
    postedAt: row.posted_at,
    items: items.map(mapStockCountItem),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapStockReservation(row: StockReservationRow): StockReservationModel {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    variantId: row.variant_id,
    batchId: row.batch_id,
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    quantity: asNumber(row.quantity),
    status: asEnum(row.status, RESERVATION_STATUSES, "open"),
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProductSerial(row: ProductSerialRow): ProductSerialModel {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    variantId: row.variant_id,
    serialNo: row.serial_no,
    imei: row.imei,
    warrantyMonths: row.warranty_months === null || row.warranty_months === undefined ? null : asNumber(row.warranty_months),
    warrantyExpiresOn: row.warranty_expires_on,
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    batchId: row.batch_id,
    status: asEnum(row.status, SERIAL_STATUSES, "in_stock"),
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCustomer(row: Customer): CustomerModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    gstin: row.gstin,
    pan: row.pan,
    customerType: (row.customer_type ?? "regular") as CustomerModel["customerType"],
    gstRegistrationType: normalizeGstPartyRegistrationType(row.gst_registration_type),
    placeOfSupplyState: row.place_of_supply_state ?? null,
    creditLimit: row.credit_limit === null ? null : asNumber(row.credit_limit),
    address: row.address,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    country: row.country,
    notes: row.notes,
    openingBalance: asNumber(row.opening_balance),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSupplier(row: Supplier): SupplierModel {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    gstin: row.gstin,
    pan: row.pan,
    address: row.address,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    country: row.country,
    gstRegistrationType: normalizeGstPartyRegistrationType(row.gst_registration_type),
    placeOfSupplyState: row.place_of_supply_state ?? null,
    paymentTerms: row.payment_terms,
    notes: row.notes,
    openingBalance: asNumber(row.opening_balance),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPaymentMode(row: PaymentMode): PaymentModeModel {
  return {
    id: row.id,
    businessId: row.business_id,
    code: row.code,
    name: row.name,
    isActive: row.is_active,
    sortOrder: asNumber(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPurchaseReceipt(row: PurchaseReceipt): PurchaseReceiptModel {
  return {
    id: row.id,
    businessId: row.business_id,
    purchaseOrderId: row.purchase_order_id,
    warehouseId: row.warehouse_id,
    locationId: row.location_id,
    receiptNo: row.receipt_no,
    receivedAt: row.received_at,
    notes: row.notes,
    items: [],
    createdAt: row.created_at,
  };
}

export function mapPurchaseReceiptItem(
  row: PurchaseReceiptItem
): PurchaseReceiptModel["items"][number] {
  return {
    productId: row.product_id ?? "",
    variantId: row.variant_id,
    quantity: asNumber(row.quantity),
    unitCost: asNumber(row.unit_cost),
  };
}

export function mapPurchaseReturn(row: PurchaseReturn): PurchaseReturnModel {
  return {
    id: row.id,
    businessId: row.business_id,
    purchaseInvoiceId: row.purchase_invoice_id,
    supplierId: row.supplier_id,
    returnNo: row.return_no,
    returnDate: row.return_date,
    reason: row.reason,
    total: asNumber(row.total),
    notes: row.notes,
    items: [],
    createdAt: row.created_at,
  };
}

export function mapPurchaseReturnItem(
  row: PurchaseReturnItem & { batch_id?: string | null; free_quantity?: number | null }
): PurchaseReturnModel["items"][number] {
  return {
    productId: row.product_id ?? "",
    variantId: row.variant_id,
    batchId: row.batch_id ?? null,
    quantity: asNumber(row.quantity),
    freeQuantity: asNumber(row.free_quantity ?? 0),
    unitCost: asNumber(row.unit_cost),
  };
}

export function mapSalesReturn(row: SalesReturn): SalesReturnModel {
  return {
    id: row.id,
    businessId: row.business_id,
    salesInvoiceId: row.sales_invoice_id,
    customerId: row.customer_id,
    returnNo: row.return_no,
    returnDate: row.return_date,
    reason: row.reason,
    total: asNumber(row.total),
    notes: row.notes,
    items: [],
    createdAt: row.created_at,
  };
}

export function mapSalesReturnItem(
  row: SalesReturnItem
): SalesReturnModel["items"][number] {
  return {
    productId: row.product_id ?? "",
    variantId: row.variant_id,
    quantity: asNumber(row.quantity),
    unitPrice: asNumber(row.unit_price),
  };
}

function asQuotationStatus(value: string | null | undefined): QuotationStatus {
  const allowed: QuotationStatus[] = [
    "draft",
    "sent",
    "accepted",
    "rejected",
    "expired",
    "converted",
    "cancelled",
  ];
  return allowed.includes(value as QuotationStatus) ? (value as QuotationStatus) : "draft";
}

function asQuotationFormat(value: string | null | undefined): QuotationFormat {
  return value === "formal_proposal" ? "formal_proposal" : "product_service";
}

export function mapQuotation(row: QuotationRow): QuotationModel {
  return {
    id: row.id,
    businessId: row.business_id,
    quotationNo: row.quotation_no,
    customerId: row.customer_id,
    partyName: row.party_name ?? "",
    partyGstin: row.party_gstin,
    partyPhone: row.party_phone,
    partyEmail: row.party_email,
    quotationDate: row.quotation_date,
    validUntil: row.valid_until,
    status: asQuotationStatus(row.status),
    format: asQuotationFormat(row.format),
    templateId: row.template_id,
    title: row.title,
    intro: row.intro,
    scope: row.scope,
    timeline: row.timeline,
    assumptions: row.assumptions,
    termsAndConditions: row.terms_and_conditions,
    notes: row.notes,
    subtotal: asNumber(row.subtotal),
    discount: asNumber(row.discount),
    taxTotal: asNumber(row.tax_total),
    total: asNumber(row.total),
    intraState: row.intra_state ?? true,
    placeOfSupplyState: row.place_of_supply_state ?? null,
    gstRegistrationSnapshot:
      row.gst_registration_snapshot != null
        ? normalizeGstRegistrationType(row.gst_registration_snapshot)
        : null,
    convertedSalesInvoiceId: row.converted_sales_invoice_id,
    items: [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapQuotationItem(row: QuotationItemRow): QuotationLine {
  return {
    productId: row.product_id,
    name: row.name ?? "",
    description: row.description,
    sku: row.sku,
    hsn: row.hsn,
    quantity: asNumber(row.quantity),
    unit: row.unit,
    unitPrice: asNumber(row.unit_price),
    gstRate: asNumber(row.gst_rate),
    discount: asNumber(row.discount),
    taxableAmount: asNumber(row.taxable_amount),
    taxAmount: asNumber(row.tax_amount),
    amount: asNumber(row.amount),
    gstSupplyType: row.gst_supply_type ? normalizeGstSupplyType(row.gst_supply_type) : null,
  };
}

export function mapSalesInvoice(row: SalesInvoice): SalesInvoiceModel {
  return {
    id: row.id,
    businessId: row.business_id,
    invoiceNo: row.invoice_no,
    customerId: row.customer_id,
    invoiceDate: row.invoice_date,
    dueDate: row.due_date,
    status: row.status as SalesInvoiceModel["status"],
    subtotal: asNumber(row.subtotal),
    discount: asNumber(row.discount),
    taxTotal: asNumber(row.tax_total),
    total: asNumber(row.total),
    paidAmount: asNumber(row.paid_amount),
    paymentMode: row.payment_mode,
    notes: row.notes,
    items: [],
    gstDocumentType: normalizeGstDocumentType(row.gst_document_type),
    placeOfSupplyState: row.place_of_supply_state ?? null,
    gstRegistrationSnapshot:
      row.gst_registration_snapshot != null
        ? normalizeGstRegistrationType(row.gst_registration_snapshot)
        : null,
    intraState: row.intra_state ?? true,
    reverseCharge: row.reverse_charge ?? false,
    partyNameSnapshot: row.party_name_snapshot ?? null,
    partyPhoneSnapshot: row.party_phone_snapshot ?? null,
    partyAddressSnapshot: row.party_address_snapshot ?? null,
    partyGstinSnapshot: row.party_gstin_snapshot ?? null,
    partyRegistrationTypeSnapshot: row.party_registration_type_snapshot ?? null,
    partyStateSnapshot: row.party_state_snapshot ?? null,
    placeOfSupplySnapshot: row.place_of_supply_snapshot ?? row.place_of_supply_state ?? null,
    recipientClassificationSnapshot: row.recipient_classification_snapshot ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPurchaseOrder(row: PurchaseOrder): PurchaseOrderModel {
  return {
    id: row.id,
    businessId: row.business_id,
    orderNo: row.order_no,
    supplierId: row.supplier_id,
    warehouseId: row.warehouse_id,
    orderDate: row.order_date,
    expectedDate: row.expected_date,
    status: row.status,
    subtotal: asNumber(row.subtotal),
    discount: asNumber(row.discount),
    taxTotal: asNumber(row.tax_total),
    total: asNumber(row.total),
    notes: row.notes,
    items: [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPurchaseInvoice(row: PurchaseInvoice): PurchaseInvoiceModel {
  return {
    id: row.id,
    businessId: row.business_id,
    billNo: row.bill_no,
    supplierId: row.supplier_id,
    purchaseOrderId: row.purchase_order_id,
    invoiceDate: row.invoice_date,
    dueDate: row.due_date,
    status: row.status,
    subtotal: asNumber(row.subtotal),
    discount: asNumber(row.discount),
    taxTotal: asNumber(row.tax_total),
    total: asNumber(row.total),
    paidAmount: asNumber(row.paid_amount),
    notes: row.notes,
    items: [],
    gstDocumentType: normalizeGstDocumentType(row.gst_document_type),
    placeOfSupplyState: row.place_of_supply_state ?? null,
    supplierGstin: row.supplier_gstin ?? null,
    gstRegistrationSnapshot:
      row.gst_registration_snapshot != null
        ? normalizeGstRegistrationType(row.gst_registration_snapshot)
        : null,
    intraState: row.intra_state ?? true,
    reverseCharge: row.reverse_charge ?? false,
    itcEligible: row.itc_eligible ?? false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPaymentAllocation(row: PaymentAllocation): PaymentAllocationModel {
  return {
    id: row.id,
    businessId: row.business_id,
    paymentId: row.payment_id,
    salesInvoiceId: row.sales_invoice_id,
    purchaseInvoiceId: row.purchase_invoice_id,
    amount: asNumber(row.amount),
    createdAt: row.created_at,
  };
}

export function mapPayment(row: Payment, allocations: PaymentAllocationModel[] = []): PaymentModel {
  const status = row.status === "cancelled" ? "cancelled" : "posted";
  return {
    id: row.id,
    businessId: row.business_id,
    documentNo: row.document_no ?? null,
    direction: row.direction as PaymentModel["direction"],
    partyType: row.party_type as PaymentModel["partyType"],
    partyId: row.party_id,
    salesInvoiceId: row.sales_invoice_id,
    purchaseInvoiceId: row.purchase_invoice_id,
    amount: asNumber(row.amount),
    mode: row.mode,
    reference: row.reference,
    paymentDate: row.payment_date,
    notes: row.notes,
    status,
    cancelledAt: row.cancelled_at ?? null,
    cancelledBy: row.cancelled_by ?? null,
    createdBy: (row as { created_by?: string | null }).created_by ?? null,
    allocations,
    createdAt: row.created_at,
  };
}

export function mapNotification(row: Notification): NotificationItem {
  return {
    id: row.id,
    businessId: row.business_id,
    userId: row.user_id,
    title: row.title,
    description: asNullableString(row.description) ?? undefined,
    type: row.type as NotificationItem["type"],
    href: asNullableString(row.href) ?? undefined,
    read: row.read,
    timestamp: row.created_at,
  };
}

export function mapBusiness(row: Business): BusinessProfile {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name,
    type: row.type,
    logoUrl: row.logo_url,
    address: row.address,
    city: row.city,
    state: row.state,
    country: row.country,
    pincode: row.pincode,
    phone: row.phone,
    email: row.email,
    website: row.website,
    gstin: row.gstin,
    pan: row.pan,
    gstRegistrationType: row.gst_registration_type
      ? normalizeGstRegistrationType(row.gst_registration_type)
      : row.gstin
        ? "regular"
        : "unregistered",
    currency: row.currency,
    financialYear: row.financial_year,
    invoicePrefix: row.invoice_prefix,
    invoiceStartNumber: row.invoice_start_number,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMembership(row: BusinessMember): BusinessMembership {
  return {
    businessId: row.business_id,
    userId: row.user_id,
    roleSlug: row.role_id,
    isOwner: row.is_owner,
  };
}

export function mapProfile(row: Profile): SessionUser {
  return {
    id: row.id,
    email: row.email ?? "",
    fullName: row.full_name ?? "User",
    username: row.username ?? null,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    role: null,
    isOwner: false,
    isDemo: false,
  };
}

export function mapRole(row: Role): RoleModel {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    isSystem: row.is_system,
  };
}

export function mapPermission(row: Permission): PermissionModel {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
  };
}

export function mapInvitation(row: BusinessInvitation): TeamInvitation {
  return {
    id: row.id,
    businessId: row.business_id,
    email: row.email,
    fullName: row.full_name,
    roleSlug: row.role_slug,
    invitedBy: row.invited_by ?? "",
    createdAt: row.created_at,
  };
}
