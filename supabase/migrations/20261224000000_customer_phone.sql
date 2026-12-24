-- Optional customer WhatsApp number (digits only, 10-13) for "order ready" click-to-chat.
alter table public.print_jobs
  add column if not exists customer_phone text
  check (customer_phone is null or customer_phone ~ '^[0-9]{10,13}$');
