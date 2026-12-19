import type { Repositories } from "@/repositories/types";
import type { AuditService } from "./audit.service";
import type { AuthorizationService } from "./authorization.service";
import { AppError } from "@/lib/errors";
import { getCoaPresetForBusinessType } from "@/lib/accounting-presets";
import {
  buildBalanceSheet,
  buildGeneralLedger,
  buildPaymentPostingLines,
  buildProfitAndLoss,
  buildPurchasePostingLines,
  buildPurchaseReturnPostingLines,
  buildSalesPostingLines,
  buildSalesReturnPostingLines,
  buildTrialBalance,
  computeAnnualDepreciation,
  computeBudgetVsActual,
  financialYearBounds,
  findMatchingJournalLine,
  findPeriodLockError,
  indianFinancialYearForDate,
  parseBankStatementCsv,
  resolveSystemAccountMap,
  validateBalancedLines,
  type DraftJournalLineInput,
} from "@/lib/accounting-engine";
import type {
  Account,
  AccountingPeriod,
  BankAccount,
  BankStatementLine,
  BudgetEntry,
  CostCentre,
  CostCentreCategory,
  FixedAsset,
  JournalEntry,
  VoucherType,
} from "@/types/accounting";
import type {
  Payment,
  PurchaseInvoice,
  PurchaseReturn,
  SalesInvoice,
  SalesReturn,
} from "@/types/domain";

export class AccountingService {
  constructor(
    private repos: Repositories,
    private audits: AuditService,
    private auth: AuthorizationService
  ) {}

  private repo() {
    if (!this.repos.accounting) {
      throw AppError.validation("Accounting repository is not configured.");
    }
    return this.repos.accounting;
  }

  async ensureDefaultCoa(businessId: string): Promise<Account[]> {
    const repo = this.repo();
    const existing = await repo.listAccounts(businessId);
    if (existing.length > 0) return existing;
    const biz = await this.repos.businesses.getById(businessId);
    const presets = getCoaPresetForBusinessType(biz?.type);
    return repo.seedAccounts(businessId, presets);
  }

  async listAccounts(businessId: string): Promise<Account[]> {
    return this.ensureDefaultCoa(businessId);
  }

  async createAccount(
    businessId: string,
    userId: string,
    input: Parameters<NonNullable<Repositories["accounting"]>["createAccount"]>[1]
  ): Promise<Account> {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    const acc = await this.repo().createAccount(businessId, input);
    await this.audits.log({
      businessId,
      userId,
      action: "accounting.account.created",
      entityType: "account",
      entityId: acc.id,
      metadata: { code: acc.code, name: acc.name },
    });
    return acc;
  }

  async updateAccount(
    businessId: string,
    userId: string,
    accountId: string,
    patch: { name?: string; openingBalance?: number; openingBalanceType?: "debit" | "credit"; isActive?: boolean }
  ): Promise<Account> {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    const accounts = await this.repo().listAccounts(businessId);
    const target = accounts.find((a) => a.id === accountId);
    if (!target) throw AppError.notFound("Account not found.");
    if (target.isSystem && patch.isActive === false) {
      throw AppError.validation("System accounts cannot be deactivated.");
    }
    return this.repo().updateAccount(businessId, accountId, patch);
  }

  async listPeriods(businessId: string): Promise<AccountingPeriod[]> {
    return this.repo().listPeriods(businessId);
  }

  async setPeriodLock(
    businessId: string,
    userId: string,
    financialYear: string,
    lock: { isLocked: boolean; gstLocked?: boolean }
  ): Promise<AccountingPeriod> {
    await this.auth.requirePermission(businessId, userId, "accounting.lock");
    const bounds = financialYearBounds(financialYear);
    const period = await this.repo().upsertPeriod(businessId, {
      financialYear,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      isLocked: lock.isLocked,
      gstLocked: lock.gstLocked ?? lock.isLocked,
      isClosed: false,
      lockedBy: lock.isLocked ? userId : null,
      lockedAt: lock.isLocked ? new Date().toISOString() : null,
    });
    await this.audits.log({
      businessId,
      userId,
      action: "accounting.period.lock_changed",
      entityType: "accounting_period",
      entityId: period.id,
      metadata: { financialYear, isLocked: lock.isLocked },
    });
    return period;
  }

  async listJournalEntries(businessId: string): Promise<JournalEntry[]> {
    return this.repo().listJournalEntries(businessId);
  }

  private nextVoucherNo(entries: JournalEntry[], voucherType: VoucherType, fy: string): string {
    const prefix = voucherType.slice(0, 3).toUpperCase();
    const count = entries.filter((e) => e.voucherType === voucherType && e.financialYear === fy).length + 1;
    return `${prefix}/${fy}/${String(count).padStart(4, "0")}`;
  }

  async createVoucher(
    businessId: string,
    userId: string,
    input: {
      voucherType: VoucherType;
      voucherDate: string;
      voucherNo?: string;
      referenceNo?: string | null;
      narration?: string | null;
      branchName?: string | null;
      status?: "draft" | "pending_approval" | "posted";
      sourceType?: string | null;
      sourceId?: string | null;
      postingEvent?: string | null;
      lines: DraftJournalLineInput[];
    }
  ): Promise<JournalEntry> {
    const status = input.status ?? "posted";
    if (status === "posted") {
      await this.auth.requirePermission(businessId, userId, "accounting.post");
    }
    const periods = await this.repo().listPeriods(businessId);
    const lockErr = findPeriodLockError(input.voucherDate, periods);
    if (lockErr) throw AppError.validation(lockErr);

    const check = validateBalancedLines(input.lines);
    if (!check.ok) throw AppError.validation(check.error ?? "Invalid journal lines.");

    const existing = await this.repo().listJournalEntries(businessId);
    const fy = indianFinancialYearForDate(input.voucherDate);
    const voucherNo = input.voucherNo?.trim() || this.nextVoucherNo(existing, input.voucherType, fy);

    if (existing.some((e) => e.voucherType === input.voucherType && e.financialYear === fy && e.voucherNo === voucherNo)) {
      throw AppError.conflict(`Duplicate voucher number ${voucherNo} in ${fy}.`);
    }

    const entry = await this.repo().createJournalEntry(businessId, {
      voucherNo,
      voucherType: input.voucherType,
      voucherDate: input.voucherDate,
      financialYear: fy,
      referenceNo: input.referenceNo ?? null,
      narration: input.narration ?? null,
      status,
      sourceType: input.sourceType ?? null,
      sourceId: input.sourceId ?? null,
      postingEvent: input.postingEvent ?? null,
      branchName: input.branchName ?? null,
      createdBy: userId,
      approvedBy: status === "posted" ? userId : null,
      postedAt: status === "posted" ? new Date().toISOString() : null,
      lines: input.lines,
    });

    await this.audits.log({
      businessId,
      userId,
      action: "accounting.voucher.created",
      entityType: "journal_entry",
      entityId: entry.id,
      metadata: { voucherNo: entry.voucherNo, voucherType: entry.voucherType, status: entry.status, total: check.totalDebit },
    });
    return entry;
  }

  async approveAndPost(businessId: string, userId: string, entryId: string): Promise<void> {
    await this.auth.requirePermission(businessId, userId, "accounting.approve");
    const entries = await this.repo().listJournalEntries(businessId);
    const target = entries.find((e) => e.id === entryId);
    if (!target) throw AppError.notFound("Journal entry not found.");
    if (target.status === "posted") return;

    const periods = await this.repo().listPeriods(businessId);
    const lockErr = findPeriodLockError(target.voucherDate, periods);
    if (lockErr) throw AppError.validation(lockErr);

    const check = validateBalancedLines(target.lines);
    if (!check.ok) throw AppError.validation(check.error ?? "Entry is unbalanced.");

    await this.repo().updateJournalEntryStatus(businessId, entryId, "posted", {
      approvedBy: userId,
      postedAt: new Date().toISOString(),
    });
    await this.audits.log({
      businessId,
      userId,
      action: "accounting.voucher.posted",
      entityType: "journal_entry",
      entityId: entryId,
      metadata: { voucherNo: target.voucherNo },
    });
  }

  async reverseEntry(businessId: string, userId: string, entryId: string, reason: string): Promise<JournalEntry> {
    await this.auth.requirePermission(businessId, userId, "accounting.reverse");
    if (!reason.trim()) throw AppError.validation("Reversal reason is required.");
    const entries = await this.repo().listJournalEntries(businessId);
    const orig = entries.find((e) => e.id === entryId);
    if (!orig) throw AppError.notFound("Original journal entry not found.");
    if (orig.status !== "posted") throw AppError.validation("Only posted entries can be reversed.");

    const fy = indianFinancialYearForDate(orig.voucherDate);
    const reversalNo = `REV-${orig.voucherNo}`;
    const reversal = await this.repo().createJournalEntry(businessId, {
      voucherNo: reversalNo,
      voucherType: "journal",
      voucherDate: new Date().toISOString().slice(0, 10),
      financialYear: fy,
      referenceNo: orig.voucherNo,
      narration: `Reversal of ${orig.voucherNo}: ${reason.trim()}`,
      status: "posted",
      reversalOfId: orig.id,
      reversalReason: reason.trim(),
      createdBy: userId,
      approvedBy: userId,
      postedAt: new Date().toISOString(),
      lines: orig.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.credit,
        credit: l.debit,
        partyType: l.partyType,
        partyId: l.partyId,
        costCentreId: l.costCentreId,
        description: `Reversal: ${l.description ?? ""}`,
      })),
    });

    await this.repo().updateJournalEntryStatus(businessId, orig.id, "reversed");
    await this.audits.log({
      businessId,
      userId,
      action: "accounting.voucher.reversed",
      entityType: "journal_entry",
      entityId: orig.id,
      metadata: { reversalId: reversal.id, reason: reason.trim() },
    });
    return reversal;
  }

  // ── PHASE 2: AUTOMATIC SOURCE POSTINGS ─────────────────────────────────────
  async postSalesInvoice(businessId: string, userId: string, invoice: SalesInvoice, itemCostTotal = 0): Promise<JournalEntry | null> {
    if (!this.repos.accounting || invoice.status === "draft" || invoice.status === "cancelled") return null;
    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const lines = buildSalesPostingLines(invoice, sys, { itemCostTotal });
    if (lines.length < 2) return null;
    const existing = await this.repo().listJournalEntries(businessId);
    if (existing.some((e) => e.status === "posted" && e.sourceType === "sales_invoice" && e.sourceId === invoice.id && e.postingEvent === "post")) {
      return null;
    }
    return this.createVoucher(businessId, userId, {
      voucherType: "sales",
      voucherDate: invoice.invoiceDate,
      referenceNo: invoice.invoiceNo,
      narration: `Auto-post Sales Invoice ${invoice.invoiceNo}`,
      status: "posted",
      sourceType: "sales_invoice",
      sourceId: invoice.id,
      postingEvent: "post",
      lines,
    });
  }

  async postPurchaseInvoice(businessId: string, userId: string, bill: PurchaseInvoice): Promise<JournalEntry | null> {
    if (!this.repos.accounting || bill.status === "draft" || bill.status === "cancelled") return null;
    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const lines = buildPurchasePostingLines(bill, sys);
    if (lines.length < 2) return null;
    const existing = await this.repo().listJournalEntries(businessId);
    if (existing.some((e) => e.status === "posted" && e.sourceType === "purchase_invoice" && e.sourceId === bill.id && e.postingEvent === "post")) {
      return null;
    }
    return this.createVoucher(businessId, userId, {
      voucherType: "purchase",
      voucherDate: bill.invoiceDate,
      referenceNo: bill.billNo,
      narration: `Auto-post Purchase Bill ${bill.billNo}`,
      status: "posted",
      sourceType: "purchase_invoice",
      sourceId: bill.id,
      postingEvent: "post",
      lines,
    });
  }

  async postSalesReturn(businessId: string, userId: string, ret: SalesReturn, orig: SalesInvoice | null, restoredCostTotal = 0): Promise<JournalEntry | null> {
    if (!this.repos.accounting) return null;
    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const lines = buildSalesReturnPostingLines(ret, orig, sys, { restoredCostTotal });
    if (lines.length < 2) return null;
    return this.createVoucher(businessId, userId, {
      voucherType: "sales_return",
      voucherDate: ret.returnDate,
      referenceNo: ret.returnNo,
      narration: `Auto-post Sales Return ${ret.returnNo}`,
      status: "posted",
      sourceType: "sales_return",
      sourceId: ret.id,
      postingEvent: "post",
      lines,
    });
  }

  async postPurchaseReturn(businessId: string, userId: string, ret: PurchaseReturn, orig: PurchaseInvoice | null): Promise<JournalEntry | null> {
    if (!this.repos.accounting) return null;
    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const lines = buildPurchaseReturnPostingLines(ret, orig, sys);
    if (lines.length < 2) return null;
    return this.createVoucher(businessId, userId, {
      voucherType: "purchase_return",
      voucherDate: ret.returnDate,
      referenceNo: ret.returnNo,
      narration: `Auto-post Purchase Return ${ret.returnNo}`,
      status: "posted",
      sourceType: "purchase_return",
      sourceId: ret.id,
      postingEvent: "post",
      lines,
    });
  }

  async postPayment(
    businessId: string,
    userId: string,
    payment: Payment,
    options?: { cashOrBankAccountId?: string; isAdvance?: boolean }
  ): Promise<JournalEntry | null> {
    if (!this.repos.accounting || payment.status === "cancelled") return null;
    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const lines = buildPaymentPostingLines(payment, sys, options);
    if (lines.length < 2) return null;
    return this.createVoucher(businessId, userId, {
      voucherType: payment.direction === "in" ? "receipt" : "payment",
      voucherDate: payment.paymentDate,
      referenceNo: payment.documentNo ?? payment.reference,
      narration: `Auto-post ${payment.direction === "in" ? "Receipt" : "Payment"} (${payment.mode})`,
      status: "posted",
      sourceType: "payment",
      sourceId: payment.id,
      postingEvent: "post",
      lines,
    });
  }

  // ── PHASE 4: FINANCIAL STATEMENTS ──────────────────────────────────────────
  async trialBalance(businessId: string, from: string, to: string) {
    const [accounts, entries] = await Promise.all([
      this.ensureDefaultCoa(businessId),
      this.repo().listJournalEntries(businessId),
    ]);
    return buildTrialBalance(accounts, entries, from, to);
  }

  async profitAndLoss(businessId: string, from: string, to: string) {
    const [accounts, entries] = await Promise.all([
      this.ensureDefaultCoa(businessId),
      this.repo().listJournalEntries(businessId),
    ]);
    return buildProfitAndLoss(accounts, entries, from, to);
  }

  async balanceSheet(businessId: string, asOfDate: string) {
    const [accounts, entries] = await Promise.all([
      this.ensureDefaultCoa(businessId),
      this.repo().listJournalEntries(businessId),
    ]);
    return buildBalanceSheet(accounts, entries, asOfDate);
  }

  async generalLedger(businessId: string, accountId: string, from: string, to: string) {
    const [accounts, entries] = await Promise.all([
      this.ensureDefaultCoa(businessId),
      this.repo().listJournalEntries(businessId),
    ]);
    const account = accounts.find((a) => a.id === accountId);
    if (!account) throw AppError.notFound("Account not found.");
    return { account, ...buildGeneralLedger(account, entries, from, to) };
  }

  // ── PHASE 5: BANKING & RECONCILIATION ──────────────────────────────────────
  async listBankAccounts(businessId: string): Promise<BankAccount[]> {
    return this.repo().listBankAccounts(businessId);
  }

  async createBankAccount(
    businessId: string,
    userId: string,
    input: { bankName: string; accountNumber: string; ifsc?: string | null; branch?: string | null; isCash?: boolean; openingBalance?: number }
  ): Promise<BankAccount> {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    const accounts = await this.ensureDefaultCoa(businessId);
    const code = input.isCash ? `111${accounts.length}` : `112${accounts.length}`;
    const ledgerAcc = await this.repo().createAccount(businessId, {
      code,
      name: `${input.bankName} (${input.accountNumber.slice(-4)})`,
      accountGroup: "asset",
      subgroup: input.isCash ? "Cash in Hand" : "Bank Accounts",
      normalBalance: "debit",
      reconciliationRequired: true,
      openingBalance: input.openingBalance ?? 0,
    });
    return this.repo().createBankAccount(businessId, {
      accountId: ledgerAcc.id,
      bankName: input.bankName,
      accountNumber: input.accountNumber,
      ifsc: input.ifsc ?? null,
      branch: input.branch ?? null,
      isCash: Boolean(input.isCash),
      openingBalance: input.openingBalance ?? 0,
      isActive: true,
    });
  }

  async importBankStatement(businessId: string, userId: string, bankAccountId: string, csvText: string): Promise<BankStatementLine[]> {
    await this.auth.requirePermission(businessId, userId, "accounting.reconcile");
    const parsed = parseBankStatementCsv(csvText);
    return this.repo().importBankStatementLines(businessId, bankAccountId, parsed);
  }

  async autoMatchBankStatement(businessId: string, bankAccountId: string): Promise<BankStatementLine[]> {
    const bankAccs = await this.repo().listBankAccounts(businessId);
    const bank = bankAccs.find((b) => b.id === bankAccountId);
    if (!bank) throw AppError.notFound("Bank account not found.");
    const [lines, entries] = await Promise.all([
      this.repo().listBankStatementLines(businessId, bankAccountId),
      this.repo().listJournalEntries(businessId),
    ]);
    for (const line of lines) {
      if (line.status === "unmatched") {
        const matchId = findMatchingJournalLine(line, bank.accountId, entries);
        if (matchId) {
          await this.repo().updateBankStatementLineStatus(businessId, line.id, "matched", matchId);
        }
      }
    }
    return this.repo().listBankStatementLines(businessId, bankAccountId);
  }

  async reconcileBankLine(
    businessId: string,
    userId: string,
    lineId: string,
    status: "reconciled" | "unmatched" | "ignored",
    matchedJournalLineId?: string | null
  ): Promise<void> {
    await this.auth.requirePermission(businessId, userId, "accounting.reconcile");
    await this.repo().updateBankStatementLineStatus(businessId, lineId, status, matchedJournalLineId, userId);
  }

  // ── PHASE 6: COST CENTRES, BUDGETS & FIXED ASSETS ──────────────────────────
  async listCostCentres(businessId: string): Promise<CostCentre[]> {
    return this.repo().listCostCentres(businessId);
  }

  async createCostCentre(businessId: string, userId: string, input: { code: string; name: string; category: CostCentreCategory }) {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    return this.repo().createCostCentre(businessId, input);
  }

  async listBudgets(businessId: string, fy: string) {
    const [budgets, accounts, entries] = await Promise.all([
      this.repo().listBudgets(businessId),
      this.ensureDefaultCoa(businessId),
      this.repo().listJournalEntries(businessId),
    ]);
    return {
      budgets,
      variance: computeBudgetVsActual(budgets, accounts, entries, fy),
    };
  }

  async createBudget(businessId: string, userId: string, input: Omit<BudgetEntry, "id" | "businessId" | "createdAt">) {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    return this.repo().createBudget(businessId, input);
  }

  async listFixedAssets(businessId: string): Promise<FixedAsset[]> {
    return this.repo().listFixedAssets(businessId);
  }

  async createFixedAsset(businessId: string, userId: string, input: Omit<FixedAsset, "id" | "businessId" | "createdAt">) {
    await this.auth.requirePermission(businessId, userId, "accounting.manage");
    return this.repo().createFixedAsset(businessId, input);
  }

  async runAssetDepreciation(businessId: string, userId: string, assetId: string, dateIso: string): Promise<JournalEntry | null> {
    await this.auth.requirePermission(businessId, userId, "accounting.post");
    const assets = await this.repo().listFixedAssets(businessId);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) throw AppError.notFound("Asset not found.");
    const dep = computeAnnualDepreciation(asset);
    if (dep <= 0) return null;

    const accounts = await this.ensureDefaultCoa(businessId);
    const sys = resolveSystemAccountMap(accounts);
    const depExp = sys.get("depreciation_expense");
    const assetAccId = asset.assetAccountId ?? sys.get("fixed_assets")?.id;
    if (!depExp || !assetAccId) throw AppError.validation("Depreciation or Fixed Asset account missing.");

    const je = await this.createVoucher(businessId, userId, {
      voucherType: "depreciation",
      voucherDate: dateIso,
      referenceNo: asset.assetCode,
      narration: `Annual depreciation for ${asset.name}`,
      status: "posted",
      lines: [
        { accountId: depExp.id, debit: dep, credit: 0, description: `Depreciation ${asset.assetCode}` },
        { accountId: assetAccId, debit: 0, credit: dep, description: `Accumulated Dep ${asset.assetCode}` },
      ],
    });
    await this.repo().updateFixedAsset(businessId, asset.id, {
      accumulatedDepreciation: asset.accumulatedDepreciation + dep,
    });
    return je;
  }
}
