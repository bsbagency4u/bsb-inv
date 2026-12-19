import { roundMoney } from "@/lib/party-ledger";
import type {
  Account,
  AccountGroup,
  AccountingPeriod,
  BankStatementLine,
  BudgetEntry,
  FixedAsset,
  JournalEntry,
  SystemAccountRole,
} from "@/types/accounting";
import type {
  Payment,
  PurchaseInvoice,
  PurchaseReturn,
  SalesInvoice,
  SalesReturn,
} from "@/types/domain";

export interface DraftJournalLineInput {
  accountId: string;
  debit: number;
  credit: number;
  partyType?: "customer" | "supplier" | null;
  partyId?: string | null;
  costCentreId?: string | null;
  description?: string | null;
}

export function round2(value: number): number {
  return roundMoney(value);
}

/** Returns Indian Financial Year label like "2026-27" for a YYYY-MM-DD date. */
export function indianFinancialYearForDate(dateIso: string): string {
  const year = Number(dateIso.slice(0, 4));
  const month = Number(dateIso.slice(5, 7));
  if (!Number.isFinite(year) || !Number.isFinite(month)) return "2026-27";
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endShort}`;
}

export function financialYearBounds(fy: string): { startDate: string; endDate: string } {
  const startYear = Number(fy.slice(0, 4)) || new Date().getFullYear();
  return {
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
  };
}

export function validateBalancedLines(lines: DraftJournalLineInput[]): {
  ok: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
} {
  if (lines.length < 2) {
    return { ok: false, totalDebit: 0, totalCredit: 0, error: "A journal entry requires at least 2 lines." };
  }
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines) {
    const dr = round2(line.debit);
    const cr = round2(line.credit);
    if (dr < 0 || cr < 0) {
      return { ok: false, totalDebit: 0, totalCredit: 0, error: "Debit and credit amounts cannot be negative." };
    }
    if (dr > 0 && cr > 0) {
      return { ok: false, totalDebit: 0, totalCredit: 0, error: "A single line cannot have both debit and credit." };
    }
    if (dr === 0 && cr === 0) {
      return { ok: false, totalDebit: 0, totalCredit: 0, error: "Zero-value journal lines are not allowed." };
    }
    totalDebit = round2(totalDebit + dr);
    totalCredit = round2(totalCredit + cr);
  }
  if (totalDebit <= 0) {
    return { ok: false, totalDebit, totalCredit, error: "Total journal amount must be greater than zero." };
  }
  if (Math.abs(totalDebit - totalCredit) > 0.001) {
    return {
      ok: false,
      totalDebit,
      totalCredit,
      error: `Unbalanced entry: Total Debit (${totalDebit}) ≠ Total Credit (${totalCredit}).`,
    };
  }
  return { ok: true, totalDebit, totalCredit };
}

export function findPeriodLockError(
  dateIso: string,
  periods: AccountingPeriod[]
): string | null {
  const day = dateIso.slice(0, 10);
  for (const p of periods) {
    if (day >= p.startDate && day <= p.endDate) {
      if (p.isClosed) return `Financial year ${p.financialYear} is closed.`;
      if (p.isLocked) return `Period ${p.financialYear} is locked against backdated postings.`;
    }
  }
  return null;
}

export function resolveSystemAccountMap(accounts: Account[]): Map<SystemAccountRole, Account> {
  const map = new Map<SystemAccountRole, Account>();
  for (const acc of accounts) {
    if (acc.systemRole && acc.isActive) {
      map.set(acc.systemRole, acc);
    }
  }
  return map;
}

function splitGst(taxTotal: number, intraState: boolean) {
  const tax = round2(taxTotal);
  if (tax <= 0) return { cgst: 0, sgst: 0, igst: 0 };
  if (!intraState) return { cgst: 0, sgst: 0, igst: tax };
  const cgst = round2(tax / 2);
  const sgst = round2(tax - cgst);
  return { cgst, sgst, igst: 0 };
}

// ── PHASE 2: AUTOMATIC POSTING LINE BUILDERS ─────────────────────────────────
export function buildSalesPostingLines(
  invoice: SalesInvoice,
  sys: Map<SystemAccountRole, Account>,
  options: { perpetualInventory?: boolean; itemCostTotal?: number } = {}
): DraftJournalLineInput[] {
  const ar = sys.get("accounts_receivable");
  const cash = sys.get("cash_in_hand");
  const bank = sys.get("bank_default");
  const salesAcc = sys.get("sales_revenue");
  const outCgst = sys.get("output_cgst");
  const outSgst = sys.get("output_sgst");
  const outIgst = sys.get("output_igst");
  const discAcc = sys.get("discount_allowed");
  const cogs = sys.get("cogs");
  const invAsset = sys.get("inventory_asset");

  if (!ar || !salesAcc) return [];

  const lines: DraftJournalLineInput[] = [];
  const total = round2(invoice.total);
  const paid = round2(Math.min(total, Math.max(0, invoice.paidAmount)));
  const balance = round2(total - paid);

  if (paid > 0) {
    const mode = (invoice.paymentMode ?? "cash").toLowerCase();
    const settleAcc = mode === "cash" ? (cash ?? ar) : (bank ?? cash ?? ar);
    lines.push({
      accountId: settleAcc.id,
      debit: paid,
      credit: 0,
      partyType: settleAcc.id === ar.id ? "customer" : null,
      partyId: settleAcc.id === ar.id ? invoice.customerId : null,
      description: `Receipt on ${invoice.invoiceNo} (${mode})`,
    });
  }
  if (balance > 0) {
    lines.push({
      accountId: ar.id,
      debit: balance,
      credit: 0,
      partyType: "customer",
      partyId: invoice.customerId,
      description: `Receivable for ${invoice.invoiceNo}`,
    });
  }

  const discount = round2(invoice.discount);
  const taxable = round2(Math.max(0, invoice.subtotal - discount));
  if (discount > 0 && discAcc) {
    lines.push({
      accountId: discAcc.id,
      debit: discount,
      credit: 0,
      description: `Discount allowed on ${invoice.invoiceNo}`,
    });
    lines.push({
      accountId: salesAcc.id,
      debit: 0,
      credit: round2(taxable + discount),
      description: `Gross sales revenue ${invoice.invoiceNo}`,
    });
  } else {
    lines.push({
      accountId: salesAcc.id,
      debit: 0,
      credit: taxable,
      description: `Sales revenue ${invoice.invoiceNo}`,
    });
  }

  const gst = splitGst(invoice.taxTotal, invoice.intraState ?? true);
  if (gst.cgst > 0 && outCgst) {
    lines.push({ accountId: outCgst.id, debit: 0, credit: gst.cgst, description: `Output CGST ${invoice.invoiceNo}` });
  }
  if (gst.sgst > 0 && outSgst) {
    lines.push({ accountId: outSgst.id, debit: 0, credit: gst.sgst, description: `Output SGST ${invoice.invoiceNo}` });
  }
  if (gst.igst > 0 && outIgst) {
    lines.push({ accountId: outIgst.id, debit: 0, credit: gst.igst, description: `Output IGST ${invoice.invoiceNo}` });
  }

  const cost = round2(options.itemCostTotal ?? 0);
  if (options.perpetualInventory !== false && cost > 0 && cogs && invAsset) {
    lines.push({ accountId: cogs.id, debit: cost, credit: 0, description: `COGS ${invoice.invoiceNo}` });
    lines.push({ accountId: invAsset.id, debit: 0, credit: cost, description: `Inventory out ${invoice.invoiceNo}` });
  }

  return lines;
}

export function buildPurchasePostingLines(
  bill: PurchaseInvoice,
  sys: Map<SystemAccountRole, Account>,
  options: { perpetualInventory?: boolean } = {}
): DraftJournalLineInput[] {
  const ap = sys.get("accounts_payable");
  const invAsset = sys.get("inventory_asset");
  const purExp = sys.get("purchase_expense");
  const inCgst = sys.get("input_cgst");
  const inSgst = sys.get("input_sgst");
  const inIgst = sys.get("input_igst");
  const cash = sys.get("cash_in_hand");

  const assetOrExp = options.perpetualInventory !== false ? (invAsset ?? purExp) : (purExp ?? invAsset);
  if (!ap || !assetOrExp) return [];

  const lines: DraftJournalLineInput[] = [];
  const taxable = round2(Math.max(0, bill.subtotal - bill.discount));
  const tax = round2(bill.taxTotal);
  const total = round2(bill.total);

  if (bill.itcEligible && tax > 0) {
    lines.push({
      accountId: assetOrExp.id,
      debit: taxable,
      credit: 0,
      description: `Inventory purchase ${bill.billNo} (excl. recoverable ITC)`,
    });
    const gst = splitGst(tax, bill.intraState ?? true);
    if (gst.cgst > 0 && inCgst) lines.push({ accountId: inCgst.id, debit: gst.cgst, credit: 0, description: `Input CGST ${bill.billNo}` });
    if (gst.sgst > 0 && inSgst) lines.push({ accountId: inSgst.id, debit: gst.sgst, credit: 0, description: `Input SGST ${bill.billNo}` });
    if (gst.igst > 0 && inIgst) lines.push({ accountId: inIgst.id, debit: gst.igst, credit: 0, description: `Input IGST ${bill.billNo}` });
  } else {
    // Non-recoverable GST is capitalized into inventory/expense cost.
    lines.push({
      accountId: assetOrExp.id,
      debit: total,
      credit: 0,
      description: `Purchase ${bill.billNo} (tax non-creditable)`,
    });
  }

  const paid = round2(Math.min(total, Math.max(0, bill.paidAmount)));
  const balance = round2(total - paid);
  if (paid > 0 && cash) {
    lines.push({ accountId: cash.id, debit: 0, credit: paid, description: `Paid on ${bill.billNo}` });
  }
  if (balance > 0) {
    lines.push({
      accountId: ap.id,
      debit: 0,
      credit: balance,
      partyType: "supplier",
      partyId: bill.supplierId,
      description: `Payable for ${bill.billNo}`,
    });
  }

  return lines;
}

export function buildSalesReturnPostingLines(
  ret: SalesReturn,
  origInvoice: SalesInvoice | null | undefined,
  sys: Map<SystemAccountRole, Account>,
  options: { restoredCostTotal?: number } = {}
): DraftJournalLineInput[] {
  const ar = sys.get("accounts_receivable");
  const salesAcc = sys.get("sales_revenue");
  const outCgst = sys.get("output_cgst");
  const outSgst = sys.get("output_sgst");
  const outIgst = sys.get("output_igst");
  const invAsset = sys.get("inventory_asset");
  const cogs = sys.get("cogs");
  if (!ar || !salesAcc) return [];

  const total = round2(ret.total);
  const taxRatio = origInvoice && origInvoice.total > 0 ? origInvoice.taxTotal / origInvoice.total : 0;
  const tax = round2(total * taxRatio);
  const taxable = round2(total - tax);
  const gst = splitGst(tax, origInvoice?.intraState ?? true);

  const lines: DraftJournalLineInput[] = [
    { accountId: salesAcc.id, debit: taxable, credit: 0, description: `Sales Return ${ret.returnNo}` },
  ];
  if (gst.cgst > 0 && outCgst) lines.push({ accountId: outCgst.id, debit: gst.cgst, credit: 0, description: `Output CGST Reversal ${ret.returnNo}` });
  if (gst.sgst > 0 && outSgst) lines.push({ accountId: outSgst.id, debit: gst.sgst, credit: 0, description: `Output SGST Reversal ${ret.returnNo}` });
  if (gst.igst > 0 && outIgst) lines.push({ accountId: outIgst.id, debit: gst.igst, credit: 0, description: `Output IGST Reversal ${ret.returnNo}` });

  lines.push({
    accountId: ar.id,
    debit: 0,
    credit: total,
    partyType: "customer",
    partyId: ret.customerId,
    description: `Credit Note ${ret.returnNo}`,
  });

  const restoredCost = round2(options.restoredCostTotal ?? 0);
  if (restoredCost > 0 && invAsset && cogs) {
    lines.push({ accountId: invAsset.id, debit: restoredCost, credit: 0, description: `Restored inventory ${ret.returnNo}` });
    lines.push({ accountId: cogs.id, debit: 0, credit: restoredCost, description: `COGS reversal ${ret.returnNo}` });
  }

  return lines;
}

export function buildPurchaseReturnPostingLines(
  ret: PurchaseReturn,
  origBill: PurchaseInvoice | null | undefined,
  sys: Map<SystemAccountRole, Account>
): DraftJournalLineInput[] {
  const ap = sys.get("accounts_payable");
  const invAsset = sys.get("inventory_asset") ?? sys.get("purchase_expense");
  const inCgst = sys.get("input_cgst");
  const inSgst = sys.get("input_sgst");
  const inIgst = sys.get("input_igst");
  if (!ap || !invAsset) return [];

  const total = round2(ret.total);
  const taxRatio =
    origBill && origBill.itcEligible && origBill.total > 0 ? origBill.taxTotal / origBill.total : 0;
  const tax = round2(total * taxRatio);
  const taxable = round2(total - tax);
  const gst = splitGst(tax, origBill?.intraState ?? true);

  const lines: DraftJournalLineInput[] = [
    {
      accountId: ap.id,
      debit: total,
      credit: 0,
      partyType: "supplier",
      partyId: ret.supplierId,
      description: `Debit Note ${ret.returnNo}`,
    },
    {
      accountId: invAsset.id,
      debit: 0,
      credit: taxable,
      description: `Inventory return ${ret.returnNo}`,
    },
  ];
  if (gst.cgst > 0 && inCgst) lines.push({ accountId: inCgst.id, debit: 0, credit: gst.cgst, description: `Input CGST Reversal ${ret.returnNo}` });
  if (gst.sgst > 0 && inSgst) lines.push({ accountId: inSgst.id, debit: 0, credit: gst.sgst, description: `Input SGST Reversal ${ret.returnNo}` });
  if (gst.igst > 0 && inIgst) lines.push({ accountId: inIgst.id, debit: 0, credit: gst.igst, description: `Input IGST Reversal ${ret.returnNo}` });

  return lines;
}

export function buildPaymentPostingLines(
  payment: Payment,
  sys: Map<SystemAccountRole, Account>,
  options: { isAdvance?: boolean; cashOrBankAccountId?: string } = {}
): DraftJournalLineInput[] {
  const cash = sys.get("cash_in_hand");
  const bank = sys.get("bank_default");
  const ar = sys.get("accounts_receivable");
  const ap = sys.get("accounts_payable");
  const custAdv = sys.get("customer_advances");
  const supAdv = sys.get("supplier_advances");

  const mode = payment.mode.toLowerCase();
  const moneyAccountId =
    options.cashOrBankAccountId ?? (mode === "cash" ? cash?.id : bank?.id) ?? cash?.id ?? bank?.id;
  if (!moneyAccountId) return [];

  const amt = round2(payment.amount);
  const allocSum = round2((payment.allocations ?? []).reduce((s, a) => s + a.amount, 0));
  const legacyAlloc =
    (payment.allocations?.length ?? 0) === 0 && (payment.salesInvoiceId || payment.purchaseInvoiceId)
      ? amt
      : 0;
  const allocated = options.isAdvance ? 0 : Math.min(amt, Math.max(allocSum, legacyAlloc));
  const unallocated = round2(Math.max(0, amt - allocated));

  if (payment.direction === "in") {
    if (!ar && !custAdv) return [];
    const lines: DraftJournalLineInput[] = [
      { accountId: moneyAccountId, debit: amt, credit: 0, description: `Receipt (${payment.mode})` },
    ];
    if (allocated > 0 && ar) {
      lines.push({
        accountId: ar.id,
        debit: 0,
        credit: allocated,
        partyType: "customer",
        partyId: payment.partyId,
        description: `${payment.documentNo ?? "Receipt"} — Invoice Settlement`,
      });
    }
    if (unallocated > 0) {
      const advAcc = custAdv ?? ar;
      if (advAcc) {
        lines.push({
          accountId: advAcc.id,
          debit: 0,
          credit: unallocated,
          partyType: "customer",
          partyId: payment.partyId,
          description: `${payment.documentNo ?? "Receipt"} — Advance / On-Account`,
        });
      }
    }
    return lines;
  } else {
    if (!ap && !supAdv) return [];
    const lines: DraftJournalLineInput[] = [];
    if (allocated > 0 && ap) {
      lines.push({
        accountId: ap.id,
        debit: allocated,
        credit: 0,
        partyType: "supplier",
        partyId: payment.partyId,
        description: `${payment.documentNo ?? "Payment"} — Bill Settlement`,
      });
    }
    if (unallocated > 0) {
      const advAcc = supAdv ?? ap;
      if (advAcc) {
        lines.push({
          accountId: advAcc.id,
          debit: unallocated,
          credit: 0,
          partyType: "supplier",
          partyId: payment.partyId,
          description: `${payment.documentNo ?? "Payment"} — Advance / On-Account`,
        });
      }
    }
    lines.push({ accountId: moneyAccountId, debit: 0, credit: amt, description: `Payment (${payment.mode})` });
    return lines;
  }
}

// ── PHASE 4: FINANCIAL STATEMENTS FROM POSTED JOURNALS ───────────────────────
export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  accountGroup: AccountGroup;
  subgroup: string;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
}

export function buildTrialBalance(
  accounts: Account[],
  entries: JournalEntry[],
  from: string,
  to: string
): TrialBalanceReport {
  const posted = entries.filter((e) => e.status === "posted" || e.status === "reversed");
  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const acc of accounts) {
    let netOpening = acc.openingBalanceType === "debit" ? acc.openingBalance : -acc.openingBalance;
    let periodDr = 0;
    let periodCr = 0;

    for (const entry of posted) {
      const d = entry.voucherDate.slice(0, 10);
      if (to && d > to) continue;
      for (const line of entry.lines) {
        if (line.accountId !== acc.id) continue;
        if (from && d < from) {
          netOpening += line.debit - line.credit;
        } else {
          periodDr += line.debit;
          periodCr += line.credit;
        }
      }
    }

    const openingDebit = netOpening > 0 ? round2(netOpening) : 0;
    const openingCredit = netOpening < 0 ? round2(-netOpening) : 0;
    const netClosing = round2(netOpening + periodDr - periodCr);
    const closingDebit = netClosing > 0 ? netClosing : 0;
    const closingCredit = netClosing < 0 ? -netClosing : 0;

    if (openingDebit === 0 && openingCredit === 0 && periodDr === 0 && periodCr === 0) continue;

    rows.push({
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountGroup: acc.accountGroup,
      subgroup: acc.subgroup,
      openingDebit,
      openingCredit,
      periodDebit: round2(periodDr),
      periodCredit: round2(periodCr),
      closingDebit,
      closingCredit,
    });
    totalDebit = round2(totalDebit + closingDebit);
    totalCredit = round2(totalCredit + closingCredit);
  }

  return {
    rows,
    totalDebit,
    totalCredit,
    isBalanced: Math.abs(totalDebit - totalCredit) <= 0.01,
  };
}

export interface ProfitAndLossReport {
  incomeRows: Array<{ accountId: string; code: string; name: string; subgroup: string; amount: number }>;
  expenseRows: Array<{ accountId: string; code: string; name: string; subgroup: string; amount: number }>;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}

export function buildProfitAndLoss(
  accounts: Account[],
  entries: JournalEntry[],
  from: string,
  to: string
): ProfitAndLossReport {
  const tb = buildTrialBalance(accounts, entries, from, to);
  const incomeRows: ProfitAndLossReport["incomeRows"] = [];
  const expenseRows: ProfitAndLossReport["expenseRows"] = [];
  let totalIncome = 0;
  let totalExpense = 0;

  for (const r of tb.rows) {
    if (r.accountGroup === "income") {
      const amt = round2(r.periodCredit - r.periodDebit);
      incomeRows.push({ accountId: r.accountId, code: r.code, name: r.name, subgroup: r.subgroup, amount: amt });
      totalIncome = round2(totalIncome + amt);
    } else if (r.accountGroup === "expense") {
      const amt = round2(r.periodDebit - r.periodCredit);
      expenseRows.push({ accountId: r.accountId, code: r.code, name: r.name, subgroup: r.subgroup, amount: amt });
      totalExpense = round2(totalExpense + amt);
    }
  }

  return {
    incomeRows,
    expenseRows,
    totalIncome,
    totalExpense,
    netProfit: round2(totalIncome - totalExpense),
  };
}

export interface BalanceSheetReport {
  assets: Array<{ code: string; name: string; subgroup: string; amount: number }>;
  liabilities: Array<{ code: string; name: string; subgroup: string; amount: number }>;
  equity: Array<{ code: string; name: string; subgroup: string; amount: number }>;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  currentYearProfit: number;
  isBalanced: boolean;
}

export function buildBalanceSheet(
  accounts: Account[],
  entries: JournalEntry[],
  asOfDate: string
): BalanceSheetReport {
  const tb = buildTrialBalance(accounts, entries, "", asOfDate);
  const assets: BalanceSheetReport["assets"] = [];
  const liabilities: BalanceSheetReport["liabilities"] = [];
  const equity: BalanceSheetReport["equity"] = [];
  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalEquity = 0;
  let currentYearProfit = 0;

  for (const r of tb.rows) {
    const netDr = round2(r.closingDebit - r.closingCredit);
    if (r.accountGroup === "asset") {
      assets.push({ code: r.code, name: r.name, subgroup: r.subgroup, amount: netDr });
      totalAssets = round2(totalAssets + netDr);
    } else if (r.accountGroup === "liability") {
      const amt = round2(-netDr);
      liabilities.push({ code: r.code, name: r.name, subgroup: r.subgroup, amount: amt });
      totalLiabilities = round2(totalLiabilities + amt);
    } else if (r.accountGroup === "equity") {
      const amt = round2(-netDr);
      equity.push({ code: r.code, name: r.name, subgroup: r.subgroup, amount: amt });
      totalEquity = round2(totalEquity + amt);
    } else if (r.accountGroup === "income") {
      currentYearProfit = round2(currentYearProfit + -netDr);
    } else if (r.accountGroup === "expense") {
      currentYearProfit = round2(currentYearProfit - netDr);
    }
  }

  const totalEqWithProfit = round2(totalEquity + currentYearProfit);
  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity: totalEqWithProfit,
    currentYearProfit,
    isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEqWithProfit)) <= 0.01,
  };
}

export interface GeneralLedgerRow {
  date: string;
  voucherNo: string;
  voucherType: string;
  narration: string;
  debit: number;
  credit: number;
  runningBalance: number;
  journalEntryId: string;
}

export function buildGeneralLedger(
  account: Account,
  entries: JournalEntry[],
  from: string,
  to: string
): { openingBalance: number; rows: GeneralLedgerRow[]; closingBalance: number } {
  const posted = entries
    .filter((e) => e.status === "posted" || e.status === "reversed")
    .sort((a, b) => a.voucherDate.localeCompare(b.voucherDate));

  let running = account.openingBalanceType === "debit" ? account.openingBalance : -account.openingBalance;
  const rows: GeneralLedgerRow[] = [];

  for (const e of posted) {
    const d = e.voucherDate.slice(0, 10);
    if (to && d > to) continue;
    for (const l of e.lines) {
      if (l.accountId !== account.id) continue;
      if (from && d < from) {
        running = round2(running + l.debit - l.credit);
        continue;
      }
      running = round2(running + l.debit - l.credit);
      rows.push({
        date: d,
        voucherNo: e.voucherNo,
        voucherType: e.voucherType,
        narration: l.description || e.narration || "—",
        debit: round2(l.debit),
        credit: round2(l.credit),
        runningBalance: running,
        journalEntryId: e.id,
      });
    }
  }

  const opening =
    rows.length > 0
      ? round2(rows[0].runningBalance - rows[0].debit + rows[0].credit)
      : round2(running);

  return { openingBalance: opening, rows, closingBalance: round2(running) };
}

// ── PHASE 5: BANK STATEMENT IMPORT & MATCHING ────────────────────────────────
export interface ParsedBankLineInput {
  txnDate: string;
  description: string;
  reference: string | null;
  withdrawal: number;
  deposit: number;
  lineHash: string;
}

export function parseBankStatementCsv(csv: string): ParsedBankLineInput[] {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return [];
  const start = lines[0].toLowerCase().includes("date") ? 1 : 0;
  return lines.slice(start).map((raw, idx) => {
    const cols = raw.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const txnDate = cols[0] || new Date().toISOString().slice(0, 10);
    const description = cols[1] || `Bank Txn ${idx + 1}`;
    const reference = cols[2] || null;
    const withdrawal = round2(Math.max(0, Number(cols[3] ?? 0) || 0));
    const deposit = round2(Math.max(0, Number(cols[4] ?? 0) || 0));
    const lineHash = `${txnDate}|${description.toLowerCase()}|${reference ?? ""}|${withdrawal}|${deposit}`;
    return { txnDate, description, reference, withdrawal, deposit, lineHash };
  });
}

export function findMatchingJournalLine(
  stmtLine: BankStatementLine,
  bankAccountId: string,
  entries: JournalEntry[]
): string | null {
  const targetDebit = stmtLine.deposit;
  const targetCredit = stmtLine.withdrawal;
  for (const e of entries) {
    if (e.status !== "posted" && e.status !== "reversed") continue;
    for (const l of e.lines) {
      if (l.accountId !== bankAccountId) continue;
      const amtMatch =
        (targetDebit > 0 && Math.abs(l.debit - targetDebit) <= 0.01) ||
        (targetCredit > 0 && Math.abs(l.credit - targetCredit) <= 0.01);
      if (!amtMatch) continue;
      const dayDiff = Math.abs(
        (new Date(e.voucherDate).getTime() - new Date(stmtLine.txnDate).getTime()) / 86400000
      );
      if (dayDiff <= 5) return l.id;
    }
  }
  return null;
}

// ── PHASE 6: BUDGETS & FIXED ASSET DEPRECIATION ──────────────────────────────
export function computeBudgetVsActual(
  budgets: BudgetEntry[],
  accounts: Account[],
  entries: JournalEntry[],
  fy: string
) {
  const { startDate, endDate } = financialYearBounds(fy);
  const tb = buildTrialBalance(accounts, entries, startDate, endDate);
  const tbMap = new Map(tb.rows.map((r) => [r.accountId, r]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  return budgets
    .filter((b) => b.financialYear === fy)
    .map((b) => {
      const acc = accMap.get(b.accountId);
      const row = tbMap.get(b.accountId);
      const actual = row
        ? round2(
            acc?.accountGroup === "income"
              ? row.periodCredit - row.periodDebit
              : row.periodDebit - row.periodCredit
          )
        : 0;
      const variance = round2(b.amount - actual);
      return {
        budgetId: b.id,
        accountName: acc?.name ?? "Unknown",
        budgetAmount: b.amount,
        actualAmount: actual,
        variance,
      };
    });
}

export function computeAnnualDepreciation(asset: FixedAsset): number {
  if (asset.status !== "active" || asset.usefulLifeYears <= 0) return 0;
  const depreciable = Math.max(0, asset.purchaseCost - asset.salvageValue);
  if (asset.depreciationMethod === "slm") {
    return round2(depreciable / asset.usefulLifeYears);
  }
  // WDV simple rate approximation based on useful life
  const wdvRate = 1 - Math.pow(Math.max(0.01, asset.salvageValue || 1) / Math.max(1, asset.purchaseCost), 1 / asset.usefulLifeYears);
  const nbv = Math.max(0, asset.purchaseCost - asset.accumulatedDepreciation);
  return round2(nbv * wdvRate);
}
