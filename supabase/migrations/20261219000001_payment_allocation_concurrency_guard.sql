-- Database-level concurrency guard on payment_allocations:
-- Locks the target sales_invoice or purchase_invoice row (FOR UPDATE) and rejects
-- any allocation that would cause total active allocations to exceed invoice total.

create or replace function public.enforce_payment_allocation_limit()
returns trigger
language plpgsql
as $$
declare
  v_invoice_total numeric(14,2);
  v_allocated numeric(14,2);
  v_payment_status text;
begin
  select status into v_payment_status from public.payments where id = new.payment_id;
  if v_payment_status = 'cancelled' then
    return new;
  end if;

  if new.sales_invoice_id is not null then
    select total into v_invoice_total
      from public.sales_invoices
     where id = new.sales_invoice_id
       for update;

    select coalesce(sum(pa.amount), 0) into v_allocated
      from public.payment_allocations pa
      join public.payments p on p.id = pa.payment_id
     where pa.sales_invoice_id = new.sales_invoice_id
       and p.status <> 'cancelled'
       and pa.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_allocated + new.amount > coalesce(v_invoice_total, 0) + 0.01 then
      raise exception 'Concurrent over-allocation blocked on sales invoice % (allocated=%, new=%, total=%)',
        new.sales_invoice_id, v_allocated, new.amount, v_invoice_total;
    end if;
  elsif new.purchase_invoice_id is not null then
    select total into v_invoice_total
      from public.purchase_invoices
     where id = new.purchase_invoice_id
       for update;

    select coalesce(sum(pa.amount), 0) into v_allocated
      from public.payment_allocations pa
      join public.payments p on p.id = pa.payment_id
     where pa.purchase_invoice_id = new.purchase_invoice_id
       and p.status <> 'cancelled'
       and pa.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_allocated + new.amount > coalesce(v_invoice_total, 0) + 0.01 then
      raise exception 'Concurrent over-allocation blocked on purchase invoice % (allocated=%, new=%, total=%)',
        new.purchase_invoice_id, v_allocated, new.amount, v_invoice_total;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_payment_allocation_limit on public.payment_allocations;
create trigger trg_enforce_payment_allocation_limit
  before insert or update on public.payment_allocations
  for each row execute function public.enforce_payment_allocation_limit();
