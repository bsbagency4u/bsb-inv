/**
 * Domain models. UI components consume these — never raw Supabase rows.
 */

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  username: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  /** Role slug within the active business. */
  role: string | null;
  /** True when the user owns the active business. */
  isOwner: boolean;
  /** True when running in demo mode (no Supabase configured). */
  isDemo: boolean;
}

/**
 * Indian GST registration status of the supplying / receiving business.
 * `regular` — normal taxpayer, `composition` — composition levy (no tax
 * collected), `unregistered` — not registered, `sez` — SEZ unit/developer,
 * `casual` — casual taxable person, `isd` — input service distributor.
 */
export type GstRegistrationType =
  | "regular"
  | "composition"
  | "unregistered"
  | "sez"
  | "casual"
  | "isd";

/** GST status of a counterparty (customer / supplier) as recorded in the master. */
export type GstPartyRegistrationType =
  | "registered"
  | "composition"
  | "unregistered"
  | "sez"
  | "consumer"
  | "overseas";

/** GST supply classification of a product / line item. */
export type GstSupplyType =
  | "taxable"
  | "nil_rated"
  | "exempt"
  | "zero_rated"
  | "out_of_scope";

/** Legal document issued for a GST transaction. */
export type GstDocumentType =
  | "tax_invoice"
  | "bill_of_supply"
  | "commercial_invoice"
  | "credit_note"
  | "debit_note"
  | "self_invoice"
  | "export_invoice";

export interface BusinessProfile {
  id: string;
  name: string;
  legalName: string | null;
  type: string;
  logoUrl: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  gstin: string | null;
  pan: string | null;
  /** Authoritative GST registration status for this business. */
  gstRegistrationType: GstRegistrationType;
  currency: string;
  financialYear: string;
  invoicePrefix: string;
  invoiceStartNumber: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessMembership {
  businessId: string;
  userId: string;
  roleSlug: string | null;
  isOwner: boolean;
}

export interface Role {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
}

export interface Permission {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

export interface RolePermissionMap {
  roleId: string;
  permissionId: string;
}

export type TeamMemberStatus = "active" | "pending";

export interface TeamMember {
  businessId: string;
  userId: string;
  email: string;
  fullName: string;
  roleId: string | null;
  roleSlug: string | null;
  roleName: string | null;
  isOwner: boolean;
  status: TeamMemberStatus;
  createdAt: string;
}

export interface TeamInvitation {
  id: string;
  businessId: string;
  email: string;
  fullName: string;
  roleSlug: string;
  invitedBy: string;
  createdAt: string;
}

export interface SalesDefaults {
  defaultPaymentMode: string;
  defaultIntraState: boolean;
  defaultDiscountPercent: number;
  allowLineDiscount: boolean;
  allowExpired: boolean;
}

export interface PurchaseDefaults {
  defaultWarehouseId: string | null;
  defaultPaymentTerms: string;
  defaultIntraState: boolean;
}

export interface InventoryDefaults {
  allowNegativeStock: boolean;
  reserveOnConfirm: boolean;
  defaultWarehouseId: string | null;
  defaultLocationId: string | null;
  transferApproval: boolean;
  adjustmentApproval: boolean;
  countApproval: boolean;
  batchTracking: boolean;
  expiryTracking: boolean;
  fefoPreferred: boolean;
  nearExpiryDays: number;
  barcodeEnabled: boolean;
  labelWidthMm: number;
  labelHeightMm: number;
  labelsPerRow: number;
  showMrpOnLabel: boolean;
  showBatchOnLabel: boolean;
}

export interface TaxDefaults {
  gstEnabled: boolean;
  defaultGstRate: number;
  defaultIntraState: boolean;
  defaultHsnCode: string;
  pricesIncludeTax: boolean;
  /** Place of supply used when a document has no explicit party state. */
  defaultPlaceOfSupplyState: string;
  /** Default supply classification pre-filled on new products / lines. */
  defaultSupplyType: GstSupplyType;
  /** True when the business has enabled reverse-charge handling for purchases. */
  reverseChargeEnabled: boolean;
}

export type DocumentControlKind =
  | "sales_invoice"
  | "purchase_invoice"
  | "sales_return"
  | "purchase_return"
  | "payment"
  | "quotation";

export interface DocumentNumberingRule {
  prefix: string;
}

export interface DocumentControlDefaults {
  allowBackdate: boolean;
  maxBackdateDays: number;
  allowFutureDate: boolean;
  maxFutureDays: number;
  lockEnabled: boolean;
  lockAfterDays: number;
  allowOverrideLock: boolean;
  allowEditPosted: boolean;
  allowDeleteDraft: boolean;
  allowDeletePosted: boolean;
  allowCancelPosted: boolean;
  numbering: Record<DocumentControlKind, DocumentNumberingRule>;
}

export type InvoicePaperSize = "a4" | "a5" | "thermal" | "custom";
export type InvoiceOrientation = "portrait" | "landscape";
export type InvoicePrintOutput = "print" | "pdf";
export type PrintDocumentType =
  | "sales_invoice"
  | "sales_return"
  | "purchase_invoice"
  | "purchase_return"
  | "payment_receipt"
  | "quotation"
  | "delivery_challan";

export interface InvoiceDocumentTypeSetting {
  enabled: boolean;
}

export interface InvoiceDefaults {
  showLogo: boolean;
  showGstin: boolean;
  showHsn: boolean;
  showBankDetails: boolean;
  bankDetails: string;
  termsAndConditions: string;
  footerNote: string;
  paperSize: InvoicePaperSize;
  orientation: InvoiceOrientation;
  customWidthMm: number;
  customHeightMm: number;
  showSku: boolean;
  showBatch: boolean;
  showMrp: boolean;
  showDiscount: boolean;
  showTaxBreakup: boolean;
  showPaidBalance: boolean;
  showNotes: boolean;
  showSignature: boolean;
  signatureLabel: string;
  autoPrintOnSave: boolean;
  copies: number;
  defaultOutput: InvoicePrintOutput;
  whatsappEnabled: boolean;
  messageTemplate: string;
  documentTypes: Record<PrintDocumentType, InvoiceDocumentTypeSetting>;
}

export type QuotationFormat = "formal_proposal" | "product_service";
export type QuotationStatus = "draft" | "sent" | "accepted" | "rejected" | "expired" | "converted" | "cancelled";
export type QuotationWatermarkMode = "text" | "image";

export interface QuotationBankDetails {
  accountName: string;
  accountNumber: string;
  ifsc: string;
  bankName: string;
  branch: string;
  upi: string;
}

export interface QuotationTemplate {
  id: string;
  name: string;
  format: QuotationFormat;
  isDefault: boolean;
  introHtml: string;
  termsAndConditions: string;
  footerNote: string;
  showCover: boolean;
  showScope: boolean;
  showTimeline: boolean;
  showAssumptions: boolean;
}

export interface QuotationDefaults {
  defaultFormat: QuotationFormat;
  validityDays: number;
  paperSize: InvoicePaperSize;
  orientation: InvoiceOrientation;
  customWidthMm: number;
  customHeightMm: number;
  showLogo: boolean;
  showGstin: boolean;
  showHsn: boolean;
  showSku: boolean;
  showDiscount: boolean;
  showTaxBreakup: boolean;
  showBankDetails: boolean;
  showSignature: boolean;
  showStamp: boolean;
  signatureLabel: string;
  watermarkEnabled: boolean;
  watermarkMode: QuotationWatermarkMode;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkImageUrl: string | null;
  logoUrl: string | null;
  signatureImageUrl: string | null;
  stampImageUrl: string | null;
  bankDetails: QuotationBankDetails;
  termsAndConditions: string;
  footerNote: string;
  whatsappEnabled: boolean;
  messageTemplate: string;
  templates: QuotationTemplate[];
}

export interface QuotationLine {
  productId: string | null;
  name: string;
  description: string | null;
  sku: string | null;
  hsn: string | null;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  gstRate: number;
  discount: number;
  taxableAmount: number;
  taxAmount: number;
  amount: number;
  gstSupplyType?: GstSupplyType | null;
}

export interface Quotation {
  id: string;
  businessId: string;
  quotationNo: string;
  customerId: string | null;
  partyName: string;
  partyGstin: string | null;
  partyPhone: string | null;
  partyEmail: string | null;
  quotationDate: string;
  validUntil: string | null;
  status: QuotationStatus;
  format: QuotationFormat;
  templateId: string | null;
  title: string | null;
  intro: string | null;
  scope: string | null;
  timeline: string | null;
  assumptions: string | null;
  termsAndConditions: string | null;
  notes: string | null;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  intraState?: boolean;
  placeOfSupplyState?: string | null;
  gstRegistrationSnapshot?: GstRegistrationType | null;
  convertedSalesInvoiceId: string | null;
  items: QuotationLine[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionState {
  /** null while the session is still loading. */
  user: SessionUser | null;
  /** Active business, may be null before onboarding completes. */
  business: BusinessProfile | null;
  /** All businesses the user belongs to (for future switcher). */
  businesses: BusinessProfile[];
  status: "loading" | "authenticated" | "unauthenticated";
  isDemo: boolean;
  error: string | null;
}

export interface AuditEvent {
  id: string;
  businessId: string | null;
  userId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type SearchEntityType = "product" | "customer" | "supplier" | "invoice" | "purchase" | "stock";

export interface SearchResult {
  id: string;
  entityType: SearchEntityType;
  title: string;
  subtitle?: string;
  meta?: string;
  href?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  description?: string;
  type: "info" | "success" | "warning" | "error";
  timestamp: string;
  read: boolean;
  href?: string;
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  parentId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Unit {
  id: string;
  businessId: string;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brand {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  businessId: string;
  name: string;
  code: string;
  address: string | null;
  state: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockLocationKind =
  | "main_store"
  | "godown"
  | "rack"
  | "shelf"
  | "bin"
  | "damaged"
  | "quarantine";

export interface StockLocation {
  id: string;
  businessId: string;
  warehouseId: string;
  parentId: string | null;
  name: string;
  code: string;
  kind: StockLocationKind;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseAssignment {
  warehouseId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
}

export interface ProductVariant {
  id: string;
  businessId: string;
  productId: string;
  sku: string | null;
  barcode: string | null;
  attributes: Record<string, string | number | boolean | null>;
  salePrice: number | null;
  purchasePrice: number | null;
  mrp: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductImage {
  id: string;
  businessId: string;
  productId: string;
  variantId: string | null;
  storagePath: string;
  url: string;
  position: number;
  isPrimary: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  categoryId: string | null;
  brandId: string | null;
  unitId: string | null;
  unit: string;
  packUnit: string | null;
  packUnitId: string | null;
  unitsPerPack: number;
  minSaleQty: number;
  maxSaleQty: number | null;
  allowBaseSale: boolean;
  allowPackSale: boolean;
  allowPackPurchase: boolean;
  fixedPacking: boolean;
  /** Dynamic attributes resolved from the business-type attribute registry. */
  attributes: Record<string, string | number | boolean | null>;
  gstRate: number;
  hsn: string | null;
  purchasePrice: number;
  salePrice: number;
  mrp: number | null;
  lowStockThreshold: number;
  minStock: number;
  maxStock: number | null;
  reorderLevel: number;
  trackInventory: boolean;
  taxable: boolean;
  /** GST supply classification (taxable / nil-rated / exempt / zero-rated / out of scope). */
  gstSupplyType: GstSupplyType;
  /** True when purchases of this item attract reverse charge. */
  reverseCharge: boolean;
  productStatus: "active" | "inactive" | "draft" | "discontinued";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductStock {
  productId: string;
  quantity: number;
  lastMovementAt: string | null;
}

export interface StockBalance {
  productId: string;
  variantId: string | null;
  batchId: string | null;
  warehouseId: string | null;
  locationId: string | null;
  quantity: number;
  lastMovementAt: string | null;
}

export interface ProductWithStock extends Product {
  stockQuantity: number;
  stockValue: number;
}

export interface ProductBatch {
  id: string;
  businessId: string;
  productId: string;
  batchNo: string;
  manufacturingDate: string | null;
  expiryDate: string | null;
  mrp: number | null;
  purchasePrice: number | null;
  supplierId: string | null;
  purchaseInvoiceId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** On-hand lot used to resolve MRP and stock OUT on sale. */
export interface SellableLot {
  productId: string;
  variantId: string | null;
  batchId: string | null;
  batchNo: string | null;
  expiryDate: string | null;
  mrp: number | null;
  purchasePrice: number | null;
  quantity: number;
  warehouseId: string | null;
  locationId: string | null;
}

export type StockMovementType =
  | "OPENING"
  | "PURCHASE"
  | "SALE"
  | "PURCHASE_RETURN"
  | "SALE_RETURN"
  | "ADJUSTMENT"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "SCRAP"
  | "COUNT";

export type StockTransferStatus =
  | "draft"
  | "requested"
  | "approved"
  | "dispatched"
  | "in_transit"
  | "partially_received"
  | "completed"
  | "cancelled";

export interface StockTransferItem {
  id: string;
  productId: string;
  variantId: string | null;
  batchId: string | null;
  quantity: number;
  dispatchedQuantity: number;
  receivedQuantity: number;
  shortageQuantity: number;
  unit: string | null;
  notes: string | null;
}

export interface StockTransfer {
  id: string;
  businessId: string;
  transferNo: string;
  status: StockTransferStatus;
  fromWarehouseId: string;
  fromLocationId: string | null;
  toWarehouseId: string;
  toLocationId: string | null;
  requestedBy: string | null;
  dispatchedBy: string | null;
  receivedBy: string | null;
  requestedAt: string;
  dispatchedAt: string | null;
  receivedAt: string | null;
  notes: string | null;
  shortageReason: string | null;
  items: StockTransferItem[];
  createdAt: string;
  updatedAt: string;
}

export type StockAdjustmentReasonCode =
  | "physical_count"
  | "damage"
  | "expiry"
  | "theft"
  | "found"
  | "opening_correction"
  | "other";

export type StockAdjustmentStatus = "draft" | "pending_approval" | "posted" | "cancelled";

export interface StockAdjustmentItem {
  id: string;
  productId: string;
  variantId: string | null;
  batchId: string | null;
  change: number;
  unit: string | null;
  notes: string | null;
}

export interface StockAdjustment {
  id: string;
  businessId: string;
  adjustmentNo: string;
  status: StockAdjustmentStatus;
  reason: StockAdjustmentReasonCode;
  warehouseId: string | null;
  locationId: string | null;
  notes: string | null;
  requestedBy: string | null;
  approvedBy: string | null;
  postedAt: string | null;
  items: StockAdjustmentItem[];
  createdAt: string;
  updatedAt: string;
}

export type StockCountStatus =
  | "draft"
  | "counting"
  | "review"
  | "pending_approval"
  | "posted"
  | "cancelled";

export interface StockCountItem {
  id: string;
  productId: string;
  variantId: string | null;
  batchId: string | null;
  systemQuantity: number;
  countedQuantity: number | null;
  unit: string | null;
  notes: string | null;
}

export interface StockCountSession {
  id: string;
  businessId: string;
  countNo: string;
  status: StockCountStatus;
  warehouseId: string;
  locationId: string | null;
  notes: string | null;
  countedBy: string | null;
  approvedBy: string | null;
  postedAt: string | null;
  items: StockCountItem[];
  createdAt: string;
  updatedAt: string;
}

export type StockReservationStatus = "open" | "consumed" | "released";

export interface StockReservation {
  id: string;
  businessId: string;
  productId: string;
  variantId: string | null;
  batchId: string | null;
  warehouseId: string | null;
  locationId: string | null;
  quantity: number;
  status: StockReservationStatus;
  referenceType: string;
  referenceId: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProductSerialStatus = "in_stock" | "reserved" | "sold" | "returned" | "scrapped";

export interface ProductSerial {
  id: string;
  businessId: string;
  productId: string;
  variantId: string | null;
  serialNo: string;
  imei: string | null;
  warrantyMonths: number | null;
  warrantyExpiresOn: string | null;
  warehouseId: string | null;
  locationId: string | null;
  batchId: string | null;
  status: ProductSerialStatus;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockAvailability {
  productId: string;
  warehouseId: string | null;
  locationId: string | null;
  batchId: string | null;
  physical: number;
  reserved: number;
  inTransit: number;
  blocked: number;
  available: number;
}

export type StockMovementReason =
  | "opening"
  | "purchase"
  | "sale"
  | "adjustment"
  | "return"
  | "transfer";

export interface StockMovement {
  id: string;
  businessId: string;
  productId: string;
  variantId: string | null;
  batchId: string | null;
  warehouseId: string | null;
  locationId: string | null;
  toWarehouseId: string | null;
  toLocationId: string | null;
  change: number;
  movementType: StockMovementType;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  customerType: "walkin" | "regular" | "business";
  /** GST status of the customer recorded in the master (B2B vs B2C). */
  gstRegistrationType: GstPartyRegistrationType;
  /** State used as place of supply; falls back to `state` when empty. */
  placeOfSupplyState: string | null;
  creditLimit: number | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  notes: string | null;
  openingBalance: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  /** GST status of the supplier recorded in the master. */
  gstRegistrationType: GstPartyRegistrationType;
  /** State used as place of supply; falls back to `state` when empty. */
  placeOfSupplyState: string | null;
  paymentTerms: string | null;
  notes: string | null;
  openingBalance: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentMode {
  id: string;
  businessId: string;
  code: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseReceipt {
  id: string;
  businessId: string;
  purchaseOrderId: string | null;
  warehouseId: string | null;
  locationId: string | null;
  receiptNo: string;
  receivedAt: string;
  notes: string | null;
  items: Array<{
    productId: string;
    variantId: string | null;
    batchId?: string | null;
    quantity: number;
    freeQuantity?: number;
    unitCost: number;
  }>;
  createdAt: string;
}

export interface PurchaseReturn {
  id: string;
  businessId: string;
  purchaseInvoiceId: string | null;
  supplierId: string | null;
  returnNo: string;
  returnDate: string;
  reason: string | null;
  total: number;
  notes: string | null;
  items: Array<{
    productId: string;
    variantId: string | null;
    batchId?: string | null;
    quantity: number;
    freeQuantity?: number;
    unitCost: number;
  }>;
  createdAt: string;
}

export interface SalesReturn {
  id: string;
  businessId: string;
  salesInvoiceId: string | null;
  customerId: string | null;
  returnNo: string;
  returnDate: string;
  reason: string | null;
  total: number;
  notes: string | null;
  items: Array<{ productId: string; variantId: string | null; quantity: number; unitPrice: number }>;
  createdAt: string;
}

export interface LineItem {
  productId: string;
  variantId?: string | null;
  batchId?: string | null;
  quantity: number;
  /** Purchase scheme mode: normal, deal (total includes deal), or free_qty (manual additional free). */
  purchaseScheme?: "normal" | "deal" | "free_qty";
  /** Bonus/free quantity from MARG-style purchase deals or manual free qty. */
  freeQuantity?: number;
  /** Free quantity converted into base stock units. */
  freeBaseQuantity?: number | null;
  /** Total received quantity in the entered purchase unit (billed + free/deal). */
  totalReceivedQuantity?: number | null;
  /** Effective landing rate per base stock unit after deals, discounts, and ITC policy. */
  effectiveLandingRate?: number | null;
  /** Optional deal/scheme label (e.g. "10+2"). */
  dealLabel?: string | null;
  unitPrice: number;
  gstRate: number;
  discount: number;
  taxableAmount: number;
  taxAmount: number;
  amount: number;
  saleUnit?: string | null;
  baseQuantity?: number | null;
  receivedQuantity?: number;
  /** Supply classification captured on the document line. */
  gstSupplyType?: GstSupplyType | null;
  hsn?: string | null;
}

export interface PurchaseOrder {
  id: string;
  businessId: string;
  orderNo: string;
  supplierId: string | null;
  warehouseId: string | null;
  orderDate: string;
  expectedDate: string | null;
  status: string;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  notes: string | null;
  items: LineItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseInvoice {
  id: string;
  businessId: string;
  billNo: string;
  supplierId: string | null;
  purchaseOrderId: string | null;
  invoiceDate: string;
  dueDate: string | null;
  status: string;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  paidAmount: number;
  notes: string | null;
  items: LineItem[];
  /** GST document snapshot recorded from the supplier bill. */
  gstDocumentType?: GstDocumentType;
  placeOfSupplyState?: string | null;
  supplierGstin?: string | null;
  gstRegistrationSnapshot?: GstRegistrationType | null;
  intraState?: boolean;
  reverseCharge?: boolean;
  itcEligible?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SalesInvoiceStatus =
  | "draft"
  | "completed"
  | "paid"
  | "partial"
  | "cancelled"
  | "returned";

export type RecipientClassification =
  | "b2b_regular"
  | "b2b_composition"
  | "b2c_unregistered"
  | "b2c_walkin_named"
  | "b2c_walkin_anonymous";

export interface SalesInvoice {
  id: string;
  businessId: string;
  invoiceNo: string;
  customerId: string | null;
  invoiceDate: string;
  dueDate: string | null;
  status: SalesInvoiceStatus;
  subtotal: number;
  discount: number;
  taxTotal: number;
  total: number;
  paidAmount: number;
  paymentMode: string | null;
  notes: string | null;
  items: LineItem[];
  /** GST document snapshot captured when the invoice was issued. */
  gstDocumentType?: GstDocumentType;
  placeOfSupplyState?: string | null;
  gstRegistrationSnapshot?: GstRegistrationType | null;
  intraState?: boolean;
  reverseCharge?: boolean;
  /** Party & B2B/B2C snapshot captured at billing time (supports named walk-ins without customer master). */
  partyNameSnapshot?: string | null;
  partyPhoneSnapshot?: string | null;
  partyAddressSnapshot?: string | null;
  partyGstinSnapshot?: string | null;
  partyRegistrationTypeSnapshot?: string | null;
  partyStateSnapshot?: string | null;
  placeOfSupplySnapshot?: string | null;
  recipientClassificationSnapshot?: RecipientClassification | string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PaymentStatus = "posted" | "cancelled";

export interface PaymentAllocation {
  id: string;
  businessId: string;
  paymentId: string;
  salesInvoiceId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
  createdAt: string;
}

export interface Payment {
  id: string;
  businessId: string;
  documentNo?: string | null;
  direction: "in" | "out";
  partyType: "customer" | "supplier";
  partyId: string | null;
  salesInvoiceId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
  mode: string;
  reference: string | null;
  paymentDate: string;
  notes: string | null;
  status?: PaymentStatus;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  createdBy?: string | null;
  allocations?: PaymentAllocation[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  businessId: string;
  userId: string | null;
  title: string;
  description?: string;
  type: "info" | "success" | "warning" | "error";
  href?: string;
  read: boolean;
  timestamp: string;
}

/** GST tax line on an invoice, split per rate. */
export interface GstLine {
  rate: number;
  taxableAmount: number;
  taxAmount: number;
  /** Central GST share (half of tax when intra-state). */
  cgst: number;
  /** State GST share (half of tax when intra-state). */
  sgst: number;
  /** Integrated GST (full tax when inter-state). */
  igst: number;
}

export interface InvoiceTotals {
  subtotal: number;
  /** Sum of line-item discounts, applied before invoice discount and GST. */
  itemDiscount: number;
  /** Invoice-level discount, applied after item discounts and before GST. */
  discount: number;
  taxableAmount: number;
  taxAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  /** Per-rate GST breakdown. */
  gstLines: GstLine[];
  /** Intra-state if true (CGST+SGST), inter-state if false (IGST). */
  intraState: boolean;
}

export interface ReportPeriod {
  from: string;
  to: string;
}

export interface SalesReportRow {
  invoiceNo: string;
  invoiceDate: string;
  customerId: string | null;
  customerName: string;
  total: number;
  taxTotal: number;
  status: SalesInvoiceStatus;
}

export interface StockReportRow {
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  quantity: number;
  purchasePrice: number;
  stockValue: number;
  lowStockThreshold: number;
}

export interface GstReportRow {
  invoiceNo: string;
  invoiceDate: string;
  customerName: string;
  customerGstin: string | null;
  documentType: GstDocumentType;
  placeOfSupplyState: string | null;
  reverseCharge: boolean;
  taxableAmount: number;
  taxAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export type EinvoiceStatus = "pending" | "generated" | "cancelled" | "failed";
export type EwayBillStatus = "pending" | "generated" | "cancelled" | "failed";
export type GstIrpDocumentKind = "sales_invoice" | "sales_return";
export type GstIrpEnvironment = "sandbox" | "production";

export interface GstEinvoiceRecord {
  id: string;
  businessId: string;
  documentKind: GstIrpDocumentKind;
  documentId: string;
  documentNo: string;
  documentDate: string;
  status: EinvoiceStatus;
  irn: string | null;
  ackNo: string | null;
  ackDate: string | null;
  signedQrCode: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  lastError: string | null;
  requestHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GstEwayBillRecord {
  id: string;
  businessId: string;
  documentKind: GstIrpDocumentKind;
  documentId: string;
  documentNo: string;
  documentDate: string;
  status: EwayBillStatus;
  ewbNo: string | null;
  ewbDate: string | null;
  validUpto: string | null;
  transMode: string | null;
  transDocNo: string | null;
  transDocDate: string | null;
  vehicleNo: string | null;
  transDistance: number | null;
  fromPlace: string | null;
  toPlace: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  lastError: string | null;
  requestHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GstIrpCredentialPublic {
  configured: boolean;
  provider: string;
  environment: GstIrpEnvironment;
  gstin: string | null;
  usernameMasked: string | null;
  lastValidatedAt: string | null;
  lastError: string | null;
}

export interface GstComplianceAttempt {
  id: string;
  businessId: string;
  kind: "einvoice" | "ewaybill";
  documentKind: GstIrpDocumentKind;
  documentId: string;
  action: string;
  status: "queued" | "success" | "failed";
  error: string | null;
  createdAt: string;
}
