import { readStorage, writeStorage } from "./local-data";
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

const STORAGE_KEY = "accounting:v1";

interface AccountingStore {
  accounts: Record<string, Account[]>;
  periods: Record<string, AccountingPeriod[]>;
  entries: Record<string, JournalEntry[]>;
  costCentres: Record<string, CostCentre[]>;
  budgets: Record<string, BudgetEntry[]>;
  bankAccounts: Record<string, BankAccount[]>;
  bankLines: Record<string, BankStatementLine[]>;
  assets: Record<string, FixedAsset[]>;
  recurring: Record<string, RecurringJournal[]>;
}

const emptyStore = (): AccountingStore => ({
  accounts: {},
  periods: {},
  entries: {},
  costCentres: {},
  budgets: {},
  bankAccounts: {},
  bankLines: {},
  assets: {},
  recurring: {},
});

let seq = 1;
const uid = (prefix: string) => `${prefix}-${Date.now()}-${seq++}`;

export class LocalAccountingRepository implements AccountingRepository {
  private fallbackStore: AccountingStore = emptyStore();

  private loadStore(): AccountingStore {
    const raw = readStorage<Partial<AccountingStore>>(STORAGE_KEY, this.fallbackStore);
    return {
      accounts: raw.accounts ?? {},
      periods: raw.periods ?? {},
      entries: raw.entries ?? {},
      costCentres: raw.costCentres ?? {},
      budgets: raw.budgets ?? {},
      bankAccounts: raw.bankAccounts ?? {},
      bankLines: raw.bankLines ?? {},
      assets: raw.assets ?? {},
      recurring: raw.recurring ?? {},
    };
  }

  private saveStore(store: AccountingStore): void {
    this.fallbackStore = store;
    writeStorage(STORAGE_KEY, store);
  }

  async listAccounts(businessId: string): Promise<Account[]> {
    const store = this.loadStore();
    return [...(store.accounts[businessId] ?? [])].sort((a, b) => a.code.localeCompare(b.code));
  }

  async createAccount(businessId: string, input: AccountCreateInput): Promise<Account> {
    const store = this.loadStore();
    const list = store.accounts[businessId] ?? [];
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
    store.accounts[businessId] = [...list, acc];
    this.saveStore(store);
    return acc;
  }

  async updateAccount(businessId: string, accountId: string, patch: Partial<AccountCreateInput> & { isActive?: boolean }): Promise<Account> {
    const store = this.loadStore();
    const list = store.accounts[businessId] ?? [];
    const idx = list.findIndex((a) => a.id === accountId);
    if (idx < 0) throw new Error("Account not found.");
    const updated = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
    list[idx] = updated;
    store.accounts[businessId] = list;
    this.saveStore(store);
    return updated;
  }

  async seedAccounts(businessId: string, inputs: AccountCreateInput[]): Promise<Account[]> {
    const store = this.loadStore();
    const list = store.accounts[businessId] ?? [];
    const existingCodes = new Set(list.map((a) => a.code));
    for (const input of inputs) {
      if (!existingCodes.has(input.code)) {
        await this.createAccount(businessId, input);
      }
    }
    return this.listAccounts(businessId);
  }

  async listPeriods(businessId: string): Promise<AccountingPeriod[]> {
    const store = this.loadStore();
    return [...(store.periods[businessId] ?? [])];
  }

  async upsertPeriod(businessId: string, period: Omit<AccountingPeriod, "id" | "businessId">): Promise<AccountingPeriod> {
    const store = this.loadStore();
    const list = store.periods[businessId] ?? [];
    const idx = list.findIndex((p) => p.financialYear === period.financialYear);
    const next: AccountingPeriod = {
      id: idx >= 0 ? list[idx].id : uid("per"),
      businessId,
      ...period,
    };
    if (idx >= 0) list[idx] = next;
    else list.push(next);
    store.periods[businessId] = list;
    this.saveStore(store);
    return next;
  }

  async listJournalEntries(businessId: string): Promise<JournalEntry[]> {
    const store = this.loadStore();
    return [...(store.entries[businessId] ?? [])];
  }

  async createJournalEntry(businessId: string, input: JournalEntryCreateInput): Promise<JournalEntry> {
    const store = this.loadStore();
    const list = store.entries[businessId] ?? [];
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
    store.entries[businessId] = [entry, ...list];
    this.saveStore(store);
    return entry;
  }

  async updateJournalEntryStatus(
    businessId: string,
    entryId: string,
    status: JournalEntryStatus,
    extra?: { approvedBy?: string | null; postedAt?: string | null }
  ): Promise<void> {
    const store = this.loadStore();
    const list = store.entries[businessId] ?? [];
    const idx = list.findIndex((e) => e.id === entryId);
    if (idx < 0) throw new Error("Journal entry not found.");
    list[idx] = {
      ...list[idx],
      status,
      approvedBy: extra?.approvedBy ?? list[idx].approvedBy,
      postedAt: extra?.postedAt ?? list[idx].postedAt,
      updatedAt: new Date().toISOString(),
    };
    store.entries[businessId] = list;
    this.saveStore(store);
  }

  async listCostCentres(businessId: string): Promise<CostCentre[]> {
    const store = this.loadStore();
    return [...(store.costCentres[businessId] ?? [])];
  }

  async createCostCentre(businessId: string, input: { code: string; name: string; category: CostCentreCategory }): Promise<CostCentre> {
    const store = this.loadStore();
    const list = store.costCentres[businessId] ?? [];
    const item: CostCentre = { id: uid("cc"), businessId, ...input, isActive: true, createdAt: new Date().toISOString() };
    store.costCentres[businessId] = [...list, item];
    this.saveStore(store);
    return item;
  }

  async listBudgets(businessId: string): Promise<BudgetEntry[]> {
    const store = this.loadStore();
    return [...(store.budgets[businessId] ?? [])];
  }

  async createBudget(businessId: string, input: Omit<BudgetEntry, "id" | "businessId" | "createdAt">): Promise<BudgetEntry> {
    const store = this.loadStore();
    const list = store.budgets[businessId] ?? [];
    const item: BudgetEntry = { id: uid("bdg"), businessId, ...input, createdAt: new Date().toISOString() };
    store.budgets[businessId] = [...list, item];
    this.saveStore(store);
    return item;
  }

  async listBankAccounts(businessId: string): Promise<BankAccount[]> {
    const store = this.loadStore();
    return [...(store.bankAccounts[businessId] ?? [])];
  }

  async createBankAccount(businessId: string, input: Omit<BankAccount, "id" | "businessId" | "createdAt">): Promise<BankAccount> {
    const store = this.loadStore();
    const list = store.bankAccounts[businessId] ?? [];
    const item: BankAccount = { id: uid("ba"), businessId, ...input, createdAt: new Date().toISOString() };
    store.bankAccounts[businessId] = [...list, item];
    this.saveStore(store);
    return item;
  }

  async listBankStatementLines(businessId: string, bankAccountId?: string): Promise<BankStatementLine[]> {
    const store = this.loadStore();
    const all = store.bankLines[businessId] ?? [];
    return bankAccountId ? all.filter((l) => l.bankAccountId === bankAccountId) : [...all];
  }

  async importBankStatementLines(businessId: string, bankAccountId: string, lines: ParsedBankLineInput[]): Promise<BankStatementLine[]> {
    const store = this.loadStore();
    const existing = store.bankLines[businessId] ?? [];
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
    store.bankLines[businessId] = [...added, ...existing];
    this.saveStore(store);
    return added;
  }

  async updateBankStatementLineStatus(
    businessId: string,
    lineId: string,
    status: BankStatementLine["status"],
    matchedJournalLineId?: string | null,
    userId?: string | null
  ): Promise<void> {
    const store = this.loadStore();
    const list = store.bankLines[businessId] ?? [];
    const idx = list.findIndex((l) => l.id === lineId);
    if (idx < 0) return;
    list[idx] = {
      ...list[idx],
      status,
      matchedJournalLineId: matchedJournalLineId ?? null,
      reconciledAt: status === "reconciled" ? new Date().toISOString() : null,
      reconciledBy: status === "reconciled" ? (userId ?? null) : null,
    };
    store.bankLines[businessId] = list;
    this.saveStore(store);
  }

  async listFixedAssets(businessId: string): Promise<FixedAsset[]> {
    const store = this.loadStore();
    return [...(store.assets[businessId] ?? [])];
  }

  async createFixedAsset(businessId: string, input: Omit<FixedAsset, "id" | "businessId" | "createdAt">): Promise<FixedAsset> {
    const store = this.loadStore();
    const list = store.assets[businessId] ?? [];
    const item: FixedAsset = { id: uid("fa"), businessId, ...input, createdAt: new Date().toISOString() };
    store.assets[businessId] = [...list, item];
    this.saveStore(store);
    return item;
  }

  async updateFixedAsset(businessId: string, assetId: string, patch: Partial<FixedAsset>): Promise<FixedAsset> {
    const store = this.loadStore();
    const list = store.assets[businessId] ?? [];
    const idx = list.findIndex((a) => a.id === assetId);
    if (idx < 0) throw new Error("Asset not found.");
    list[idx] = { ...list[idx], ...patch };
    store.assets[businessId] = list;
    this.saveStore(store);
    return list[idx];
  }

  async listRecurringJournals(businessId: string): Promise<RecurringJournal[]> {
    const store = this.loadStore();
    return [...(store.recurring[businessId] ?? [])];
  }

  async createRecurringJournal(businessId: string, input: Omit<RecurringJournal, "id" | "businessId" | "createdAt">): Promise<RecurringJournal> {
    const store = this.loadStore();
    const list = store.recurring[businessId] ?? [];
    const item: RecurringJournal = { id: uid("rj"), businessId, ...input, createdAt: new Date().toISOString() };
    store.recurring[businessId] = [...list, item];
    this.saveStore(store);
    return item;
  }
}
