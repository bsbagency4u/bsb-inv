export type AccountGroup = "asset" | "liability" | "equity" | "income" | "expense";

export type NormalBalance = "debit" | "credit";

export type SystemAccountRole =
  | "cash_in_hand"
  | "bank_default"
  | "accounts_receivable"
  | "inventory_asset"
  | "input_cgst"
  | "input_sgst"
  | "input_igst"
  | "supplier_advances"
  | "fixed_assets"
  | "accounts_payable"
  | "output_cgst"
  | "output_sgst"
  | "output_igst"
  | "customer_advances"
  | "owner_capital"
  | "retained_earnings"
  | "sales_revenue"
  | "discount_received"
  | "cogs"
  | "purchase_expense"
  | "discount_allowed"
  | "bank_charges"
  | "depreciation_expense"
  | "round_off"
  | "stock_adjustment";

export interface Account {
  id: string;
  businessId: string;
  code: string;
  name: string;
  accountGroup: AccountGroup;
  subgroup: string;
  parentId: string | null;
  normalBalance: NormalBalance;
  systemRole: SystemAccountRole | null;
  isSystem: boolean;
  reconciliationRequired: boolean;
  openingBalance: number;
  openingBalanceType: NormalBalance;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type VoucherType =
  | "payment"
  | "receipt"
  | "contra"
  | "journal"
  | "debit_note"
  | "credit_note"
  | "expense"
  | "opening_balance"
  | "bank_charges"
  | "fixed_asset_purchase"
  | "fixed_asset_disposal"
  | "depreciation"
  | "loan_interest"
  | "recurring"
  | "sales"
  | "purchase"
  | "sales_return"
  | "purchase_return";

export type JournalEntryStatus =
  | "draft"
  | "pending_approval"
  | "posted"
  | "reversed"
  | "cancelled";

export interface JournalLine {
  id: string;
  businessId: string;
  journalEntryId: string;
  accountId: string;
  debit: number;
  credit: number;
  partyType: "customer" | "supplier" | null;
  partyId: string | null;
  costCentreId: string | null;
  description: string | null;
  lineOrder: number;
}

export interface JournalEntry {
  id: string;
  businessId: string;
  voucherNo: string;
  voucherType: VoucherType;
  voucherDate: string;
  financialYear: string;
  referenceNo: string | null;
  narration: string | null;
  status: JournalEntryStatus;
  sourceType: string | null;
  sourceId: string | null;
  postingEvent: string | null;
  reversalOfId: string | null;
  reversalReason: string | null;
  branchName: string | null;
  createdBy: string | null;
  approvedBy: string | null;
  postedAt: string | null;
  lines: JournalLine[];
  createdAt: string;
  updatedAt: string;
}

export interface AccountingPeriod {
  id: string;
  businessId: string;
  financialYear: string;
  startDate: string;
  endDate: string;
  isLocked: boolean;
  gstLocked: boolean;
  isClosed: boolean;
  lockedBy: string | null;
  lockedAt: string | null;
}

export type CostCentreCategory =
  | "branch"
  | "department"
  | "counter"
  | "employee"
  | "salesperson"
  | "project"
  | "business_unit";

export interface CostCentre {
  id: string;
  businessId: string;
  code: string;
  name: string;
  category: CostCentreCategory;
  isActive: boolean;
  createdAt: string;
}

export interface BudgetEntry {
  id: string;
  businessId: string;
  financialYear: string;
  periodMonth: number | null;
  accountId: string;
  costCentreId: string | null;
  amount: number;
  createdAt: string;
}

export interface BankAccount {
  id: string;
  businessId: string;
  accountId: string;
  bankName: string;
  accountNumber: string;
  ifsc: string | null;
  branch: string | null;
  isCash: boolean;
  openingBalance: number;
  isActive: boolean;
  createdAt: string;
}

export interface BankStatementLine {
  id: string;
  businessId: string;
  bankAccountId: string;
  txnDate: string;
  description: string;
  reference: string | null;
  withdrawal: number;
  deposit: number;
  lineHash: string;
  status: "unmatched" | "matched" | "reconciled" | "ignored";
  matchedJournalLineId: string | null;
  reconciledAt: string | null;
  reconciledBy: string | null;
  createdAt: string;
}

export interface FixedAsset {
  id: string;
  businessId: string;
  assetCode: string;
  name: string;
  category: string;
  assetAccountId: string | null;
  purchaseDate: string;
  capitalizationDate: string;
  purchaseCost: number;
  salvageValue: number;
  usefulLifeYears: number;
  depreciationMethod: "slm" | "wdv";
  accumulatedDepreciation: number;
  status: "active" | "disposed";
  disposalDate: string | null;
  disposalAmount: number | null;
  createdAt: string;
}

export interface RecurringJournal {
  id: string;
  businessId: string;
  title: string;
  voucherType: VoucherType;
  frequency: "monthly" | "quarterly" | "yearly";
  nextRunDate: string;
  narration: string | null;
  templateLines: Array<{ accountId: string; debit: number; credit: number; description?: string | null }>;
  isActive: boolean;
  createdAt: string;
}
