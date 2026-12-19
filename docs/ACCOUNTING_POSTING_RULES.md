# BSB StockFlow — Automated Accounting Posting Rules

All monetary values are rounded to 2 decimal places (`roundMoney`), and every posted `JournalEntry` must satisfy `Total Debit === Total Credit`.

## 1. Sales Invoice Posting (`source_type = 'sales_invoice'`, `posting_event = 'post'`)
- **Debit** `Accounts Receivable (1200)` = `invoice.total` *(or split: Cash/Bank for `paidAmount` + Receivable for `total - paidAmount`)*
- **Debit** `Discount Allowed (5250)` = `invoice.discount` *(if bill-level discount is booked separately; net revenue credited)*
- **Credit** `Sales Revenue (4100)` = `invoice.subtotal` *(or `subtotal - discount` when discount is netted)*
- **Credit** `Output CGST (2210)` / `Output SGST (2220)` / `Output IGST (2230)` = split of `invoice.taxTotal` by `intraState`
- **Perpetual Inventory (when `trackInventory` cost > 0):**
  - **Debit** `Cost of Goods Sold (5100)` = `SUM(baseQuantity * unitCost)`
  - **Credit** `Inventory Asset (1300)` = `SUM(baseQuantity * unitCost)`

## 2. Purchase Invoice Posting (`source_type = 'purchase_invoice'`, `posting_event = 'post'`)
Preserves MARG `10+2` Deal Mode (total includes deal qty, billed = `8`) and Manual Free Qty (`billed = 10, free = 2, stock = 12`).
- **Debit** `Inventory Asset (1300)` *(or `Purchase Expense` if periodic)* = Eligible inventory cost (`taxableAmount + non-recoverable tax` when `!itcEligible`)
- **Debit** `Input CGST (1410)` / `Input SGST (1420)` / `Input IGST (1430)` = `invoice.taxTotal` *(ONLY when `itcEligible === true`; otherwise included in cost/expense)*
- **Credit** `Accounts Payable (2100)` = `invoice.total` *(or `Accounts Payable` + `Cash/Bank` if paid immediately)*

## 3. Sales Return Posting (`source_type = 'sales_return'`, `posting_event = 'post'`)
- **Debit** `Sales Returns / Revenue (4100)` = taxable portion of return
- **Debit** `Output GST (2210/2220/2230)` = proportional tax reversed
- **Credit** `Accounts Receivable (1200)` = `return.total`
- **If saleable stock restored:**
  - **Debit** `Inventory Asset (1300)` = restored base qty * unit cost
  - **Credit** `Cost of Goods Sold (5100)` = restored base qty * unit cost

## 4. Purchase Return Posting (`source_type = 'purchase_return'`, `posting_event = 'post'`)
- **Debit** `Accounts Payable (2100)` = `return.total`
- **Credit** `Inventory Asset (1300)` = returned paid inventory cost *(free qty reduces stock units without inflating supplier credit)*
- **Credit** `Input GST (1410/1420/1430)` = proportional ITC reversal if applicable

## 5. Receipts & Payments (`source_type = 'payment'`, `posting_event = 'post'`)
- **Customer Receipt (`direction = 'in'`):**
  - **Debit** `Cash in Hand (1110)` or `Bank Account (1120)` = `payment.amount`
  - **Credit** `Accounts Receivable (1200)` *(or `Customer Advances (2300)` if unallocated advance)* = `payment.amount`
- **Supplier Payment (`direction = 'out'`):**
  - **Debit** `Accounts Payable (2100)` *(or `Supplier Advances (1450)` if unallocated advance)* = `payment.amount`
  - **Credit** `Cash in Hand (1110)` or `Bank Account (1120)` = `payment.amount`

## 6. Manual Vouchers
- **Contra:** Transfer between `Cash` and `Bank` accounts.
- **Journal / Expense / Debit Note / Credit Note / Opening Balance / Fixed Asset / Depreciation:** Balanced multi-line Dr/Cr entries validated before posting.
