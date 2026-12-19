# BSB StockFlow — Enterprise Accounting & Finance Architecture

## 1. Architectural Principles
- **Single Central Posting Engine:** All financial transactions (Sales, Purchases, Sales Returns, Purchase Returns, Receipts, Payments, Vouchers, Depreciation, Bank Charges) flow through `AccountingService` (`src/services/accounting.service.ts`) and `AccountingEngine` (`src/lib/accounting-engine.ts`).
- **PostgreSQL `NUMERIC(14,2)` & Server-Side Invariants:** Database tables store monetary amounts as `numeric(14,2)` with a PostgreSQL trigger/RPC check enforcing `SUM(debit) = SUM(credit)` on posted journal entries, plus `UNIQUE (business_id, source_type, source_id, posting_event)` to prevent duplicate postings on retries.
- **Immutability & Reversals:** Posted `journal_entries` cannot be edited or deleted. Corrections require a reversal entry (`reversal_of_id`, `reversal_reason`) that swaps debit and credit lines.
- **Sub-Ledger Integration (Zero Duplication):** Customer and supplier balances are never stored as separate manually-edited totals; they reconcile directly to `Accounts Receivable` (`1200`), `Accounts Payable` (`2100`), `payment_allocations`, and source transactions.
- **Dual Runtime Support:** `SupabaseAccountingRepository` (production PostgreSQL + RLS) and `LocalAccountingRepository` (demo/offline & fast Vitest integration) implement the same `AccountingRepository` contract.

## 2. Database Schema (`supabase/migrations/20261219000000_enterprise_accounting.sql`)
- `accounts`: Hierarchical Chart of Accounts (`Assets`, `Liabilities`, `Equity`, `Income`, `Expenses`, `parent_id`, `code`, `account_type`, `normal_balance`, `is_system`, `reconciliation_required`, `system_role`, `opening_balance`).
- `accounting_periods`: Indian Financial Year (`01 Apr – 31 Mar`) setup, `is_locked`, `gst_locked`, `is_closed`, `locked_by`, `locked_at`.
- `cost_centres`: Branch, Department, Counter, Employee, Salesperson, Project, Business Unit.
- `budgets`: Monthly/Annual budgets by `account_id` + optional `cost_centre_id` + `financial_year`.
- `journal_entries` & `journal_lines`: Voucher header (`voucher_no`, `voucher_type`, `voucher_date`, `financial_year`, `status`, `source_type`, `source_id`, `posting_event`, `reversal_of_id`) and balanced Dr/Cr lines (`debit`, `credit`, `party_type`, `party_id`, `cost_centre_id`).
- `bank_accounts`, `bank_statement_lines`, `bank_reconciliations`: Multi-bank/cash accounts, CSV/Excel statement import with duplicate hash detection, and assisted/manual matching to `journal_lines`.
- `fixed_assets`: Asset register, capitalization date, useful life, SLM/WDV method, accumulated depreciation, disposal gain/loss.
- `recurring_journals`: Scheduled recurring voucher templates.

## 3. Navigation & UX Architecture
- Collapsible nested **Accounting & Finance** section in `SidebarContent` (`src/components/layout/sidebar.tsx` + `src/config/navigation.ts`):
  - Dashboard (`/accounting`)
  - Chart of Accounts (`/accounting/coa`)
  - Ledgers (`/accounting/ledgers`)
  - Vouchers (`/accounting/vouchers` — Payment, Receipt, Contra, Journal, Debit Note, Credit Note, Expenses)
  - Banking (`/accounting/banking` — Accounts, Statements, Reconciliation)
  - Outstanding (`/outstanding` — Customer, Supplier, Ageing)
  - Financial Reports (`/accounting/reports` — Trial Balance, General Ledger, Cash Book, Bank Book, P&L, Balance Sheet, Cash Flow, Ratios, Budgets)
  - Cost Centres (`/accounting/cost-centres`)
  - Budgets (`/accounting/budgets`)
  - Fixed Assets (`/accounting/assets`)
  - Accounting Settings (`/accounting/settings` — Periods, Locks, Default Accounts, Presets)
