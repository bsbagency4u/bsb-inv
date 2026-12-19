-- BSB StockFlow — Enterprise Accounting & Finance Engine
-- Hierarchical COA, Double-Entry Journals, Period Locks, Banking & Reconciliation,
-- Cost Centres, Budgets, Fixed Assets, Recurring Journals, and RLS.

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  name text not null,
  account_group text not null check (account_group in ('asset', 'liability', 'equity', 'income', 'expense')),
  subgroup text not null,
  parent_id uuid references public.accounts(id) on delete set null,
  normal_balance text not null check (normal_balance in ('debit', 'credit')),
  system_role text,
  is_system boolean not null default false,
  reconciliation_required boolean not null default false,
  opening_balance numeric(14,2) not null default 0,
  opening_balance_type text not null default 'debit' check (opening_balance_type in ('debit', 'credit')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code)
);

create index if not exists idx_accounts_business_group on public.accounts (business_id, account_group);

create table if not exists public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  financial_year text not null,
  start_date date not null,
  end_date date not null,
  is_locked boolean not null default false,
  gst_locked boolean not null default false,
  is_closed boolean not null default false,
  locked_by uuid,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, financial_year)
);

create table if not exists public.cost_centres (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  name text not null,
  category text not null check (category in ('branch', 'department', 'counter', 'employee', 'salesperson', 'project', 'business_unit')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, code)
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  financial_year text not null,
  period_month integer check (period_month is null or (period_month between 1 and 12)),
  account_id uuid not null references public.accounts(id) on delete cascade,
  cost_centre_id uuid references public.cost_centres(id) on delete set null,
  amount numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  voucher_no text not null,
  voucher_type text not null check (voucher_type in (
    'payment', 'receipt', 'contra', 'journal', 'debit_note', 'credit_note',
    'expense', 'opening_balance', 'bank_charges', 'fixed_asset_purchase',
    'fixed_asset_disposal', 'depreciation', 'loan_interest', 'recurring',
    'sales', 'purchase', 'sales_return', 'purchase_return'
  )),
  voucher_date date not null,
  financial_year text not null,
  reference_no text,
  narration text,
  status text not null default 'draft' check (status in ('draft', 'pending_approval', 'posted', 'reversed', 'cancelled')),
  source_type text,
  source_id uuid,
  posting_event text,
  reversal_of_id uuid references public.journal_entries(id) on delete set null,
  reversal_reason text,
  branch_name text,
  created_by uuid,
  approved_by uuid,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, voucher_type, financial_year, voucher_no)
);

create unique index if not exists idx_journal_entries_idempotent_source
  on public.journal_entries (business_id, source_type, source_id, posting_event)
  where source_id is not null and status = 'posted';

create index if not exists idx_journal_entries_business_date
  on public.journal_entries (business_id, voucher_date, status);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  journal_entry_id uuid not null references public.journal_entries(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  party_type text check (party_type is null or party_type in ('customer', 'supplier')),
  party_id uuid,
  cost_centre_id uuid references public.cost_centres(id) on delete set null,
  description text,
  line_order integer not null default 0,
  check (not (debit > 0 and credit > 0))
);

create index if not exists idx_journal_lines_entry on public.journal_lines (journal_entry_id);
create index if not exists idx_journal_lines_account on public.journal_lines (business_id, account_id);

-- Enforce Total Debit = Total Credit whenever a journal entry is posted.
create or replace function public.enforce_balanced_journal_entry()
returns trigger
language plpgsql
as $$
declare
  v_debit numeric(14,2);
  v_credit numeric(14,2);
begin
  if new.status = 'posted' then
    select coalesce(sum(debit), 0), coalesce(sum(credit), 0)
      into v_debit, v_credit
      from public.journal_lines
     where journal_entry_id = new.id;
    if v_debit <= 0 or v_debit <> v_credit then
      raise exception 'Journal entry % must be balanced and non-zero before posting (Dr=%, Cr=%)', new.id, v_debit, v_credit;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_balanced_journal_entry on public.journal_entries;
create constraint trigger trg_enforce_balanced_journal_entry
  after insert or update of status on public.journal_entries
  deferrable initially deferred
  for each row execute function public.enforce_balanced_journal_entry();

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  bank_name text not null,
  account_number text not null,
  ifsc text,
  branch text,
  is_cash boolean not null default false,
  opening_balance numeric(14,2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  bank_account_id uuid not null references public.bank_accounts(id) on delete cascade,
  txn_date date not null,
  description text not null,
  reference text,
  withdrawal numeric(14,2) not null default 0,
  deposit numeric(14,2) not null default 0,
  line_hash text not null,
  status text not null default 'unmatched' check (status in ('unmatched', 'matched', 'reconciled', 'ignored')),
  matched_journal_line_id uuid references public.journal_lines(id) on delete set null,
  reconciled_at timestamptz,
  reconciled_by uuid,
  created_at timestamptz not null default now(),
  unique (business_id, bank_account_id, line_hash)
);

create table if not exists public.fixed_assets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  asset_code text not null,
  name text not null,
  category text not null,
  asset_account_id uuid references public.accounts(id) on delete set null,
  purchase_date date not null,
  capitalization_date date not null,
  purchase_cost numeric(14,2) not null,
  salvage_value numeric(14,2) not null default 0,
  useful_life_years integer not null default 5,
  depreciation_method text not null default 'slm' check (depreciation_method in ('slm', 'wdv')),
  accumulated_depreciation numeric(14,2) not null default 0,
  status text not null default 'active' check (status in ('active', 'disposed')),
  disposal_date date,
  disposal_amount numeric(14,2),
  created_at timestamptz not null default now(),
  unique (business_id, asset_code)
);

create table if not exists public.recurring_journals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  title text not null,
  voucher_type text not null default 'journal',
  frequency text not null check (frequency in ('monthly', 'quarterly', 'yearly')),
  next_run_date date not null,
  narration text,
  template_lines jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Enable RLS on all accounting tables
alter table public.accounts enable row level security;
alter table public.accounting_periods enable row level security;
alter table public.cost_centres enable row level security;
alter table public.budgets enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.bank_statement_lines enable row level security;
alter table public.fixed_assets enable row level security;
alter table public.recurring_journals enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'accounts', 'accounting_periods', 'cost_centres', 'budgets',
    'journal_entries', 'journal_lines', 'bank_accounts',
    'bank_statement_lines', 'fixed_assets', 'recurring_journals'
  ]
  loop
    execute format('drop policy if exists "members view %1$s" on public.%1$s', tbl);
    execute format('create policy "members view %1$s" on public.%1$s for select to authenticated using (is_business_member(business_id))', tbl);

    execute format('drop policy if exists "members insert %1$s" on public.%1$s', tbl);
    execute format('create policy "members insert %1$s" on public.%1$s for insert to authenticated with check (is_business_member(business_id))', tbl);

    execute format('drop policy if exists "members update %1$s" on public.%1$s', tbl);
    execute format('create policy "members update %1$s" on public.%1$s for update to authenticated using (is_business_member(business_id)) with check (is_business_member(business_id))', tbl);

    execute format('drop policy if exists "owners delete %1$s" on public.%1$s', tbl);
    execute format('create policy "owners delete %1$s" on public.%1$s for delete to authenticated using (is_business_owner(business_id))', tbl);
  end loop;
end $$;
