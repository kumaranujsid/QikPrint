-- Shop tools: price rules, extra services, opening hours / pause, suspension, sales report.
-- Prices are always worked out here in the database, never trusted from the browser.

alter table public.shops
  add column bulk_min_sheets int check (bulk_min_sheets is null or bulk_min_sheets between 2 and 10000),
  add column bulk_percent numeric(5,2) not null default 0 check (bulk_percent between 0 and 90),
  add column legal_extra numeric(8,2) not null default 0 check (legal_extra between 0 and 1000),
  add column min_order numeric(8,2) not null default 0 check (min_order between 0 and 10000),
  add column is_paused boolean not null default false,
  add column away_message text check (away_message is null or char_length(away_message) <= 160),
  add column opens_at time,
  add column closes_at time,
  add column suspended boolean not null default false;

-- Only a super admin can suspend or un-suspend a shop.
create function public.shops_guard_suspend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() then new.suspended := false; end if;
  elsif new.suspended is distinct from old.suspended and not public.is_admin() then
    new.suspended := old.suspended;
  end if;
  return new;
end $$;
create trigger shops_guard_suspend before insert or update on public.shops
  for each row execute function public.shops_guard_suspend();

-- Extra items on the bill (lamination, binding, ...) ------------------------------
create table public.shop_services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  price numeric(8,2) not null check (price >= 0 and price <= 10000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index shop_services_shop_idx on public.shop_services (shop_id);
alter table public.shop_services enable row level security;
revoke all on public.shop_services from anon;
grant select, insert, update, delete on public.shop_services to authenticated;
create policy "owner manages services" on public.shop_services for all to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.user_id = auth.uid()))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.user_id = auth.uid()));
create policy "admin manages services" on public.shop_services for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create function public.shop_services_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.shop_services where shop_id = new.shop_id) >= 20 then
    raise exception 'A shop can have at most 20 services';
  end if;
  return new;
end $$;
create trigger shop_services_limit before insert on public.shop_services
  for each row execute function public.shop_services_limit();

create function public.get_shop_services(p_shop_id text)
returns table (id uuid, name text, price numeric)
language sql stable security definer set search_path = '' as $$
  select v.id, v.name, v.price from public.shop_services v join public.shops s on s.id = v.shop_id
  where s.shop_unique_id = p_shop_id and v.active order by v.created_at;
$$;

-- Orders ------------------------------------------------------------------------
alter table public.print_jobs
  add column paper text not null default 'A4' check (paper in ('A4', 'Legal')),
  add column service_ids uuid[] not null default '{}' check (cardinality(service_ids) <= 10),
  add column services_summary text,
  add column discount_amount numeric(10,2) not null default 0;

-- Is the shop taking orders right now? (hours are in Indian time; a window may cross midnight)
create function public.shop_accepting(s public.shops) returns boolean
language sql stable set search_path = '' as $$
  select not s.suspended and not s.is_paused and (
    s.opens_at is null or s.closes_at is null
    or case when s.opens_at <= s.closes_at
            then (now() at time zone 'Asia/Kolkata')::time between s.opens_at and s.closes_at
            else (now() at time zone 'Asia/Kolkata')::time >= s.opens_at
              or (now() at time zone 'Asia/Kolkata')::time <= s.closes_at end);
$$;

create or replace function public.job_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.shops; mode text; per numeric; base numeric; disc numeric := 0; extra numeric := 0; names text;
begin
  select * into s from public.shops where shop_unique_id = new.shop_unique_id;
  if not public.shop_accepting(s) then raise exception 'shop_closed'; end if;
  mode := case when s.payment_mode = 'razorpay'
                    and not exists (select 1 from public.shop_secrets sc
                                    where sc.shop_id = s.id and sc.razorpay_key_secret is not null)
               then 'none' else s.payment_mode end;

  per := (case when new.is_color then s.price_color else s.price_bw end)
         + (case when new.paper = 'Legal' then s.legal_extra else 0 end);
  base := new.pages * new.copies * per;
  if s.bulk_min_sheets is not null and s.bulk_percent > 0 and new.pages * new.copies >= s.bulk_min_sheets then
    disc := round(base * s.bulk_percent / 100, 2);
  end if;
  select coalesce(sum(v.price), 0), string_agg(v.name, ', ' order by v.name)
    into extra, names
    from public.shop_services v
   where v.shop_id = s.id and v.active and v.id = any (new.service_ids);
  -- ids that do not belong to this shop (or are switched off) are simply dropped
  new.service_ids := coalesce((select array_agg(v.id) from public.shop_services v
                               where v.shop_id = s.id and v.active and v.id = any (new.service_ids)), '{}');
  new.services_summary := names;
  new.discount_amount := disc;
  new.total_amount := round(greatest(base - disc + extra, s.min_order), 2);

  new.payment_mode := mode;
  new.payment_status := case when mode in ('upi','razorpay') and new.total_amount > 0 then 'unpaid' else 'counter' end;
  new.payment_ref := null;
  perform pg_advisory_xact_lock(hashtext(new.shop_unique_id));
  new.token_no := coalesce((select max(j.token_no) from public.print_jobs j
                            where j.shop_unique_id = new.shop_unique_id
                              and j.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')), 0) + 1;
  return new;
end $$;

drop function public.get_public_shop(text);
create function public.get_public_shop(p_shop_id text)
returns table (shop_unique_id text, shop_name text, owner_name text, last_active_at timestamptz,
               price_bw numeric, price_color numeric, payment_mode text, upi_id text, razorpay_key_id text,
               legal_extra numeric, bulk_min_sheets int, bulk_percent numeric, min_order numeric,
               accepting boolean, away_message text, opens_at time, closes_at time)
language sql stable security definer set search_path = '' as $$
  select s.shop_unique_id, s.shop_name, s.owner_name, s.last_active_at, s.price_bw, s.price_color,
         case when s.payment_mode = 'razorpay'
                   and not exists (select 1 from public.shop_secrets sc
                                   where sc.shop_id = s.id and sc.razorpay_key_secret is not null)
              then 'none' else s.payment_mode end,
         s.upi_id, s.razorpay_key_id,
         s.legal_extra, s.bulk_min_sheets, s.bulk_percent, s.min_order,
         public.shop_accepting(s), s.away_message, s.opens_at, s.closes_at
  from public.shops s where s.shop_unique_id = p_shop_id;
$$;

-- Sales report for the signed-in owner, per Indian calendar day --------------------
create function public.shop_sales(p_from date, p_to date)
returns table (day date, orders int, printed int, sheets int, online_paid numeric, at_counter numeric, still_owed numeric)
language sql stable security definer set search_path = '' as $$
  select (j.created_at at time zone 'Asia/Kolkata')::date as day,
         count(*)::int,
         count(*) filter (where j.status = 'printed')::int,
         coalesce(sum(j.pages * j.copies) filter (where j.status = 'printed'), 0)::int,
         coalesce(sum(j.total_amount) filter (where j.status = 'printed' and j.payment_status = 'paid'
                                              and j.payment_mode in ('upi','razorpay')), 0),
         coalesce(sum(j.total_amount) filter (where j.status = 'printed' and j.payment_status in ('counter','paid')
                                              and coalesce(j.payment_mode, 'none') = 'none'), 0),
         coalesce(sum(j.total_amount) filter (where j.status = 'printed' and j.payment_status in ('unpaid','claimed')), 0)
  from public.print_jobs j join public.shops s on s.shop_unique_id = j.shop_unique_id
  where s.user_id = auth.uid()
    and (j.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  group by 1 order by 1 desc;
$$;

revoke execute on function public.shop_sales(date, date), public.shop_accepting(public.shops),
  public.shops_guard_suspend(), public.shop_services_limit() from public, anon, authenticated;
grant execute on function public.shop_sales(date, date) to authenticated;
grant execute on function public.get_shop_services(text) to anon, authenticated;
grant execute on function public.get_public_shop(text) to anon, authenticated;
