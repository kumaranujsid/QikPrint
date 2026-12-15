-- Per-shop prices, payment settings, and order tracking.

-- Shop settings -------------------------------------------------------------
alter table public.shops
  add column price_bw numeric(8,2) not null default 2 check (price_bw between 0 and 1000),
  add column price_color numeric(8,2) not null default 10 check (price_color between 0 and 1000),
  add column payment_mode text not null default 'none' check (payment_mode in ('none','upi','razorpay')),
  add column upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$'),
  add column razorpay_key_id text check (razorpay_key_id is null or razorpay_key_id ~ '^rzp_(test|live)_[A-Za-z0-9]{6,40}$'),
  add constraint shops_upi_needs_id check (payment_mode <> 'upi' or upi_id is not null),
  add constraint shops_razorpay_needs_key check (payment_mode <> 'razorpay' or razorpay_key_id is not null);

-- Razorpay secrets: no API role can read this table. Only the edge functions (service role) do.
create table public.shop_secrets (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  razorpay_key_secret text
);
alter table public.shop_secrets enable row level security;
revoke all on public.shop_secrets from anon, authenticated;
grant select on public.shop_secrets to service_role;

create function public.set_razorpay_secret(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or char_length(p_secret) not between 10 and 100 then
    raise exception 'invalid secret';
  end if;
  insert into public.shop_secrets (shop_id, razorpay_key_secret)
  select id, p_secret from public.shops where user_id = auth.uid()
  on conflict (shop_id) do update set razorpay_key_secret = excluded.razorpay_key_secret;
  if not found then raise exception 'no shop for this account'; end if;
end $$;

create function public.has_razorpay_secret() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shop_secrets sc join public.shops s on s.id = sc.shop_id
                 where s.user_id = auth.uid() and sc.razorpay_key_secret is not null);
$$;

-- What a customer sees about a shop. Razorpay only counts as on once its secret is saved.
drop function public.get_public_shop(text);
create function public.get_public_shop(p_shop_id text)
returns table (shop_unique_id text, shop_name text, owner_name text, last_active_at timestamptz,
               price_bw numeric, price_color numeric, payment_mode text, upi_id text, razorpay_key_id text)
language sql stable security definer set search_path = '' as $$
  select s.shop_unique_id, s.shop_name, s.owner_name, s.last_active_at, s.price_bw, s.price_color,
         case when s.payment_mode = 'razorpay'
                   and not exists (select 1 from public.shop_secrets sc
                                   where sc.shop_id = s.id and sc.razorpay_key_secret is not null)
              then 'none' else s.payment_mode end,
         s.upi_id, s.razorpay_key_id
  from public.shops s where s.shop_unique_id = p_shop_id;
$$;

-- Jobs ------------------------------------------------------------------------
alter table public.print_jobs
  add column pages int not null default 1 check (pages between 1 and 1000),
  add column copies int not null default 1 check (copies between 1 and 99),
  add column is_color boolean not null default false,
  add column total_amount numeric(10,2) not null default 0,
  add column payment_mode text not null default 'none',
  add column payment_status text not null default 'counter'
    check (payment_status in ('counter','unpaid','claimed','paid')),
  add column payment_ref text,
  add column token_no int;

-- The server, not the customer's phone, decides the price, payment state and token number.
create function public.job_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.shops; mode text;
begin
  select * into s from public.shops where shop_unique_id = new.shop_unique_id;
  mode := case when s.payment_mode = 'razorpay'
                    and not exists (select 1 from public.shop_secrets sc
                                    where sc.shop_id = s.id and sc.razorpay_key_secret is not null)
               then 'none' else s.payment_mode end;
  new.total_amount := round(new.pages * new.copies * case when new.is_color then s.price_color else s.price_bw end, 2);
  new.payment_mode := mode;
  new.payment_status := case when mode in ('upi','razorpay') and new.total_amount > 0 then 'unpaid' else 'counter' end;
  new.payment_ref := null;
  perform pg_advisory_xact_lock(hashtext(new.shop_unique_id));
  new.token_no := coalesce((select max(j.token_no) from public.print_jobs j
                            where j.shop_unique_id = new.shop_unique_id
                              and j.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')), 0) + 1;
  return new;
end $$;
create trigger job_before_insert before insert on public.print_jobs
  for each row execute function public.job_before_insert();

-- Customer status page: one order by its unguessable id. Never exposes the file.
create function public.get_job_status(p_job_id uuid)
returns table (status text, token_no int, payment_status text, payment_mode text, total_amount numeric,
               shop_name text, ahead int)
language sql stable security definer set search_path = '' as $$
  select j.status, j.token_no, j.payment_status, j.payment_mode, j.total_amount, s.shop_name,
         case when j.status = 'pending'
              then (select count(*)::int from public.print_jobs o
                    where o.shop_unique_id = j.shop_unique_id and o.status = 'pending' and o.created_at < j.created_at)
              else 0 end
  from public.print_jobs j join public.shops s on s.shop_unique_id = j.shop_unique_id
  where j.id = p_job_id;
$$;

-- "I have paid" for UPI: the shopkeeper still confirms it.
create function public.claim_upi_payment(p_job_id uuid, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_ref is null or p_ref !~ '^[A-Za-z0-9]{6,40}$' then return false; end if;
  update public.print_jobs set payment_status = 'claimed', payment_ref = p_ref
  where id = p_job_id and payment_mode = 'upi' and payment_status = 'unpaid' and status = 'pending';
  get diagnostics n = row_count;
  return n = 1;
end $$;

revoke execute on function public.set_razorpay_secret(text), public.has_razorpay_secret(),
  public.get_public_shop(text), public.get_job_status(uuid), public.claim_upi_payment(uuid, text),
  public.job_before_insert() from public, anon, authenticated;
grant execute on function public.get_public_shop(text), public.get_job_status(uuid),
  public.claim_upi_payment(uuid, text) to anon, authenticated;
grant execute on function public.set_razorpay_secret(text), public.has_razorpay_secret() to authenticated;
