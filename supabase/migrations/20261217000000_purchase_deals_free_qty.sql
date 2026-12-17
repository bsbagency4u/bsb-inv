-- MARG-style purchase deals / free quantity on purchase invoice items.
-- Billed `quantity` drives GST & supplier payable; `free_quantity` / `free_base_quantity`
-- adds bonus stock IN at zero billing cost and lowers the effective batch landing rate.

alter table public.purchase_invoice_items
  add column if not exists free_quantity numeric(14,4) not null default 0,
  add column if not exists free_base_quantity numeric(14,4) not null default 0,
  add column if not exists deal_label text;

comment on column public.purchase_invoice_items.free_quantity is
  'Bonus/free quantity in the entered purchase unit (e.g. 2 in a 10+2 deal).';
comment on column public.purchase_invoice_items.free_base_quantity is
  'Bonus/free quantity converted into base stock units.';
comment on column public.purchase_invoice_items.deal_label is
  'Optional scheme/deal ratio label such as 10+2 or 20+3.';
