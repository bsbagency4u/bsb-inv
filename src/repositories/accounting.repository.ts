import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Account,
  AccountGroup,
  AccountingPeriod,
  BankAccount,
  BankStatementLine,
  BudgetEntry,
  CostCentre,
  CostCentreCategory,
  FixedAsset,
  JournalEntry,
  JournalEntryStatus,
  NormalBalance,
  RecurringJournal,
  SystemAccountRole,
  VoucherType,
} from "@/types/accounting";
import type { DraftJournalLineInput, ParsedBankLineInput } from "@/lib/accounting-engine";

export interface AccountCreateInput {
  code: string;
  name: string;
  accountGroup: AccountGroup;
  subgroup: string;
  parentId?: string | null;
  normalBalance: NormalBalance;
  systemRole?: SystemAccountRole | null;
  isSystem?: boolean;
  reconciliationRequired?: boolean;
  openingBalance?: number;
  openingBalanceType?: NormalBalance;
}

export interface JournalEntryCreateInput {
  voucherNo: string;
  voucherType: VoucherType;
  voucherDate: string;
  financialYear: string;
  referenceNo?: string | null;
  narration?: string | null;
  status: JournalEntryStatus;
  sourceType?: string | null;
  sourceId?: string | null;
  postingEvent?: string | null;
  reversalOfId?: string | null;
  reversalReason?: string | null;
  branchName?: string | null;
  createdBy?: string | null;
  approvedBy?: string | null;
  postedAt?: string | null;
  lines: DraftJournalLineInput[];
}

export interface AccountingRepository {
  listAccounts(businessId: string): Promise<Account[]>;
  createAccount(businessId: string, input: AccountCreateInput): Promise<Account>;
  updateAccount(businessId: string, accountId: string, patch: Partial<AccountCreateInput> & { isActive?: boolean }): Promise<Account>;
  seedAccounts(businessId: string, inputs: AccountCreateInput[]): Promise<Account[]>;

  listPeriods(businessId: string): Promise<AccountingPeriod[]>;
  upsertPeriod(businessId: string, period: Omit<AccountingPeriod, "id" | "businessId">): Promise<AccountingPeriod>;

  listJournalEntries(businessId: string): Promise<JournalEntry[]>;
  createJournalEntry(businessId: string, input: JournalEntryCreateInput): Promise<JournalEntry>;
  updateJournalEntryStatus(
    businessId: string,
    entryId: string,
    status: JournalEntryStatus,
    extra?: { approvedBy?: string | null; postedAt?: string | null }
  ): Promise<void>;

  listCostCentres(businessId: string): Promise<CostCentre[]>;
  createCostCentre(businessId: string, input: { code: string; name: string; category: CostCentreCategory }): Promise<CostCentre>;

  listBudgets(businessId: string): Promise<BudgetEntry[]>;
  createBudget(businessId: string, input: Omit<BudgetEntry, "id" | "businessId" | "createdAt">): Promise<BudgetEntry>;

  listBankAccounts(businessId: string): Promise<BankAccount[]>;
  createBankAccount(businessId: string, input: Omit<BankAccount, "id" | "businessId" | "createdAt">): Promise<BankAccount>;
  listBankStatementLines(businessId: string, bankAccountId?: string): Promise<BankStatementLine[]>;
  importBankStatementLines(businessId: string, bankAccountId: string, lines: ParsedBankLineInput[]): Promise<BankStatementLine[]>;
  updateBankStatementLineStatus(
    businessId: string,
    lineId: string,
    status: BankStatementLine["status"],
    matchedJournalLineId?: string | null,
    userId?: string | null
  ): Promise<void>;

  listFixedAssets(businessId: string): Promise<FixedAsset[]>;
  createFixedAsset(businessId: string, input: Omit<FixedAsset, "id" | "businessId" | "createdAt">): Promise<FixedAsset>;
  updateFixedAsset(businessId: string, assetId: string, patch: Partial<FixedAsset>): Promise<FixedAsset>;

  listRecurringJournals(businessId: string): Promise<RecurringJournal[]>;
  createRecurringJournal(businessId: string, input: Omit<RecurringJournal, "id" | "businessId" | "createdAt">): Promise<RecurringJournal>;
}

const isMissingTable = (err: { code?: string } | null) =>
  err?.code === "PGRST205" || err?.code === "42P01";

function mapAccount(r: Record<string, unknown>): Account {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    code: String(r.code),
    name: String(r.name),
    accountGroup: r.account_group as AccountGroup,
    subgroup: String(r.subgroup),
    parentId: r.parent_id ? String(r.parent_id) : null,
    normalBalance: r.normal_balance as NormalBalance,
    systemRole: (r.system_role as SystemAccountRole) ?? null,
    isSystem: Boolean(r.is_system),
    reconciliationRequired: Boolean(r.reconciliation_required),
    openingBalance: Number(r.opening_balance ?? 0),
    openingBalanceType: (r.opening_balance_type as NormalBalance) ?? "debit",
    isActive: r.is_active !== false,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapPeriod(r: Record<string, unknown>): AccountingPeriod {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    financialYear: String(r.financial_year),
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    isLocked: Boolean(r.is_locked),
    gstLocked: Boolean(r.gst_locked),
    isClosed: Boolean(r.is_closed),
    lockedBy: r.locked_by ? String(r.locked_by) : null,
    lockedAt: r.locked_at ? String(r.locked_at) : null,
  };
}

export class SupabaseAccountingRepository implements AccountingRepository {
  constructor(private client: SupabaseClient) {}

  async listAccounts(businessId: string): Promise<Account[]> {
    const { data, error } = await this.client
      .from("accounts")
      .select("*")
      .eq("business_id", businessId)
      .order("code");
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map(mapAccount);
  }

  async createAccount(businessId: string, input: AccountCreateInput): Promise<Account> {
    const { data, error } = await this.client
      .from("accounts")
      .insert({
        business_id: businessId,
        code: input.code,
        name: input.name,
        account_group: input.accountGroup,
        subgroup: input.subgroup,
        parent_id: input.parentId ?? null,
        normal_balance: input.normalBalance,
        system_role: input.systemRole ?? null,
        is_system: input.isSystem ?? false,
        reconciliation_required: input.reconciliationRequired ?? false,
        opening_balance: input.openingBalance ?? 0,
        opening_balance_type: input.openingBalanceType ?? input.normalBalance,
      })
      .select()
      .single();
    if (error) throw error;
    return mapAccount(data);
  }

  async updateAccount(businessId: string, accountId: string, patch: Partial<AccountCreateInput> & { isActive?: boolean }): Promise<Account> {
    const { data, error } = await this.client
      .from("accounts")
      .update({
        name: patch.name,
        subgroup: patch.subgroup,
        opening_balance: patch.openingBalance,
        opening_balance_type: patch.openingBalanceType,
        is_active: patch.isActive,
      })
      .eq("business_id", businessId)
      .eq("id", accountId)
      .select()
      .single();
    if (error) throw error;
    return mapAccount(data);
  }

  async seedAccounts(businessId: string, inputs: AccountCreateInput[]): Promise<Account[]> {
    const rows = inputs.map((i) => ({
      business_id: businessId,
      code: i.code,
      name: i.name,
      account_group: i.accountGroup,
      subgroup: i.subgroup,
      normal_balance: i.normalBalance,
      system_role: i.systemRole ?? null,
      is_system: i.isSystem ?? false,
      reconciliation_required: i.reconciliationRequired ?? false,
      opening_balance: i.openingBalance ?? 0,
      opening_balance_type: i.openingBalanceType ?? i.normalBalance,
    }));
    const { data, error } = await this.client
      .from("accounts")
      .upsert(rows, { onConflict: "business_id,code" })
      .select();
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map(mapAccount);
  }

  async listPeriods(businessId: string): Promise<AccountingPeriod[]> {
    const { data, error } = await this.client
      .from("accounting_periods")
      .select("*")
      .eq("business_id", businessId)
      .order("start_date", { ascending: false });
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map(mapPeriod);
  }

  async upsertPeriod(businessId: string, period: Omit<AccountingPeriod, "id" | "businessId">): Promise<AccountingPeriod> {
    const { data, error } = await this.client
      .from("accounting_periods")
      .upsert(
        {
          business_id: businessId,
          financial_year: period.financialYear,
          start_date: period.startDate,
          end_date: period.endDate,
          is_locked: period.isLocked,
          gst_locked: period.gstLocked,
          is_closed: period.isClosed,
          locked_by: period.lockedBy,
          locked_at: period.lockedAt,
        },
        { onConflict: "business_id,financial_year" }
      )
      .select()
      .single();
    if (error) throw error;
    return mapPeriod(data);
  }

  async listJournalEntries(businessId: string): Promise<JournalEntry[]> {
    const { data: entries, error } = await this.client
      .from("journal_entries")
      .select("*")
      .eq("business_id", businessId)
      .order("voucher_date", { ascending: false });
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    const { data: lines, error: lineErr } = await this.client
      .from("journal_lines")
      .select("*")
      .eq("business_id", businessId)
      .order("line_order");
    if (lineErr) throw lineErr;

    const lineMap = new Map<string, JournalEntry["lines"]>();
    for (const l of lines ?? []) {
      const entryId = String(l.journal_entry_id);
      const list = lineMap.get(entryId) ?? [];
      list.push({
        id: String(l.id),
        businessId: String(l.business_id),
        journalEntryId: entryId,
        accountId: String(l.account_id),
        debit: Number(l.debit),
        credit: Number(l.credit),
        partyType: (l.party_type as "customer" | "supplier" | null) ?? null,
        partyId: l.party_id ? String(l.party_id) : null,
        costCentreId: l.cost_centre_id ? String(l.cost_centre_id) : null,
        description: l.description ? String(l.description) : null,
        lineOrder: Number(l.line_order ?? 0),
      });
      lineMap.set(entryId, list);
    }

    return (entries ?? []).map((e) => ({
      id: String(e.id),
      businessId: String(e.business_id),
      voucherNo: String(e.voucher_no),
      voucherType: e.voucher_type as VoucherType,
      voucherDate: String(e.voucher_date),
      financialYear: String(e.financial_year),
      referenceNo: e.reference_no ? String(e.reference_no) : null,
      narration: e.narration ? String(e.narration) : null,
      status: e.status as JournalEntryStatus,
      sourceType: e.source_type ? String(e.source_type) : null,
      sourceId: e.source_id ? String(e.source_id) : null,
      postingEvent: e.posting_event ? String(e.posting_event) : null,
      reversalOfId: e.reversal_of_id ? String(e.reversal_of_id) : null,
      reversalReason: e.reversal_reason ? String(e.reversal_reason) : null,
      branchName: e.branch_name ? String(e.branch_name) : null,
      createdBy: e.created_by ? String(e.created_by) : null,
      approvedBy: e.approved_by ? String(e.approved_by) : null,
      postedAt: e.posted_at ? String(e.posted_at) : null,
      lines: lineMap.get(String(e.id)) ?? [],
      createdAt: String(e.created_at),
      updatedAt: String(e.updated_at),
    }));
  }

  async createJournalEntry(businessId: string, input: JournalEntryCreateInput): Promise<JournalEntry> {
    const { data: entry, error } = await this.client
      .from("journal_entries")
      .insert({
        business_id: businessId,
        voucher_no: input.voucherNo,
        voucher_type: input.voucherType,
        voucher_date: input.voucherDate,
        financial_year: input.financialYear,
        reference_no: input.referenceNo ?? null,
        narration: input.narration ?? null,
        status: input.status,
        source_type: input.sourceType ?? null,
        source_id: input.sourceId ?? null,
        posting_event: input.postingEvent ?? null,
        reversal_of_id: input.reversalOfId ?? null,
        reversal_reason: input.reversalReason ?? null,
        branch_name: input.branchName ?? null,
        created_by: input.createdBy ?? null,
        approved_by: input.approvedBy ?? null,
        posted_at: input.postedAt ?? null,
      })
      .select()
      .single();
    if (error) throw error;

    const lineRows = input.lines.map((l, idx) => ({
      business_id: businessId,
      journal_entry_id: entry.id,
      account_id: l.accountId,
      debit: l.debit,
      credit: l.credit,
      party_type: l.partyType ?? null,
      party_id: l.partyId ?? null,
      cost_centre_id: l.costCentreId ?? null,
      description: l.description ?? null,
      line_order: idx,
    }));
    const { data: insertedLines, error: lErr } = await this.client
      .from("journal_lines")
      .insert(lineRows)
      .select();
    if (lErr) throw lErr;

    return {
      id: String(entry.id),
      businessId,
      voucherNo: String(entry.voucher_no),
      voucherType: entry.voucher_type as VoucherType,
      voucherDate: String(entry.voucher_date),
      financialYear: String(entry.financial_year),
      referenceNo: entry.reference_no ? String(entry.reference_no) : null,
      narration: entry.narration ? String(entry.narration) : null,
      status: entry.status as JournalEntryStatus,
      sourceType: entry.source_type ? String(entry.source_type) : null,
      sourceId: entry.source_id ? String(entry.source_id) : null,
      postingEvent: entry.posting_event ? String(entry.posting_event) : null,
      reversalOfId: entry.reversal_of_id ? String(entry.reversal_of_id) : null,
      reversalReason: entry.reversal_reason ? String(entry.reversal_reason) : null,
      branchName: entry.branch_name ? String(entry.branch_name) : null,
      createdBy: entry.created_by ? String(entry.created_by) : null,
      approvedBy: entry.approved_by ? String(entry.approved_by) : null,
      postedAt: entry.posted_at ? String(entry.posted_at) : null,
      lines: (insertedLines ?? []).map((l) => ({
        id: String(l.id),
        businessId,
        journalEntryId: String(entry.id),
        accountId: String(l.account_id),
        debit: Number(l.debit),
        credit: Number(l.credit),
        partyType: (l.party_type as "customer" | "supplier" | null) ?? null,
        partyId: l.party_id ? String(l.party_id) : null,
        costCentreId: l.cost_centre_id ? String(l.cost_centre_id) : null,
        description: l.description ? String(l.description) : null,
        lineOrder: Number(l.line_order ?? 0),
      })),
      createdAt: String(entry.created_at),
      updatedAt: String(entry.updated_at),
    };
  }

  async updateJournalEntryStatus(
    businessId: string,
    entryId: string,
    status: JournalEntryStatus,
    extra?: { approvedBy?: string | null; postedAt?: string | null }
  ): Promise<void> {
    const { error } = await this.client
      .from("journal_entries")
      .update({
        status,
        approved_by: extra?.approvedBy,
        posted_at: extra?.postedAt,
      })
      .eq("business_id", businessId)
      .eq("id", entryId);
    if (error) throw error;
  }

  async listCostCentres(businessId: string): Promise<CostCentre[]> {
    const { data, error } = await this.client.from("cost_centres").select("*").eq("business_id", businessId);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      code: String(r.code),
      name: String(r.name),
      category: r.category as CostCentreCategory,
      isActive: r.is_active !== false,
      createdAt: String(r.created_at),
    }));
  }

  async createCostCentre(businessId: string, input: { code: string; name: string; category: CostCentreCategory }): Promise<CostCentre> {
    const { data, error } = await this.client
      .from("cost_centres")
      .insert({ business_id: businessId, code: input.code, name: input.name, category: input.category })
      .select()
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      businessId,
      code: String(data.code),
      name: String(data.name),
      category: data.category as CostCentreCategory,
      isActive: true,
      createdAt: String(data.created_at),
    };
  }

  async listBudgets(businessId: string): Promise<BudgetEntry[]> {
    const { data, error } = await this.client.from("budgets").select("*").eq("business_id", businessId);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      financialYear: String(r.financial_year),
      periodMonth: r.period_month == null ? null : Number(r.period_month),
      accountId: String(r.account_id),
      costCentreId: r.cost_centre_id ? String(r.cost_centre_id) : null,
      amount: Number(r.amount),
      createdAt: String(r.created_at),
    }));
  }

  async createBudget(businessId: string, input: Omit<BudgetEntry, "id" | "businessId" | "createdAt">): Promise<BudgetEntry> {
    const { data, error } = await this.client
      .from("budgets")
      .insert({
        business_id: businessId,
        financial_year: input.financialYear,
        period_month: input.periodMonth,
        account_id: input.accountId,
        cost_centre_id: input.costCentreId,
        amount: input.amount,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      businessId,
      financialYear: String(data.financial_year),
      periodMonth: data.period_month == null ? null : Number(data.period_month),
      accountId: String(data.account_id),
      costCentreId: data.cost_centre_id ? String(data.cost_centre_id) : null,
      amount: Number(data.amount),
      createdAt: String(data.created_at),
    };
  }

  async listBankAccounts(businessId: string): Promise<BankAccount[]> {
    const { data, error } = await this.client.from("bank_accounts").select("*").eq("business_id", businessId);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      accountId: String(r.account_id),
      bankName: String(r.bank_name),
      accountNumber: String(r.account_number),
      ifsc: r.ifsc ? String(r.ifsc) : null,
      branch: r.branch ? String(r.branch) : null,
      isCash: Boolean(r.is_cash),
      openingBalance: Number(r.opening_balance ?? 0),
      isActive: r.is_active !== false,
      createdAt: String(r.created_at),
    }));
  }

  async createBankAccount(businessId: string, input: Omit<BankAccount, "id" | "businessId" | "createdAt">): Promise<BankAccount> {
    const { data, error } = await this.client
      .from("bank_accounts")
      .insert({
        business_id: businessId,
        account_id: input.accountId,
        bank_name: input.bankName,
        account_number: input.accountNumber,
        ifsc: input.ifsc,
        branch: input.branch,
        is_cash: input.isCash,
        opening_balance: input.openingBalance,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      businessId,
      accountId: String(data.account_id),
      bankName: String(data.bank_name),
      accountNumber: String(data.account_number),
      ifsc: data.ifsc ? String(data.ifsc) : null,
      branch: data.branch ? String(data.branch) : null,
      isCash: Boolean(data.is_cash),
      openingBalance: Number(data.opening_balance ?? 0),
      isActive: true,
      createdAt: String(data.created_at),
    };
  }

  async listBankStatementLines(businessId: string, bankAccountId?: string): Promise<BankStatementLine[]> {
    let q = this.client.from("bank_statement_lines").select("*").eq("business_id", businessId).order("txn_date", { ascending: false });
    if (bankAccountId) q = q.eq("bank_account_id", bankAccountId);
    const { data, error } = await q;
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      bankAccountId: String(r.bank_account_id),
      txnDate: String(r.txn_date),
      description: String(r.description),
      reference: r.reference ? String(r.reference) : null,
      withdrawal: Number(r.withdrawal ?? 0),
      deposit: Number(r.deposit ?? 0),
      lineHash: String(r.line_hash),
      status: r.status as BankStatementLine["status"],
      matchedJournalLineId: r.matched_journal_line_id ? String(r.matched_journal_line_id) : null,
      reconciledAt: r.reconciled_at ? String(r.reconciled_at) : null,
      reconciledBy: r.reconciled_by ? String(r.reconciled_by) : null,
      createdAt: String(r.created_at),
    }));
  }

  async importBankStatementLines(businessId: string, bankAccountId: string, lines: ParsedBankLineInput[]): Promise<BankStatementLine[]> {
    const rows = lines.map((l) => ({
      business_id: businessId,
      bank_account_id: bankAccountId,
      txn_date: l.txnDate,
      description: l.description,
      reference: l.reference,
      withdrawal: l.withdrawal,
      deposit: l.deposit,
      line_hash: l.lineHash,
    }));
    const { data, error } = await this.client
      .from("bank_statement_lines")
      .upsert(rows, { onConflict: "business_id,bank_account_id,line_hash", ignoreDuplicates: true })
      .select();
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      bankAccountId: String(r.bank_account_id),
      txnDate: String(r.txn_date),
      description: String(r.description),
      reference: r.reference ? String(r.reference) : null,
      withdrawal: Number(r.withdrawal ?? 0),
      deposit: Number(r.deposit ?? 0),
      lineHash: String(r.line_hash),
      status: r.status as BankStatementLine["status"],
      matchedJournalLineId: r.matched_journal_line_id ? String(r.matched_journal_line_id) : null,
      reconciledAt: r.reconciled_at ? String(r.reconciled_at) : null,
      reconciledBy: r.reconciled_by ? String(r.reconciled_by) : null,
      createdAt: String(r.created_at),
    }));
  }

  async updateBankStatementLineStatus(
    businessId: string,
    lineId: string,
    status: BankStatementLine["status"],
    matchedJournalLineId?: string | null,
    userId?: string | null
  ): Promise<void> {
    const { error } = await this.client
      .from("bank_statement_lines")
      .update({
        status,
        matched_journal_line_id: matchedJournalLineId ?? null,
        reconciled_at: status === "reconciled" ? new Date().toISOString() : null,
        reconciled_by: status === "reconciled" ? (userId ?? null) : null,
      })
      .eq("business_id", businessId)
      .eq("id", lineId);
    if (error) throw error;
  }

  async listFixedAssets(businessId: string): Promise<FixedAsset[]> {
    const { data, error } = await this.client.from("fixed_assets").select("*").eq("business_id", businessId);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      assetCode: String(r.asset_code),
      name: String(r.name),
      category: String(r.category),
      assetAccountId: r.asset_account_id ? String(r.asset_account_id) : null,
      purchaseDate: String(r.purchase_date),
      capitalizationDate: String(r.capitalization_date),
      purchaseCost: Number(r.purchase_cost),
      salvageValue: Number(r.salvage_value ?? 0),
      usefulLifeYears: Number(r.useful_life_years ?? 5),
      depreciationMethod: (r.depreciation_method as "slm" | "wdv") ?? "slm",
      accumulatedDepreciation: Number(r.accumulated_depreciation ?? 0),
      status: (r.status as "active" | "disposed") ?? "active",
      disposalDate: r.disposal_date ? String(r.disposal_date) : null,
      disposalAmount: r.disposal_amount == null ? null : Number(r.disposal_amount),
      createdAt: String(r.created_at),
    }));
  }

  async createFixedAsset(businessId: string, input: Omit<FixedAsset, "id" | "businessId" | "createdAt">): Promise<FixedAsset> {
    const { data, error } = await this.client
      .from("fixed_assets")
      .insert({
        business_id: businessId,
        asset_code: input.assetCode,
        name: input.name,
        category: input.category,
        asset_account_id: input.assetAccountId,
        purchase_date: input.purchaseDate,
        capitalization_date: input.capitalizationDate,
        purchase_cost: input.purchaseCost,
        salvage_value: input.salvageValue,
        useful_life_years: input.usefulLifeYears,
        depreciation_method: input.depreciationMethod,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      ...input,
      id: String(data.id),
      businessId,
      createdAt: String(data.created_at),
    };
  }

  async updateFixedAsset(businessId: string, assetId: string, patch: Partial<FixedAsset>): Promise<FixedAsset> {
    const { data, error } = await this.client
      .from("fixed_assets")
      .update({
        accumulated_depreciation: patch.accumulatedDepreciation,
        status: patch.status,
        disposal_date: patch.disposalDate,
        disposal_amount: patch.disposalAmount,
      })
      .eq("business_id", businessId)
      .eq("id", assetId)
      .select()
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      businessId,
      assetCode: String(data.asset_code),
      name: String(data.name),
      category: String(data.category),
      assetAccountId: data.asset_account_id ? String(data.asset_account_id) : null,
      purchaseDate: String(data.purchase_date),
      capitalizationDate: String(data.capitalization_date),
      purchaseCost: Number(data.purchase_cost),
      salvageValue: Number(data.salvage_value ?? 0),
      usefulLifeYears: Number(data.useful_life_years ?? 5),
      depreciationMethod: (data.depreciation_method as "slm" | "wdv") ?? "slm",
      accumulatedDepreciation: Number(data.accumulated_depreciation ?? 0),
      status: (data.status as "active" | "disposed") ?? "active",
      disposalDate: data.disposal_date ? String(data.disposal_date) : null,
      disposalAmount: data.disposal_amount == null ? null : Number(data.disposal_amount),
      createdAt: String(data.created_at),
    };
  }

  async listRecurringJournals(businessId: string): Promise<RecurringJournal[]> {
    const { data, error } = await this.client.from("recurring_journals").select("*").eq("business_id", businessId);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data ?? []).map((r) => ({
      id: String(r.id),
      businessId: String(r.business_id),
      title: String(r.title),
      voucherType: r.voucher_type as VoucherType,
      frequency: r.frequency as RecurringJournal["frequency"],
      nextRunDate: String(r.next_run_date),
      narration: r.narration ? String(r.narration) : null,
      templateLines: Array.isArray(r.template_lines) ? r.template_lines : [],
      isActive: r.is_active !== false,
      createdAt: String(r.created_at),
    }));
  }

  async createRecurringJournal(businessId: string, input: Omit<RecurringJournal, "id" | "businessId" | "createdAt">): Promise<RecurringJournal> {
    const { data, error } = await this.client
      .from("recurring_journals")
      .insert({
        business_id: businessId,
        title: input.title,
        voucher_type: input.voucherType,
        frequency: input.frequency,
        next_run_date: input.nextRunDate,
        narration: input.narration,
        template_lines: input.templateLines,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      ...input,
      id: String(data.id),
      businessId,
      createdAt: String(data.created_at),
    };
  }
}
