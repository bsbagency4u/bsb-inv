-- Purchase scheme mode (normal / deal / free_qty), total received, effective landing rate,
-- and batch + separate free quantity tracking on purchase returns.

alter table public.purchase_invoice_items
  add column if not exists purchase_scheme text not null default 'normal',
  add column if not exists total_received_quantity numeric(14,4),
  add column if not exists effective_landing_rate numeric(14,4);

alter table public.purchase_return_items
  add column if not exists batch_id uuid references public.product_batches(id) on delete set null,
  add column if not exists free_quantity numeric(14,4) not null default 0;
