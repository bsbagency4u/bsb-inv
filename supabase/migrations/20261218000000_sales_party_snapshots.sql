-- Sales invoice party & GST recipient snapshot fields for accurate B2B/B2C and named walk-in reporting.
ALTER TABLE public.sales_invoices
  ADD COLUMN IF NOT EXISTS party_name_snapshot text,
  ADD COLUMN IF NOT EXISTS party_phone_snapshot text,
  ADD COLUMN IF NOT EXISTS party_address_snapshot text,
  ADD COLUMN IF NOT EXISTS party_gstin_snapshot text,
  ADD COLUMN IF NOT EXISTS party_registration_type_snapshot text,
  ADD COLUMN IF NOT EXISTS party_state_snapshot text,
  ADD COLUMN IF NOT EXISTS place_of_supply_snapshot text,
  ADD COLUMN IF NOT EXISTS recipient_classification_snapshot text;

CREATE INDEX IF NOT EXISTS idx_sales_invoices_business_date_status
  ON public.sales_invoices (business_id, invoice_date, status);

CREATE INDEX IF NOT EXISTS idx_sales_invoices_recipient_class
  ON public.sales_invoices (business_id, recipient_classification_snapshot);

CREATE INDEX IF NOT EXISTS idx_purchase_invoices_business_date_status
  ON public.purchase_invoices (business_id, invoice_date, status);

CREATE INDEX IF NOT EXISTS idx_payments_business_date_direction
  ON public.payments (business_id, payment_date, direction);
