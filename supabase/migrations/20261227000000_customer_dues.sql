-- Customer dues (udhaar) ledger. Only the shop owner (and super admin) can see or change it.
create table if not exists public.customer_dues (
  id uuid primary key default gen_random_uuid(),
  shop_id text not null references public.shops(shop_unique_id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 60),
  customer_phone text check (customer_phone is null or customer_phone ~ '^[0-9]{10}$'),
  kind text not null check (kind in ('credit','payment')),
  amount numeric(10,2) not null check (amount > 0 and amount <= 100000),
  note text check (note is null or char_length(note) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists customer_dues_shop_idx on public.customer_dues (shop_id, created_at desc);
alter table public.customer_dues enable row level security;

drop policy if exists "owner manages dues" on public.customer_dues;
create policy "owner manages dues" on public.customer_dues
  for all to authenticated
  using (public.owns_shop(shop_id) or public.is_admin())
  with check (public.owns_shop(shop_id) or public.is_admin());
revoke all on public.customer_dues from anon;
