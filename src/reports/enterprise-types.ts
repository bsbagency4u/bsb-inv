import type { ReportCell, ReportColumn, ReportRow, ReportSummaryItem } from "./types";

export type EnterpriseReportCategory =
  | "sales"
  | "sales-returns"
  | "purchases"
  | "purchase-returns"
  | "pharmacy"
  | "inventory"
  | "parties"
  | "gst"
  | "payments"
  | "analytics";

export type EnterpriseFilterKey =
  | "dateRange"
  | "docNoRange"
  | "status"
  | "includeCancelled"
  | "includeDrafts"
  | "partySearch"
  | "customerId"
  | "supplierId"
  | "gstin"
  | "registrationType"
  | "b2bB2c"
  | "cashCredit"
  | "paymentMode"
  | "productId"
  | "categoryId"
  | "brandId"
  | "salt"
  | "hsn"
  | "gstRate"
  | "batchId"
  | "warehouseId"
  | "locationId"
  | "doctorName"
  | "cashierId"
  | "dealMode"
  | "viewMode"
  | "search";

export interface EnterpriseOption {
  value: string;
  label: string;
}

export interface EnterpriseReportColumn extends ReportColumn {
  drillDownHrefKey?: string;
  defaultHidden?: boolean;
}

export interface EnterpriseReportDefinition {
  key: string;
  title: string;
  category: EnterpriseReportCategory;
  description: string;
  dataSource: string;
  route: string;
  filters: EnterpriseFilterKey[];
  columns: EnterpriseReportColumn[];
  groupByOptions?: EnterpriseOption[];
  viewModeOptions?: EnterpriseOption[];
  defaultSortBy?: string;
  defaultSortDir?: "asc" | "desc";
  requiredPermission?: string;
  supportsExport: ("csv" | "excel" | "print" | "pdf")[];
}

export interface EnterpriseReportQuery {
  reportKey: string;
  from: string;
  to: string;
  docNoFrom?: string | null;
  docNoTo?: string | null;
  status?: string | null;
  includeCancelled?: boolean;
  includeDrafts?: boolean;
  partySearch?: string | null;
  customerId?: string | null;
  supplierId?: string | null;
  gstin?: string | null;
  registrationType?: string | null;
  b2bB2c?: string | null;
  cashCredit?: string | null;
  paymentMode?: string | null;
  productId?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  salt?: string | null;
  hsn?: string | null;
  gstRate?: string | null;
  batchId?: string | null;
  warehouseId?: string | null;
  locationId?: string | null;
  doctorName?: string | null;
  cashierId?: string | null;
  dealMode?: string | null;
  viewMode?: string | null;
  search?: string | null;
  groupBy?: string | null;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page: number;
  pageSize: number;
}

export type EnterpriseReportRow = Record<string, ReportCell | undefined> & {
  _href?: string | null;
  _groupKey?: string | null;
};

export interface EnterpriseReportResult {
  reportKey: string;
  title: string;
  description: string;
  columns: EnterpriseReportColumn[];
  rows: EnterpriseReportRow[];
  totals: Record<string, number>;
  summary: ReportSummaryItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  groupBy?: string | null;
}

export interface EnterpriseFilterOptions {
  customers: EnterpriseOption[];
  suppliers: EnterpriseOption[];
  products: EnterpriseOption[];
  categories: EnterpriseOption[];
  brands: EnterpriseOption[];
  warehouses: EnterpriseOption[];
  locations: EnterpriseOption[];
  batches: EnterpriseOption[];
  paymentModes: EnterpriseOption[];
  cashiers: EnterpriseOption[];
  doctors: EnterpriseOption[];
  salts: EnterpriseOption[];
  hsns: EnterpriseOption[];
  gstRates: EnterpriseOption[];
}

export type CustomReportSource =
  | "sales"
  | "sales_items"
  | "purchases"
  | "purchase_items"
  | "sales_returns"
  | "purchase_returns"
  | "payments"
  | "stock_balances";

export interface CustomReportConfig {
  id: string;
  name: string;
  source: CustomReportSource;
  dimensions: string[];
  metrics: string[];
  visibleColumns: string[];
  groupBy?: string | null;
  sortBy?: string | null;
  sortDir?: "asc" | "desc";
  from: string;
  to: string;
  b2bB2c?: string | null;
  cashCredit?: string | null;
  search?: string | null;
  createdAt: string;
}

export type { ReportCell, ReportColumn, ReportRow, ReportSummaryItem };
