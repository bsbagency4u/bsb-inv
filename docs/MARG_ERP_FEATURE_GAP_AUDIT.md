# BSB StockFlow — MARG ERP Feature Gap Audit

**Audit Type:** Read-Only Architectural, Functional, Database & QA Gap Analysis  
**Target Codebase:** `bsb-inv` (Next.js 16.3.0 / React 19 / TypeScript + Supabase PostgreSQL)  
**Benchmark:** MARG ERP (Pharmacy, Retail & Distribution capabilities)  
**Date:** 2026-12-18  

> **Scope & Method:** Every finding in this document was verified by tracing UI routes (`src/app/(app)/**`), components (`src/components/**`), services (`src/services/**`), domain/compliance libraries (`src/lib/**`, `src/reports/**`), Supabase migrations (`supabase/migrations/**`), and test suites (`src/**/*.test.ts`). No application or database files were modified during this audit.

---

## Executive Summary

BSB StockFlow already has a strong multi-tenant SaaS foundation with **64+ App Router routes**, **39 passing Vitest suites (425 tests)**, **batch/expiry/MRP tracking**, **MARG-style Purchase Deal (`10+2`) vs Manual Free Qty engine**, **Drug Schedule H/H1/X reporting**, **Enterprise Reports Centre (31+ registry reports + Custom Report Builder)**, and **GSTN Compliance Prep (GSTR-1/3B/2B/CMP-08/GSTR-9)**.

However, compared against full **MARG ERP Pharmacy, Retail & Distribution**, there are critical gaps across:
1. **Accounting (Module E):** No Chart of Accounts, Double-Entry Journal/Contra Vouchers, Trial Balance, P&L, Balance Sheet, or Bank Reconciliation.
2. **Pharmacy Clinical/Counter Ops (Module A):** No Patient/Prescription vault, Family Ledger, Substitute Medicine lookup by Salt, Expiry Return Claims/Replacement workflow, Promise Orders, or Refill Reminders.
3. **POS & Controls (Module C):** `customers.credit_limit` is stored in DB/UI but **not enforced** during billing; `assertSaleStock` ignores `allowNegativeStock` settings (and skips check when `balances.length === 0`); `/settings/counters` (Multi-Counter & Shift Open/Close) is a Phase 5 placeholder.
4. **Purchase Automation (Module B):** No CSV/Excel/PDF Purchase Bill Import, no Purchase Approval workflow, no Supplier Expiry/Breakage Claim ledger.
5. **RLS & Multi-Branch (Module H):** Master tables (`customers`, `suppliers`, `products`, `product_batches`) restrict `INSERT/UPDATE/DELETE` RLS to `is_business_owner(business_id)` rather than permission-checked members; no `branches` table for multi-branch consolidation.

---

## 1. Existing & Verified Features (Complete)

| Feature | Module | Route & Key Files | DB Tables |
| :--- | :--- | :--- | :--- |
| Batch, Expiry & MRP Tracking + `MM-YY` Entry | A (Pharmacy) | `/inventory/opening-stock`, `/purchase/invoices/new`, `src/lib/expiry-date.ts`, `src/components/ui/expiry-date-input.tsx` | `product_batches`, `stock_ledger` |
| MARG Purchase Deals (`10+2` inclusive) vs Manual Free Qty | B (Purchase) | `/purchase/invoices/new`, `src/lib/purchase-deals.ts`, `src/services/transaction.service.ts` | `purchase_invoices`, `purchase_invoice_items` |
| Supplier Rate Comparison & Deal History | B (Purchase) | `/reports/purchase-rate-comparison`, `/reports/purchase`, `src/reports/enterprise-engine.ts` | `purchase_invoices`, `purchase_invoice_items` |
| Keyboard / Barcode Billing & Multi-Mode Barcode Gen | C (Sales/POS) | `/sales/pos`, `/inventory/barcode`, `src/lib/barcode.ts`, `src/components/sales/pos-sale-form.tsx` | `products`, `sales_invoices` |
| Split Payments & Tender Settlement | C (Sales/POS) | `/sales/pos`, `/payments`, `src/lib/tender.ts`, `src/services/transaction.service.ts` | `payments`, `payment_allocations`, `payment_modes` |
| Sales Returns & Purchase Returns (Paid vs Free Qty) | B / C | `/sales/returns`, `/purchase/returns`, `src/services/transaction.service.ts` | `sales_returns`, `sales_return_items`, `purchase_returns`, `purchase_return_items` |
| Multi-Warehouse & Stock Transfers | D (Inventory) | `/inventory/warehouses`, `/inventory/transfers`, `src/services/inventory.service.ts` | `warehouses`, `stock_locations`, `stock_transfers`, `stock_transfer_items` |
| Stock Reservations & Physical Stock Counts | D (Inventory) | `/inventory/counts`, `src/services/inventory.service.ts` | `stock_reservations`, `stock_counts`, `stock_count_items` |
| Damage / Scrap / Stock Adjustments | D (Inventory) | `/inventory/adjustments`, `src/services/inventory.service.ts` | `stock_adjustments`, `stock_adjustment_items`, `stock_ledger` |
| Bill-wise Outstanding & Party Ledgers | E (Accounting) | `/outstanding`, `/reports/customer-ledger`, `/reports/supplier-ledger`, `src/lib/party-ledger.ts` | `sales_invoices`, `purchase_invoices`, `payments`, `payment_allocations` |
| GSTR-1, GSTR-3B, GSTR-2B/IMS, CMP-08, GSTR-9 Prep | F (GST) | `/reports` (GST Reports tab), `src/lib/gstn-compliance.ts`, `src/components/reports/gstn-compliance-panel.tsx` | `sales_invoices`, `purchase_invoices`, `sales_returns`, `purchase_returns` |
| Enterprise Reports Centre + Custom Report Builder | G (Reports) | `/reports`, `/reports/[reportKey]`, `/reports/custom`, `src/reports/enterprise-engine.ts` | All operational tables (read-only aggregation) |
| Audit Logs & RBAC (Roles/Permissions) | H (SaaS) | `/settings/system/audit`, `/settings/users`, `src/services/audit.service.ts`, `src/services/authorization.service.ts` | `audit_logs`, `roles`, `permissions`, `role_permissions`, `business_members` |

---

## 2. Partially Implemented Features

| Feature | Module | Status | Route / Files | DB Tables | Exact Missing Functionality | Priority | Phase |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Rack / Shelf / Bin Management | A | Partial | `/inventory/warehouses`, `src/reports/enterprise-engine.ts` | `stock_locations` | `stock_locations` exists per warehouse, but Pharmacy product form lacks a dedicated default `rack`/`bin` field in `business-types.ts` and POS/Purchase screens do not display bin pick-path. | P1 | Phase 2 |
| Salt Composition & Substitute Finder | A | Partial | `src/reports/enterprise-engine.ts` (`salt-generic-stock`) | `products.attributes` | `salt` is read in reports if stored in `attributes`, but not in default `pharmacy` `productAttributes` (`business-types.ts`), and POS has no "Find Substitute Medicines by Salt" modal. | P0 | Phase 1 |
| Schedule H/H1/X Controls | A | Partial | `/reports/schedule`, `src/reports/pharmacy-reports.ts` | `products.attributes` | Schedule H/H1/X register reports exist, but POS does not enforce mandatory patient/doctor/Rx details when billing Schedule H1/X drugs. | P0 | Phase 1 |
| Doctor / MR Management | A / G | Partial | `/reports/doctor`, `src/components/sales/pos-sale-form.tsx` | `sales_invoices.notes` (`Doctor: ...`) | Doctor name is free-text in invoice `notes`; no `doctors` or `medical_representatives` master table, commission %, or clinic metadata. | P1 | Phase 2 |
| Reorder Suggestions | B | Partial | `src/reports/engine.ts` (`low-stock` / `reorder`) | `products.reorder_level` | Low-stock report exists, but there is no 1-click "Generate Purchase Order from Reorder Suggestions" workflow. | P1 | Phase 2 |
| Customer Credit Limit Control | C | Partial | `src/components/parties/party-form.tsx` | `customers.credit_limit` | `credit_limit` is captured & stored in DB, **but never checked or enforced** in `transaction.service.ts` during POS/Invoice credit billing. | P0 | Phase 1 |
| Negative Stock Controls | D | Partial | `/settings/inventory`, `src/services/inventory.service.ts`, `src/services/transaction.service.ts` | `business_settings` | Enforced in `inventory.service.ts`, **but `transaction.service.ts:assertSaleStock` ignores `allowNegativeStock` and skips validation when `balances.length === 0`**. | P0 | Phase 1 |
| E-Invoice (IRN) & E-Way Bill | F | Partial | `/gst/einvoice`, `/gst/ewaybill`, `src/services/gst-irp.server.ts` | `gst_einvoices`, `gst_eway_bills`, `gst_irp_credentials` | Code & UI exist, **but live deployment showed `gst_einvoices` migration (`20261027000000`) is not applied on production Supabase**, and requires live GSP/IRP credentials. | P0 | Phase 1 |
| WhatsApp Sharing & Backup/Export | H | Partial | `/settings/invoice`, `/settings/quotations`, `src/lib/invoice-print.ts` | `business_settings` | WhatsApp opens `wa.me` link only (manual PDF attach); `/settings/backup` & `/settings/notifications` are ComingSoon placeholders (`src/config/modules.ts`). | P2 | Phase 3 |

---

## 3. UI-Only or Placeholder Features

| Feature | Route / File | Observed Behaviour |
| :--- | :--- | :--- |
| Multi-Counter POS Management | `/settings/counters` (`src/config/modules.ts`) | Explicitly rendered as `ComingSoon` (Phase 5 placeholder). |
| Alert Notifications Settings | `/settings/notifications` (`src/config/modules.ts`) | Explicitly rendered as `ComingSoon` (Phase 4 placeholder). |
| Backup & Restore | `/settings/backup` (`src/config/modules.ts`) | Explicitly rendered as `ComingSoon` (Phase 5 placeholder). |
| Delivery Challan Print Toggle | `src/lib/invoice-settings.ts` (`delivery_challan`) | Setting flag exists in schema, no dedicated Delivery Challan workflow/table. |
| GSTR-1 Amendments (9A/9C), Advances (11A/B), ECO (14/15) | `src/lib/gstn-compliance.ts` | Counters (`amendmentsCount`, `advancesCount`, `ecoCount`) return `0`; no dedicated advance receipt or amendment ledger tables exist. |

---

## 4. Completely Missing Features (vs. MARG ERP)

| # | Feature | Module | Dependencies | Priority | Phase | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Double-Entry Accounting Engine** (Chart of Accounts, Journal/Contra/Payment/Receipt Vouchers, General Ledger, Trial Balance, P&L, Balance Sheet, Cash Flow, Bank Recon) | E | `payments`, `sales_invoices`, `purchase_invoices` | P0 | Phase 2 | Every posted invoice/return/payment auto-posts balanced Dr/Cr journal lines; Trial Balance sums to zero; P&L & Balance Sheet match sub-ledgers. |
| 2 | **Expiry Return Claims & Replacement** (Supplier expiry/breakage claim notes, credit/replacement tracking) | A / B | `product_batches`, `purchase_returns`, `suppliers` | P0 | Phase 1 | Pharmacist can flag expired/near-expiry batch -> generate Supplier Expiry Claim -> track replacement stock or credit note settlement. |
| 3 | **Prescription & Patient Vault + Refill Reminders** | A | `customers`, `products`, `sales_invoices` | P1 | Phase 2 | Store patient Rx image/metadata, doctor, dosage days; auto-calculate next refill due date and list due refills. |
| 4 | **Family Ledger** (Link multiple patients/members under one household account) | A | `customers` | P2 | Phase 3 | Group family members under a head customer; view combined family bills & outstanding. |
| 5 | **Promise Orders** (Customer unavailability backorder -> PO -> Auto-notify & convert to Sale) | A / C | `customers`, `purchase_orders`, `sales_invoices` | P1 | Phase 2 | POS captures out-of-stock promise item -> queues for PO -> converts to POS bill on stock arrival. |
| 6 | **Purchase Import from Excel / CSV / PDF** (Supplier bill auto-mapping with batch/expiry/PTR/MRP) | B | `products`, `product_batches`, `suppliers` | P0 | Phase 1 | Upload supplier CSV/Excel -> match SKU/barcode/product -> preview & post purchase bill with batches. |
| 7 | **Pending Challans & Purchase Approvals** | B | `purchase_receipts`, `purchase_orders` | P1 | Phase 2 | Track unbilled Goods Receipt Challans; require manager approval before posting high-value POs/Bills. |
| 8 | **POS Counter Shift Open / Close & Cash Denomination Reconciliation** | C / G | `sales_invoices`, `payments`, `business_members` | P0 | Phase 1 | Cashier opens shift with float -> bills -> closes shift with cash/UPI/card denomination count & variance log. |
| 9 | **Home Delivery Dispatch & Rider Tracking** | C | `sales_invoices`, `customers` | P2 | Phase 3 | Mark POS bill for Home Delivery, assign rider, track Out-for-Delivery / Delivered / COD collected. |
| 10 | **Interest Calculation on Overdue Bills** | E | `sales_invoices`, `purchase_invoices`, `customers` | P2 | Phase 3 | Configurable annual % interest rate on overdue bills with interest debit note generation. |
| 11 | **TDS / TCS Compliance (Sec 194Q / 206C(1H))** | F | `purchase_invoices`, `sales_invoices` | P2 | Phase 3 | Threshold tracking per PAN & automatic TDS/TCS line deduction on exceeding statutory limit. |
| 12 | **Bill Modification & Print Audit Logs** | G | `audit_logs`, `sales_invoices` | P1 | Phase 2 | Log every invoice edit (before/after diff) and reprint count/timestamp/user. |
| 13 | **Multi-Branch SaaS (Branches, Centralized Purchase, Branch Transfers, Consolidated Reports)** | H | `businesses`, `warehouses`, `stock_transfers` | P1 | Phase 3 | `branches` table under `business_id`; branch-scoped stock & billing + HQ consolidated P&L/Stock/GST. |

---

## 5. Database & Schema Gaps

1. **Missing Accounting Tables:** `accounts` (Chart of Accounts), `journal_entries`, `journal_lines`, `bank_statements` / `bank_reconciliations`.
2. **Missing Pharmacy Clinical Tables:** `doctors`, `prescriptions`, `prescription_items`, `expiry_claims`, `promise_orders`, `family_groups`.
3. **Missing POS Shift/Counter Tables:** `pos_counters`, `pos_shifts` (opening float, closing cash, expected vs actual, variance).
4. **Missing Multi-Branch Table:** `branches` (linking `warehouses`, `sales_invoices`, `purchase_invoices`, `pos_counters` to a branch within `business_id`).
5. **Production Migration Drift:** `20261027000000_gst_einvoice_ewaybill.sql` (`gst_einvoices`, `gst_eway_bills`, `gst_irp_credentials`, `gst_compliance_attempts`) is present in repo but was not applied on the live Supabase instance (`PGRST205` observed on `/reports`). Verify `20261217000000`–`20261218000000` migrations are also applied in production!

---

## 6. Business Logic & Accounting Gaps

1. **Negative Stock Check Gap (`src/services/transaction.service.ts:681-697`):** `assertSaleStock` never reads `InventoryDefaults.allowNegativeStock`, and returns early (`if (balances.length === 0) return;`), allowing sales when zero stock rows exist.
2. **Credit Limit Not Enforced:** `customers.credit_limit` is saved but never validated against `customerOutstanding + newInvoiceBalance` in `TransactionService.createSalesInvoice`.
3. **No Sub-Ledger → GL Reconciliation:** `FinanceCentre` aggregates raw invoices/payments dynamically rather than posting immutable double-entry ledger lines.
4. **FIFO / Weighted Average Costing:** Batch `purchase_price` is stored per batch, and `effectiveLandingRate` is computed on purchase, but sales do not automatically run strict FIFO batch consumption unless batch is manually picked.

---

## 7. Security, RLS & Tenant Isolation Gaps

1. **Owner-Only Master RLS (`20260814000000_phase2_operations.sql`):** `customers`, `suppliers`, `products`, `categories`, and `product_batches` allow `INSERT`, `UPDATE`, and `DELETE` **only** when `is_business_owner(business_id)` is true. Non-owner staff/cashiers/managers with RBAC permissions in `role_permissions` will hit Supabase RLS `42501` when creating customers or products directly.
2. **Client-Side Report Aggregation:** `ReportService.loadEnterpriseDataset` loads up to 20,000 `stock_ledger` rows and full invoice arrays into the browser via Supabase client queries instead of PostgreSQL RPCs/views for very large tenants.
3. **LocalStorage Saved Views/Custom Reports:** `src/reports/enterprise-saved.ts` persists saved views and custom report definitions in `localStorage` rather than a `saved_report_views` Supabase table (so views do not sync across devices/users).

---

## 8. Performance & Scalability Risks

1. **Browser-Side Hydration of Reports:** Loading full `sales_invoices`, `purchase_invoices`, and `stock_ledger` (limit `20_000`) in `ReportService` works for small/medium pharmacies (<10k bills/year) but will degrade on high-volume distributors (>50k bills). Moving heavy registers (`sales-register`, `item-register`, `gst-reports`) to PostgreSQL RPCs with SQL `LIMIT/OFFSET` and `SUM()` is recommended for Phase 3.
2. **Missing Composite Indexes for Batch/Expiry Queries:** Add index on `product_batches (business_id, expiry_date)` and `stock_ledger (business_id, product_id, created_at)` for fast Item Register & Expiry queries.

---

## 9. Missing Automated Tests

Current suite: **39 Vitest files, 425 tests** (unit/service-level with mocked repositories). Missing test coverage:
- **Live Supabase RLS Integration Tests:** Verify `is_business_member` vs `is_business_owner` across roles and cross-tenant isolation.
- **Credit Limit & Negative Stock Enforcement Tests** (once fixed in `TransactionService`).
- **End-to-End Playwright / Browser Tests:** POS keyboard/barcode checkout, MARG 10+2 Deal purchase flow, Sales/Purchase return stock reversal, GSTR-2B file upload.
- **Multi-Currency / Rounding Edge Case Tests** across split payments + GST inclusive/exclusive returns.

---

## 10. Prioritized Implementation Roadmap

| Phase | Priority | Scope |
| :--- | :--- | :--- |
| **Phase 1 (Immediate Hardening & Pharmacy Core)** | **P0** | 1. Apply all pending Supabase migrations in production (`20261027`–`20261218`).<br>2. Fix `assertSaleStock` (`allowNegativeStock`) & enforce `customers.credit_limit` on credit sales.<br>3. Fix RLS on `customers`/`suppliers`/`products`/`batches` for authorized `business_members`.<br>4. Add `salt` & `rack` to Pharmacy `productAttributes` + POS **Substitute Medicine Finder** + Schedule H1/X Rx capture.<br>5. Add **POS Shift Open/Close** + **CSV/Excel Purchase Bill Import** + **Supplier Expiry Claim & Replacement**. |
| **Phase 2 (Accounting & Distribution Ops)** | **P1** | 1. **Double-Entry Accounting Engine** (COA, Journal/Contra Vouchers, Trial Balance, P&L, Balance Sheet).<br>2. **Doctor/MR Master**, **Prescription & Refill Reminders**, **Promise Orders**, **1-Click Reorder → PO**.<br>3. **Bill Modification & Reprint Audit Logs**, **Pending Challans & Purchase Approvals**. |
| **Phase 3 (Scale, Multi-Branch & Enterprise)** | **P2/P3** | 1. **Multi-Branch SaaS** (`branches` table, centralized purchase, consolidated reporting).<br>2. **Server-side SQL/RPC Pagination** for 50k+ invoice datasets & DB-backed `saved_report_views`.<br>3. **Home Delivery Dispatch**, **Family Ledger**, **Interest on Overdue**, **TDS/TCS**, **Bank Reconciliation**, and **Playwright E2E Suite**. |
