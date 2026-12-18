/**
 * Supabase database type definitions, matching `supabase/migrations/`.
 * Keep in sync with the migrations when the schema changes.
 */

export type Role = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export type Permission = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export type RolePermission = {
  role_id: string;
  permission_id: string;
}

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  username: string | null;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export type BusinessInvitation = {
  id: string;
  business_id: string;
  email: string;
  full_name: string;
  role_slug: string;
  invited_by: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export type Business = {
  id: string;
  name: string;
  legal_name: string | null;
  type: string;
  logo_url: string | null;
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
  gst_registration_type?: string;
  currency: string;
  financial_year: string;
  invoice_prefix: string;
  invoice_start_number: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BusinessMember = {
  business_id: string;
  user_id: string;
  role_id: string | null;
  is_owner: boolean;
  created_at: string;
}

export type BusinessSetting = {
  business_id: string;
  key: string;
  value: unknown;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type AuditLog = {
  id: string;
  business_id: string | null;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export type Category = {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type Unit = {
  id: string;
  business_id: string;
  name: string;
  code: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type Brand = {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type Warehouse = {
  id: string;
  business_id: string;
  name: string;
  code: string;
  address: string | null;
  state?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type StockLocation = {
  id: string;
  business_id: string;
  warehouse_id: string;
  parent_id: string | null;
  name: string;
  code: string;
  kind?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type WarehouseUser = {
  warehouse_id: string;
  user_id: string;
  created_at: string;
}

export type ProductVariant = {
  id: string;
  business_id: string;
  product_id: string;
  sku: string | null;
  barcode: string | null;
  attributes: Record<string, unknown>;
  sale_price: number | null;
  purchase_price: number | null;
  mrp: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ProductImage = {
  id: string;
  business_id: string;
  product_id: string;
  variant_id: string | null;
  storage_path: string;
  url: string;
  position: number;
  is_primary: boolean;
  created_at: string;
}

export type Product = {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  unit: string;
  pack_unit?: string | null;
  pack_unit_id?: string | null;
  units_per_pack?: number;
  min_sale_qty?: number;
  max_sale_qty?: number | null;
  allow_base_sale?: boolean;
  allow_pack_sale?: boolean;
  allow_pack_purchase?: boolean;
  fixed_packing?: boolean;
  attributes: Record<string, unknown>;
  gst_rate: number;
  hsn: string | null;
  purchase_price: number;
  sale_price: number;
  mrp: number | null;
  low_stock_threshold: number;
  min_stock: number;
  max_stock: number | null;
  reorder_level: number;
  track_inventory: boolean;
  taxable: boolean;
  gst_supply_type?: string | null;
  reverse_charge?: boolean;
  product_status: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ProductBatch = {
  id: string;
  business_id: string;
  product_id: string;
  batch_no: string;
  manufacturing_date?: string | null;
  expiry_date: string | null;
  mrp: number | null;
  purchase_price: number | null;
  supplier_id?: string | null;
  purchase_invoice_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type Customer = {
  id: string;
  business_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  customer_type: string;
  gst_registration_type?: string;
  place_of_supply_state?: string | null;
  credit_limit: number | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  notes: string | null;
  opening_balance: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type Supplier = {
  id: string;
  business_id: string;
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
  gst_registration_type?: string;
  place_of_supply_state?: string | null;
  payment_terms: string | null;
  notes: string | null;
  opening_balance: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type PaymentMode = {
  id: string;
  business_id: string;
  code: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type DocumentSequence = {
  business_id: string;
  kind: string;
  prefix: string;
  last_number: number;
}

export type PurchaseReceipt = {
  id: string;
  business_id: string;
  purchase_order_id: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  receipt_no: string;
  received_at: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type PurchaseReceiptItem = {
  id: string;
  receipt_id: string;
  product_id: string | null;
  variant_id: string | null;
  quantity: number;
  unit_cost: number;
}

export type PurchaseReturn = {
  id: string;
  business_id: string;
  purchase_invoice_id: string | null;
  supplier_id: string | null;
  return_no: string;
  return_date: string;
  reason: string | null;
  total: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type PurchaseReturnItem = {
  id: string;
  return_id: string;
  product_id: string | null;
  variant_id: string | null;
  batch_id?: string | null;
  quantity: number;
  free_quantity?: number | null;
  unit_cost: number;
}

export type SalesReturn = {
  id: string;
  business_id: string;
  sales_invoice_id: string | null;
  customer_id: string | null;
  return_no: string;
  return_date: string;
  reason: string | null;
  total: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type SalesReturnItem = {
  id: string;
  return_id: string;
  product_id: string | null;
  variant_id: string | null;
  quantity: number;
  unit_price: number;
}

export type StockLedger = {
  id: string;
  business_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  to_warehouse_id: string | null;
  to_location_id: string | null;
  change: number;
  movement_type: string;
  reason: string;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export type ProductStockView = {
  business_id: string;
  product_id: string;
  quantity: number;
  last_movement_at: string | null;
}

export type StockBalanceView = {
  business_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  quantity: number;
  last_movement_at: string | null;
}

export type StockTransfer = {
  id: string;
  business_id: string;
  transfer_no: string;
  status: string;
  from_warehouse_id: string;
  from_location_id: string | null;
  to_warehouse_id: string;
  to_location_id: string | null;
  requested_by: string | null;
  dispatched_by: string | null;
  received_by: string | null;
  requested_at: string;
  dispatched_at: string | null;
  received_at: string | null;
  notes: string | null;
  shortage_reason: string | null;
  created_at: string;
  updated_at: string;
}

export type StockTransferItem = {
  id: string;
  transfer_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  quantity: number;
  dispatched_quantity: number;
  received_quantity: number;
  shortage_quantity: number;
  unit: string | null;
  notes: string | null;
}

export type StockAdjustment = {
  id: string;
  business_id: string;
  adjustment_no: string;
  status: string;
  reason: string;
  warehouse_id: string | null;
  location_id: string | null;
  notes: string | null;
  requested_by: string | null;
  approved_by: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type StockAdjustmentItem = {
  id: string;
  adjustment_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  change: number;
  unit: string | null;
  notes: string | null;
}

export type StockCount = {
  id: string;
  business_id: string;
  count_no: string;
  status: string;
  warehouse_id: string;
  location_id: string | null;
  notes: string | null;
  counted_by: string | null;
  approved_by: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type StockCountItem = {
  id: string;
  count_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  system_quantity: number;
  counted_quantity: number | null;
  unit: string | null;
  notes: string | null;
}

export type StockReservation = {
  id: string;
  business_id: string;
  product_id: string;
  variant_id: string | null;
  batch_id: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  quantity: number;
  status: string;
  reference_type: string;
  reference_id: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type ProductSerial = {
  id: string;
  business_id: string;
  product_id: string;
  variant_id: string | null;
  serial_no: string;
  imei: string | null;
  warranty_months: number | null;
  warranty_expires_on: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  batch_id: string | null;
  status: string;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
  updated_at: string;
}

export type PurchaseOrder = {
  id: string;
  business_id: string;
  order_no: string;
  supplier_id: string | null;
  warehouse_id: string | null;
  order_date: string;
  expected_date: string | null;
  status: string;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type PurchaseOrderItem = {
  id: string;
  purchase_order_id: string;
  product_id: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  amount: number;
  received_quantity: number;
}

export type PurchaseInvoice = {
  id: string;
  business_id: string;
  bill_no: string;
  supplier_id: string | null;
  purchase_order_id: string | null;
  invoice_date: string;
  due_date: string | null;
  status: string;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  paid_amount: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  gst_document_type?: string;
  place_of_supply_state?: string | null;
  supplier_gstin?: string | null;
  gst_registration_snapshot?: string | null;
  intra_state?: boolean;
  reverse_charge?: boolean;
  itc_eligible?: boolean;
}

export type PurchaseInvoiceItem = {
  id: string;
  purchase_invoice_id: string;
  product_id: string | null;
  batch_id: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  discount?: number;
  taxable_amount?: number;
  tax_amount?: number;
  amount: number;
  sale_unit: string | null;
  base_quantity: number | null;
  purchase_scheme?: string | null;
  free_quantity?: number | null;
  free_base_quantity?: number | null;
  total_received_quantity?: number | null;
  effective_landing_rate?: number | null;
  deal_label?: string | null;
  gst_supply_type?: string | null;
  hsn?: string | null;
  itc_eligible?: boolean;
}

export type SalesInvoice = {
  id: string;
  business_id: string;
  invoice_no: string;
  customer_id: string | null;
  invoice_date: string;
  due_date: string | null;
  status: string;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  paid_amount: number;
  payment_mode: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  gst_document_type?: string;
  place_of_supply_state?: string | null;
  gst_registration_snapshot?: string | null;
  intra_state?: boolean;
  reverse_charge?: boolean;
  party_name_snapshot?: string | null;
  party_phone_snapshot?: string | null;
  party_address_snapshot?: string | null;
  party_gstin_snapshot?: string | null;
  party_registration_type_snapshot?: string | null;
  party_state_snapshot?: string | null;
  place_of_supply_snapshot?: string | null;
  recipient_classification_snapshot?: string | null;
}

export type SalesInvoiceItem = {
  id: string;
  sales_invoice_id: string;
  product_id: string | null;
  batch_id: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  discount: number;
  taxable_amount: number;
  tax_amount: number;
  amount: number;
  sale_unit: string | null;
  base_quantity: number | null;
  purchase_scheme?: string | null;
  free_quantity?: number | null;
  free_base_quantity?: number | null;
  total_received_quantity?: number | null;
  effective_landing_rate?: number | null;
  deal_label?: string | null;
  gst_supply_type?: string | null;
  hsn?: string | null;
};

export type Quotation = {
  id: string;
  business_id: string;
  quotation_no: string;
  customer_id: string | null;
  party_name: string;
  party_gstin: string | null;
  party_phone: string | null;
  party_email: string | null;
  quotation_date: string;
  valid_until: string | null;
  status: string;
  format: string;
  template_id: string | null;
  title: string | null;
  intro: string | null;
  scope: string | null;
  timeline: string | null;
  assumptions: string | null;
  terms_and_conditions: string | null;
  notes: string | null;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  intra_state: boolean;
  place_of_supply_state: string | null;
  gst_registration_snapshot: string | null;
  converted_sales_invoice_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type QuotationItem = {
  id: string;
  quotation_id: string;
  product_id: string | null;
  name: string;
  description: string | null;
  sku: string | null;
  hsn: string | null;
  quantity: number;
  unit: string | null;
  unit_price: number;
  gst_rate: number;
  discount: number;
  taxable_amount: number;
  tax_amount: number;
  amount: number;
  gst_supply_type: string | null;
  sort_order: number;
};

export type Payment = {
  id: string;
  business_id: string;
  document_no: string | null;
  direction: string;
  party_type: string;
  party_id: string | null;
  sales_invoice_id: string | null;
  purchase_invoice_id: string | null;
  amount: number;
  mode: string;
  reference: string | null;
  payment_date: string;
  notes: string | null;
  status: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  created_by: string | null;
  created_at: string;
}

export type PaymentAllocation = {
  id: string;
  business_id: string;
  payment_id: string;
  sales_invoice_id: string | null;
  purchase_invoice_id: string | null;
  amount: number;
  created_at: string;
}

export type Notification = {
  id: string;
  business_id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  type: string;
  href: string | null;
  read: boolean;
  created_at: string;
}

export type GstIrpCredential = {
  business_id: string;
  provider: string;
  environment: string;
  gstin: string | null;
  username: string | null;
  secret_ciphertext: string | null;
  secret_iv: string | null;
  last_validated_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export type GstEinvoice = {
  id: string;
  business_id: string;
  document_kind: string;
  document_id: string;
  document_no: string;
  document_date: string;
  status: string;
  irn: string | null;
  ack_no: string | null;
  ack_date: string | null;
  signed_qr_code: string | null;
  cancel_reason: string | null;
  cancelled_at: string | null;
  last_error: string | null;
  request_hash: string | null;
  payload: Record<string, unknown>;
  response: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export type GstEwayBill = {
  id: string;
  business_id: string;
  document_kind: string;
  document_id: string;
  document_no: string;
  document_date: string;
  status: string;
  ewb_no: string | null;
  ewb_date: string | null;
  valid_upto: string | null;
  trans_mode: string | null;
  trans_doc_no: string | null;
  trans_doc_date: string | null;
  vehicle_no: string | null;
  trans_distance: number | null;
  from_place: string | null;
  to_place: string | null;
  cancel_reason: string | null;
  cancelled_at: string | null;
  last_error: string | null;
  request_hash: string | null;
  payload: Record<string, unknown>;
  response: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export type GstComplianceAttempt = {
  id: string;
  business_id: string;
  kind: string;
  document_kind: string;
  document_id: string;
  action: string;
  status: string;
  request_hash: string | null;
  error: string | null;
  response: Record<string, unknown>;
  created_at: string;
}

export type Database = {
  public: {
    Tables: {
      roles: {
        Row: Role;
        Insert: Partial<Role> & { name: string; slug: string };
        Update: Partial<Role>;
        Relationships: [];
      };
      permissions: {
        Row: Permission;
        Insert: Partial<Permission> & { slug: string; name: string };
        Update: Partial<Permission>;
        Relationships: [];
      };
      role_permissions: {
        Row: RolePermission;
        Insert: RolePermission;
        Update: Partial<RolePermission>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      businesses: {
        Row: Business;
        Insert: Partial<Business> & { name: string };
        Update: Partial<Business>;
        Relationships: [];
      };
      business_members: {
        Row: BusinessMember;
        Insert: Partial<BusinessMember> & { business_id: string; user_id: string };
        Update: Partial<BusinessMember>;
        Relationships: [];
      };
      business_settings: {
        Row: BusinessSetting;
        Insert: Partial<BusinessSetting> & { business_id: string; key: string };
        Update: Partial<BusinessSetting>;
        Relationships: [];
      };
      business_invitations: {
        Row: BusinessInvitation;
        Insert: Partial<BusinessInvitation> & { business_id: string; email: string; role_slug: string };
        Update: Partial<BusinessInvitation>;
        Relationships: [];
      };
      audit_logs: {
        Row: AuditLog;
        Insert: Partial<AuditLog> & { action: string };
        Update: Partial<AuditLog>;
        Relationships: [];
      };
      categories: {
        Row: Category;
        Insert: Partial<Category> & { business_id: string; name: string };
        Update: Partial<Category>;
        Relationships: [];
      };
      units: {
        Row: Unit;
        Insert: Partial<Unit> & { business_id: string; name: string; code: string };
        Update: Partial<Unit>;
        Relationships: [];
      };
      brands: {
        Row: Brand;
        Insert: Partial<Brand> & { business_id: string; name: string };
        Update: Partial<Brand>;
        Relationships: [];
      };
      warehouses: {
        Row: Warehouse;
        Insert: Partial<Warehouse> & { business_id: string; name: string; code: string };
        Update: Partial<Warehouse>;
        Relationships: [];
      };
      stock_locations: {
        Row: StockLocation;
        Insert: Partial<StockLocation> & { business_id: string; warehouse_id: string; name: string; code: string };
        Update: Partial<StockLocation>;
        Relationships: [];
      };
      warehouse_users: {
        Row: WarehouseUser;
        Insert: Partial<WarehouseUser> & { warehouse_id: string; user_id: string };
        Update: Partial<WarehouseUser>;
        Relationships: [];
      };
      product_variants: {
        Row: ProductVariant;
        Insert: Partial<ProductVariant> & { business_id: string; product_id: string };
        Update: Partial<ProductVariant>;
        Relationships: [];
      };
      product_images: {
        Row: ProductImage;
        Insert: Partial<ProductImage> & { business_id: string; product_id: string; storage_path: string; url: string };
        Update: Partial<ProductImage>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: Partial<Product> & { business_id: string; name: string };
        Update: Partial<Product>;
        Relationships: [];
      };
      product_batches: {
        Row: ProductBatch;
        Insert: Partial<ProductBatch> & { business_id: string; product_id: string; batch_no: string };
        Update: Partial<ProductBatch>;
        Relationships: [];
      };
      customers: {
        Row: Customer;
        Insert: Partial<Customer> & { business_id: string; name: string };
        Update: Partial<Customer>;
        Relationships: [];
      };
      suppliers: {
        Row: Supplier;
        Insert: Partial<Supplier> & { business_id: string; name: string };
        Update: Partial<Supplier>;
        Relationships: [];
      };
      stock_ledger: {
        Row: StockLedger;
        Insert: Partial<StockLedger> & { business_id: string; product_id: string; change: number };
        Update: Partial<StockLedger>;
        Relationships: [];
      };
      purchase_orders: {
        Row: PurchaseOrder;
        Insert: Partial<PurchaseOrder> & { business_id: string; order_no: string };
        Update: Partial<PurchaseOrder>;
        Relationships: [];
      };
      purchase_order_items: {
        Row: PurchaseOrderItem;
        Insert: Partial<PurchaseOrderItem> & { purchase_order_id: string; product_id: string };
        Update: Partial<PurchaseOrderItem>;
        Relationships: [];
      };
      purchase_invoices: {
        Row: PurchaseInvoice;
        Insert: Partial<PurchaseInvoice> & { business_id: string; bill_no: string };
        Update: Partial<PurchaseInvoice>;
        Relationships: [];
      };
      purchase_invoice_items: {
        Row: PurchaseInvoiceItem;
        Insert: Partial<PurchaseInvoiceItem> & { purchase_invoice_id: string; product_id: string };
        Update: Partial<PurchaseInvoiceItem>;
        Relationships: [];
      };
      sales_invoices: {
        Row: SalesInvoice;
        Insert: Partial<SalesInvoice> & { business_id: string; invoice_no: string };
        Update: Partial<SalesInvoice>;
        Relationships: [];
      };
      sales_invoice_items: {
        Row: SalesInvoiceItem;
        Insert: Partial<SalesInvoiceItem> & { sales_invoice_id: string; product_id: string };
        Update: Partial<SalesInvoiceItem>;
        Relationships: [];
      };
      quotations: {
        Row: Quotation;
        Insert: Partial<Quotation> & { business_id: string; quotation_no: string };
        Update: Partial<Quotation>;
        Relationships: [];
      };
      quotation_items: {
        Row: QuotationItem;
        Insert: Partial<QuotationItem> & { quotation_id: string };
        Update: Partial<QuotationItem>;
        Relationships: [];
      };
      payments: {
        Row: Payment;
        Insert: Partial<Payment> & { business_id: string; direction: string };
        Update: Partial<Payment>;
        Relationships: [];
      };
      payment_allocations: {
        Row: PaymentAllocation;
        Insert: Partial<PaymentAllocation> & { business_id: string; payment_id: string; amount: number };
        Update: Partial<PaymentAllocation>;
        Relationships: [];
      };
      notifications: {
        Row: Notification;
        Insert: Partial<Notification> & { business_id: string; title: string };
        Update: Partial<Notification>;
        Relationships: [];
      };
      payment_modes: {
        Row: PaymentMode;
        Insert: Partial<PaymentMode> & { business_id: string; code: string; name: string };
        Update: Partial<PaymentMode>;
        Relationships: [];
      };
      document_sequences: {
        Row: DocumentSequence;
        Insert: DocumentSequence;
        Update: Partial<DocumentSequence>;
        Relationships: [];
      };
      purchase_receipts: {
        Row: PurchaseReceipt;
        Insert: Partial<PurchaseReceipt> & { business_id: string; receipt_no: string };
        Update: Partial<PurchaseReceipt>;
        Relationships: [];
      };
      purchase_receipt_items: {
        Row: PurchaseReceiptItem;
        Insert: Partial<PurchaseReceiptItem> & { receipt_id: string };
        Update: Partial<PurchaseReceiptItem>;
        Relationships: [];
      };
      purchase_returns: {
        Row: PurchaseReturn;
        Insert: Partial<PurchaseReturn> & { business_id: string; return_no: string };
        Update: Partial<PurchaseReturn>;
        Relationships: [];
      };
      purchase_return_items: {
        Row: PurchaseReturnItem;
        Insert: Partial<PurchaseReturnItem> & { return_id: string };
        Update: Partial<PurchaseReturnItem>;
        Relationships: [];
      };
      sales_returns: {
        Row: SalesReturn;
        Insert: Partial<SalesReturn> & { business_id: string; return_no: string };
        Update: Partial<SalesReturn>;
        Relationships: [];
      };
      sales_return_items: {
        Row: SalesReturnItem;
        Insert: Partial<SalesReturnItem> & { return_id: string };
        Update: Partial<SalesReturnItem>;
        Relationships: [];
      };
      gst_irp_credentials: {
        Row: GstIrpCredential;
        Insert: Partial<GstIrpCredential> & { business_id: string };
        Update: Partial<GstIrpCredential>;
        Relationships: [];
      };
      gst_einvoices: {
        Row: GstEinvoice;
        Insert: Partial<GstEinvoice> & { business_id: string; document_kind: string; document_id: string; document_no: string; document_date: string };
        Update: Partial<GstEinvoice>;
        Relationships: [];
      };
      gst_eway_bills: {
        Row: GstEwayBill;
        Insert: Partial<GstEwayBill> & { business_id: string; document_kind: string; document_id: string; document_no: string; document_date: string };
        Update: Partial<GstEwayBill>;
        Relationships: [];
      };
      gst_compliance_attempts: {
        Row: GstComplianceAttempt;
        Insert: Partial<GstComplianceAttempt> & { business_id: string; kind: string; document_kind: string; document_id: string; action: string };
        Update: Partial<GstComplianceAttempt>;
        Relationships: [];
      };
      stock_transfers: {
        Row: StockTransfer;
        Insert: Partial<StockTransfer> & { business_id: string; transfer_no: string; from_warehouse_id: string; to_warehouse_id: string };
        Update: Partial<StockTransfer>;
        Relationships: [];
      };
      stock_transfer_items: {
        Row: StockTransferItem;
        Insert: Partial<StockTransferItem> & { transfer_id: string; product_id: string; quantity: number };
        Update: Partial<StockTransferItem>;
        Relationships: [];
      };
      stock_adjustments: {
        Row: StockAdjustment;
        Insert: Partial<StockAdjustment> & { business_id: string; adjustment_no: string; reason: string };
        Update: Partial<StockAdjustment>;
        Relationships: [];
      };
      stock_adjustment_items: {
        Row: StockAdjustmentItem;
        Insert: Partial<StockAdjustmentItem> & { adjustment_id: string; product_id: string; change: number };
        Update: Partial<StockAdjustmentItem>;
        Relationships: [];
      };
      stock_counts: {
        Row: StockCount;
        Insert: Partial<StockCount> & { business_id: string; count_no: string; warehouse_id: string };
        Update: Partial<StockCount>;
        Relationships: [];
      };
      stock_count_items: {
        Row: StockCountItem;
        Insert: Partial<StockCountItem> & { count_id: string; product_id: string };
        Update: Partial<StockCountItem>;
        Relationships: [];
      };
      stock_reservations: {
        Row: StockReservation;
        Insert: Partial<StockReservation> & { business_id: string; product_id: string; quantity: number; reference_type: string; reference_id: string };
        Update: Partial<StockReservation>;
        Relationships: [];
      };
      product_serials: {
        Row: ProductSerial;
        Insert: Partial<ProductSerial> & { business_id: string; product_id: string; serial_no: string };
        Update: Partial<ProductSerial>;
        Relationships: [];
      };
    };
    Views: {
      product_stock: {
        Row: ProductStockView;
        Relationships: [];
      };
      stock_balances: {
        Row: StockBalanceView;
        Relationships: [];
      };
    };
    Functions: {
      next_document_number: {
        Args: { p_business: string; p_kind: string; p_prefix: string };
        Returns: string;
      };
      is_username_available: {
        Args: { p_username: string };
        Returns: boolean;
      };
      resolve_login_email: {
        Args: { p_identifier: string };
        Returns: string | null;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}
