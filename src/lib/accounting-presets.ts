import type { AccountGroup, NormalBalance, SystemAccountRole } from "@/types/accounting";

export interface AccountPreset {
  code: string;
  name: string;
  accountGroup: AccountGroup;
  subgroup: string;
  normalBalance: NormalBalance;
  systemRole?: SystemAccountRole;
  isSystem: boolean;
  reconciliationRequired?: boolean;
}

const BASE_ACCOUNTS: AccountPreset[] = [
  // ASSETS
  { code: "1110", name: "Cash in Hand", accountGroup: "asset", subgroup: "Cash in Hand", normalBalance: "debit", systemRole: "cash_in_hand", isSystem: true, reconciliationRequired: true },
  { code: "1120", name: "Main Bank Account", accountGroup: "asset", subgroup: "Bank Accounts", normalBalance: "debit", systemRole: "bank_default", isSystem: true, reconciliationRequired: true },
  { code: "1200", name: "Accounts Receivable (Sundry Debtors)", accountGroup: "asset", subgroup: "Accounts Receivable", normalBalance: "debit", systemRole: "accounts_receivable", isSystem: true },
  { code: "1300", name: "Inventory Asset", accountGroup: "asset", subgroup: "Inventory", normalBalance: "debit", systemRole: "inventory_asset", isSystem: true },
  { code: "1410", name: "Input CGST", accountGroup: "asset", subgroup: "Input GST", normalBalance: "debit", systemRole: "input_cgst", isSystem: true },
  { code: "1420", name: "Input SGST", accountGroup: "asset", subgroup: "Input GST", normalBalance: "debit", systemRole: "input_sgst", isSystem: true },
  { code: "1430", name: "Input IGST", accountGroup: "asset", subgroup: "Input GST", normalBalance: "debit", systemRole: "input_igst", isSystem: true },
  { code: "1450", name: "Supplier Advances", accountGroup: "asset", subgroup: "Advances", normalBalance: "debit", systemRole: "supplier_advances", isSystem: true },
  { code: "1500", name: "Fixed Assets", accountGroup: "asset", subgroup: "Fixed Assets", normalBalance: "debit", systemRole: "fixed_assets", isSystem: true },
  { code: "1600", name: "Security Deposits", accountGroup: "asset", subgroup: "Deposits", normalBalance: "debit", isSystem: false },

  // LIABILITIES
  { code: "2100", name: "Accounts Payable (Sundry Creditors)", accountGroup: "liability", subgroup: "Accounts Payable", normalBalance: "credit", systemRole: "accounts_payable", isSystem: true },
  { code: "2210", name: "Output CGST", accountGroup: "liability", subgroup: "Output GST", normalBalance: "credit", systemRole: "output_cgst", isSystem: true },
  { code: "2220", name: "Output SGST", accountGroup: "liability", subgroup: "Output GST", normalBalance: "credit", systemRole: "output_sgst", isSystem: true },
  { code: "2230", name: "Output IGST", accountGroup: "liability", subgroup: "Output GST", normalBalance: "credit", systemRole: "output_igst", isSystem: true },
  { code: "2300", name: "Customer Advances", accountGroup: "liability", subgroup: "Customer Advances", normalBalance: "credit", systemRole: "customer_advances", isSystem: true },
  { code: "2400", name: "Loans & Borrowings", accountGroup: "liability", subgroup: "Loans", normalBalance: "credit", isSystem: false },
  { code: "2500", name: "Outstanding Expenses", accountGroup: "liability", subgroup: "Outstanding Expenses", normalBalance: "credit", isSystem: false },

  // EQUITY
  { code: "3100", name: "Owner Capital", accountGroup: "equity", subgroup: "Capital", normalBalance: "credit", systemRole: "owner_capital", isSystem: true },
  { code: "3200", name: "Drawings", accountGroup: "equity", subgroup: "Drawings", normalBalance: "debit", isSystem: false },
  { code: "3300", name: "Retained Earnings", accountGroup: "equity", subgroup: "Retained Earnings", normalBalance: "credit", systemRole: "retained_earnings", isSystem: true },

  // INCOME
  { code: "4100", name: "Sales Revenue", accountGroup: "income", subgroup: "Sales", normalBalance: "credit", systemRole: "sales_revenue", isSystem: true },
  { code: "4200", name: "Service & Consultation Income", accountGroup: "income", subgroup: "Service Income", normalBalance: "credit", isSystem: false },
  { code: "4300", name: "Discount Received", accountGroup: "income", subgroup: "Discount Received", normalBalance: "credit", systemRole: "discount_received", isSystem: true },
  { code: "4400", name: "Other Income", accountGroup: "income", subgroup: "Other Income", normalBalance: "credit", isSystem: false },

  // EXPENSES
  { code: "5100", name: "Cost of Goods Sold (COGS)", accountGroup: "expense", subgroup: "Cost of Goods Sold", normalBalance: "debit", systemRole: "cogs", isSystem: true },
  { code: "5110", name: "Purchase Expense", accountGroup: "expense", subgroup: "Purchase Expense", normalBalance: "debit", systemRole: "purchase_expense", isSystem: true },
  { code: "5200", name: "Rent Expense", accountGroup: "expense", subgroup: "Rent", normalBalance: "debit", isSystem: false },
  { code: "5210", name: "Salaries & Wages", accountGroup: "expense", subgroup: "Salary", normalBalance: "debit", isSystem: false },
  { code: "5220", name: "Electricity & Utilities", accountGroup: "expense", subgroup: "Electricity", normalBalance: "debit", isSystem: false },
  { code: "5230", name: "Freight & Transportation", accountGroup: "expense", subgroup: "Transportation", normalBalance: "debit", isSystem: false },
  { code: "5240", name: "Bank Charges", accountGroup: "expense", subgroup: "Bank Charges", normalBalance: "debit", systemRole: "bank_charges", isSystem: true },
  { code: "5250", name: "Discount Allowed", accountGroup: "expense", subgroup: "Discount Allowed", normalBalance: "debit", systemRole: "discount_allowed", isSystem: true },
  { code: "5260", name: "Depreciation Expense", accountGroup: "expense", subgroup: "Depreciation", normalBalance: "debit", systemRole: "depreciation_expense", isSystem: true },
  { code: "5270", name: "Round Off", accountGroup: "expense", subgroup: "Other Expenses", normalBalance: "debit", systemRole: "round_off", isSystem: true },
  { code: "5280", name: "Stock Adjustment & Expiry Loss", accountGroup: "expense", subgroup: "Other Expenses", normalBalance: "debit", systemRole: "stock_adjustment", isSystem: true },
];

const PHARMACY_EXTRA: AccountPreset[] = [
  { code: "4110", name: "Schedule Medicine Sales", accountGroup: "income", subgroup: "Sales", normalBalance: "credit", isSystem: false },
  { code: "5285", name: "Breakage & Expiry Write-off", accountGroup: "expense", subgroup: "Other Expenses", normalBalance: "debit", isSystem: false },
  { code: "5290", name: "Cold Chain & Storage Power", accountGroup: "expense", subgroup: "Electricity", normalBalance: "debit", isSystem: false },
];

const WHOLESALE_EXTRA: AccountPreset[] = [
  { code: "5235", name: "Warehouse & Distribution Freight", accountGroup: "expense", subgroup: "Transportation", normalBalance: "debit", isSystem: false },
  { code: "5295", name: "Salesman Commission", accountGroup: "expense", subgroup: "Salary", normalBalance: "debit", isSystem: false },
];

export function getCoaPresetForBusinessType(businessType: string | null | undefined): AccountPreset[] {
  const slug = (businessType ?? "general").toLowerCase();
  if (slug === "pharmacy" || slug === "medical") {
    return [...BASE_ACCOUNTS, ...PHARMACY_EXTRA];
  }
  if (slug === "wholesale" || slug === "distributor") {
    return [...BASE_ACCOUNTS, ...WHOLESALE_EXTRA];
  }
  return [...BASE_ACCOUNTS];
}
