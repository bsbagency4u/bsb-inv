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
  JournalEntryStatus,
  RecurringJournal,
} from "@/types/accounting";
import type { ParsedBankLineInput } from "@/lib/accounting-engine";
import type {
  AccountCreateInput,
  AccountingRepository,
  JournalEntryCreateInput,
} from "../accounting.repository";

let seq = 1;
const uid = (prefix: string) => `${prefix}-${Date.now()}-${seq++}`;

export class LocalAccountingRepository implements AccountingRepository {
  private accounts = new Map<string, Account[]>();
  private periods = new Map<string, AccountingPeriod[]>();
  private entries = new Map<string, JournalEntry[]>();
  private costCentres = new Map<string, CostCentre[]>();
  private budgets = new Map<string, BudgetEntry[]>();
  private bankAccounts = new Map<string, BankAccount[]>();
  private bankLines = new Map<string, BankStatementLine[]>();
  private assets = new Map<string, FixedAsset[]>();
  private recurring = new Map<string, RecurringJournal[]>();

  async listAccounts(businessId: string): Promise<Account[]> {
    return [...(this.accounts.get(businessId) ?? [])].sort((a, b) => a.code.localeCompare(b.code));
  }

  async createAccount(businessId: string, input: AccountCreateInput): Promise<Account> {
    const list = this.accounts.get(businessId) ?? [];
    if (list.some((a) => a.code === input.code)) {
      throw new Error(`Account code ${input.code} already exists.`);
    }
    const now = new Date().toISOString();
    const acc: Account = {
      id: uid("acc"),
      businessId,
      code: input.code,
      name: input.name,
      accountGroup: input.accountGroup,
      subgroup: input.subgroup,
      parentId: input.parentId ?? null,
      normalBalance: input.normalBalance,
      systemRole: input.systemRole ?? null,
      isSystem: input.isSystem ?? false,
      reconciliationRequired: input.reconciliationRequired ?? false,
      openingBalance: input.openingBalance ?? 0,
      openingBalanceType: input.openingBalanceType ?? input.normalBalance,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.accounts.set(businessId, [...list, acc]);
    return acc;
  }

  async updateAccount(businessId: string, accountId: string, patch: Partial<AccountCreateInput> & { isActive?: boolean }): Promise<Account> {
    const list = this.accounts.get(businessId) ?? [];
    const idx = list.findIndex((a) => a.id === accountId);
    if (idx < 0) throw new Error("Account not found.");
    const updated = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
    list[idx] = updated;
    return updated;
  }

  async seedAccounts(businessId: string, inputs: AccountCreateInput[]): Promise<Account[]> {
    const list = this.accounts.get(businessId) ?? [];
    const existingCodes = new Set(list.map((a) => a.code));
    for (const input of inputs) {
      if (!existingCodes.has(input.code)) {
        await this.createAccount(businessId, input);
      }
    }
    return this.listAccounts(businessId);
  }

  async listPeriods(businessId: string): Promise<AccountingPeriod[]> {
    return [...(this.periods.get(businessId) ?? [])];
  }

  async upsertPeriod(businessId: string, period: Omit<AccountingPeriod, "id" | "businessId">): Promise<AccountingPeriod> {
    const list = this.periods.get(businessId) ?? [];
    const idx = list.findIndex((p) => p.financialYear === period.financialYear);
    const next: AccountingPeriod = {
      id: idx >= 0 ? list[idx].id : uid("per"),
      businessId,
      ...period,
    };
    if (idx >= 0) list[idx] = next;
    else this.periods.set(businessId, [...list, next]);
    return next;
  }

  async listJournalEntries(businessId: string): Promise<JournalEntry[]> {
    return [...(this.entries.get(businessId) ?? [])];
  }

  async createJournalEntry(businessId: string, input: JournalEntryCreateInput): Promise<JournalEntry> {
    const list = this.entries.get(businessId) ?? [];
    if (
      input.sourceId &&
      input.status === "posted" &&
      list.some(
        (e) =>
          e.status === "posted" &&
          e.sourceType === input.sourceType &&
          e.sourceId === input.sourceId &&
          e.postingEvent === input.postingEvent
      )
    ) {
      throw new Error("Duplicate posting prevented for source transaction.");
    }
    const now = new Date().toISOString();
    const id = uid("je");
    const entry: JournalEntry = {
      id,
      businessId,
      voucherNo: input.voucherNo,
      voucherType: input.voucherType,
      voucherDate: input.voucherDate,
      financialYear: input.financialYear,
      referenceNo: input.referenceNo ?? null,
      narration: input.narration ?? null,
      status: input.status,
      sourceType: input.sourceType ?? null,
      sourceId: input.sourceId ?? null,
      postingEvent: input.postingEvent ?? null,
      reversalOfId: input.reversalOfId ?? null,
      reversalReason: input.reversalReason ?? null,
      branchName: input.branchName ?? null,
      createdBy: input.createdBy ?? null,
      approvedBy: input.approvedBy ?? null,
      postedAt: input.postedAt ?? null,
      lines: input.lines.map((l, idx) => ({
        id: uid("jl"),
        businessId,
        journalEntryId: id,
        accountId: l.accountId,
        debit: l.debit,
        credit: l.credit,
        partyType: l.partyType ?? null,
        partyId: l.partyId ?? null,
        costCentreId: l.costCentreId ?? null,
        description: l.description ?? null,
        lineOrder: idx,
      })),
      createdAt: now,
      updatedAt: now,
    };
    this.entries.set(businessId, [entry, ...list]);
    return entry;
  }

  async updateJournalEntryStatus(
    businessId: string,
    entryId: string,
    status: JournalEntryStatus,
    extra?: { approvedBy?: string | null; postedAt?: string | null }
  ): Promise<void> {
    const list = this.entries.get(businessId) ?? [];
    const idx = list.findIndex((e) => e.id === entryId);
    if (idx < 0) throw new Error("Journal entry not found.");
    list[idx] = {
      ...list[idx],
      status,
      approvedBy: extra?.approvedBy ?? list[idx].approvedBy,
      postedAt: extra?.postedAt ?? list[idx].postedAt,
      updatedAt: new Date().toISOString(),
    };
  }

  async listCostCentres(businessId: string): Promise<CostCentre[]> {
    return [...(this.costCentres.get(businessId) ?? [])];
  }

  async createCostCentre(businessId: string, input: { code: string; name: string; category: CostCentreCategory }): Promise<CostCentre> {
    const list = this.costCentres.get(businessId) ?? [];
    const item: CostCentre = { id: uid("cc"), businessId, ...input, isActive: true, createdAt: new Date().toISOString() };
    this.costCentres.set(businessId, [...list, item]);
    return item;
  }

  async listBudgets(businessId: string): Promise<BudgetEntry[]> {
    return [...(this.budgets.get(businessId) ?? [])];
  }

  async createBudget(businessId: string, input: Omit<BudgetEntry, "id" | "businessId" | "createdAt">): Promise<BudgetEntry> {
    const list = this.budgets.get(businessId) ?? [];
    const item: BudgetEntry = { id: uid("bdg"), businessId, ...input, createdAt: new Date().toISOString() };
    this.budgets.set(businessId, [...list, item]);
    return item;
  }

  async listBankAccounts(businessId: string): Promise<BankAccount[]> {
    return [...(this.bankAccounts.get(businessId) ?? [])];
  }

  async createBankAccount(businessId: string, input: Omit<BankAccount, "id" | "businessId" | "createdAt">): Promise<BankAccount> {
    const list = this.bankAccounts.get(businessId) ?? [];
    const item: BankAccount = { id: uid("ba"), businessId, ...input, createdAt: new Date().toISOString() };
    this.bankAccounts.set(businessId, [...list, item]);
    return item;
  }

  async listBankStatementLines(businessId: string, bankAccountId?: string): Promise<BankStatementLine[]> {
    const all = this.bankLines.get(businessId) ?? [];
    return bankAccountId ? all.filter((l) => l.bankAccountId === bankAccountId) : [...all];
  }

  async importBankStatementLines(businessId: string, bankAccountId: string, lines: ParsedBankLineInput[]): Promise<BankStatementLine[]> {
    const existing = this.bankLines.get(businessId) ?? [];
    const hashes = new Set(existing.filter((e) => e.bankAccountId === bankAccountId).map((e) => e.lineHash));
    const added: BankStatementLine[] = [];
    for (const l of lines) {
      if (hashes.has(l.lineHash)) continue;
      hashes.add(l.lineHash);
      added.push({
        id: uid("bsl"),
        businessId,
        bankAccountId,
        txnDate: l.txnDate,
        description: l.description,
        reference: l.reference,
        withdrawal: l.withdrawal,
        deposit: l.deposit,
        lineHash: l.lineHash,
        status: "unmatched",
        matchedJournalLineId: null,
        reconciledAt: null,
        reconciledBy: null,
        createdAt: new Date().toISOString(),
      });
    }
    this.bankLines.set(businessId, [...added, ...existing]);
    return added;
  }

  async updateBankStatementLineStatus(
    businessId: string,
    lineId: string,
    status: BankStatementLine["status"],
    matchedJournalLineId?: string | null,
    userId?: string | null
  ): Promise<void> {
    const list = this.bankLines.get(businessId) ?? [];
    const idx = list.findIndex((l) => l.id === lineId);
    if (idx < 0) return;
    list[idx] = {
      ...list[idx],
      status,
      matchedJournalLineId: matchedJournalLineId ?? null,
      reconciledAt: status === "reconciled" ? new Date().toISOString() : null,
      reconciledBy: status === "reconciled" ? (userId ?? null) : null,
    };
  }

  async listFixedAssets(businessId: string): Promise<FixedAsset[]> {
    return [...(this.assets.get(businessId) ?? [])];
  }

  async createFixedAsset(businessId: string, input: Omit<FixedAsset, "id" | "businessId" | "createdAt">): Promise<FixedAsset> {
    const list = this.assets.get(businessId) ?? [];
    const item: FixedAsset = { id: uid("fa"), businessId, ...input, createdAt: new Date().toISOString() };
    this.assets.set(businessId, [...list, item]);
    return item;
  }

  async updateFixedAsset(businessId: string, assetId: string, patch: Partial<FixedAsset>): Promise<FixedAsset> {
    const list = this.assets.get(businessId) ?? [];
    const idx = list.findIndex((a) => a.id === assetId);
    if (idx < 0) throw new Error("Asset not found.");
    list[idx] = { ...list[idx], ...patch };
    return list[idx];
  }

  async listRecurringJournals(businessId: string): Promise<RecurringJournal[]> {
    return [...(this.recurring.get(businessId) ?? [])];
  }

  async createRecurringJournal(businessId: string, input: Omit<RecurringJournal, "id" | "businessId" | "createdAt">): Promise<RecurringJournal> {
    const list = this.recurring.get(businessId) ?? [];
    const item: RecurringJournal = { id: uid("rj"), businessId, ...input, createdAt: new Date().toISOString() };
    this.recurring.set(businessId, [...list, item]);
    return item;
  }
}
