# BSB StockFlow — Accounting Test Matrix

| # | Test Scenario | Covered In | Status |
| :--- | :--- | :--- | :--- |
| 1 | Balanced journal entry posting | `src/lib/accounting-engine.test.ts` | Planned / Phase 1 |
| 2 | Unbalanced journal rejection (`Dr != Cr`) | `src/lib/accounting-engine.test.ts` | Planned / Phase 1 |
| 3 | Duplicate posting prevention (`source_type + source_id + event`) | `src/lib/accounting-engine.test.ts` | Planned / Phase 1 |
| 4 | Sales invoice posting (CGST/SGST & IGST + COGS/Inventory) | `src/lib/accounting-engine.test.ts` | Planned / Phase 2 |
| 5 | Purchase invoice posting (Deal vs Free Qty + ITC vs Non-ITC) | `src/lib/accounting-engine.test.ts` | Planned / Phase 2 |
| 6 | Sales return & COGS reversal | `src/lib/accounting-engine.test.ts` | Planned / Phase 2 |
| 7 | Purchase return (paid vs free qty) | `src/lib/accounting-engine.test.ts` | Planned / Phase 2 |
| 8 | Partial receipts & multiple invoice allocations | `src/lib/accounting-engine.test.ts` | Planned / Phase 3 |
| 9 | Advance customer receipts & supplier payments | `src/lib/accounting-engine.test.ts` | Planned / Phase 3 |
| 10 | Credit notes & Debit notes | `src/lib/accounting-engine.test.ts` | Planned / Phase 3 |
| 11 | Trial Balance (`Total Dr === Total Cr`) | `src/lib/accounting-engine.test.ts` | Planned / Phase 4 |
| 12 | Profit & Loss & Balance Sheet equation (`Assets = Liabilities + Equity`) | `src/lib/accounting-engine.test.ts` | Planned / Phase 4 |
| 13 | Bank statement CSV import, duplicate detection & reconciliation | `src/lib/accounting-engine.test.ts` | Planned / Phase 5 |
| 14 | Cost centres, budgets vs actual, fixed asset depreciation | `src/lib/accounting-engine.test.ts` | Planned / Phase 6 |
| 15 | Period locking & reversal entries | `src/lib/accounting-engine.test.ts` | Planned / Phase 7 |
| 16 | Cross-tenant isolation & unauthorized posting | `src/services/accounting.service.test.ts` | Planned / Phase 7 |
