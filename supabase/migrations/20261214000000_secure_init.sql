-- NearbyPrint: full schema with row level security.
-- Customers (anon) can upload a file and queue a job, but cannot list or read either.

-- Tables ---------------------------------------------------------------------
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  shop_unique_id text not null unique check (shop_unique_id ~ '^[a-z0-9_]{1,60}$'),
  shop_name text not null,
  owner_name text,
  email text,
  device_id text,
  last_active_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  shop_unique_id text not null references public.shops(shop_unique_id) on update cascade on delete cascade,
  customer_name text not null check (char_length(customer_name) <= 300),
  file_url text not null,
  status text not null default 'pending' check (status in ('pending','processing','printed','rejected')),
  client_session_id text,
  created_at timestamptz not null default now()
);
create index print_jobs_shop_status_idx on public.print_jobs (shop_unique_id, status);

create table public.supporters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  shop_or_city text,
  created_at timestamptz not null default now()
);

-- Super admins. Add yourself from the SQL editor; no API role can touch this table.
create table public.app_admins (email text primary key check (email = lower(email)));

-- Helper functions -----------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins
                 where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create function public.shop_exists(p_shop_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where shop_unique_id = p_shop_id);
$$;

create function public.owns_shop(p_shop_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops
                 where shop_unique_id = p_shop_id and user_id = auth.uid());
$$;

-- What a customer may learn about one shop (no listing, no email or ids).
create function public.get_public_shop(p_shop_id text)
returns table (shop_unique_id text, shop_name text, owner_name text, last_active_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.shop_unique_id, s.shop_name, s.owner_name, s.last_active_at
  from public.shops s where s.shop_unique_id = p_shop_id;
$$;

create function public.pending_job_count(p_shop_id text, p_session_id text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.print_jobs
  where shop_unique_id = p_shop_id and client_session_id = p_session_id and status = 'pending';
$$;

revoke execute on function public.is_admin(), public.shop_exists(text), public.owns_shop(text),
  public.get_public_shop(text), public.pending_job_count(text, text) from public, anon, authenticated;
grant execute on function public.shop_exists(text), public.get_public_shop(text),
  public.pending_job_count(text, text) to anon, authenticated;
grant execute on function public.is_admin(), public.owns_shop(text) to authenticated;

-- Table privileges -----------------------------------------------------------
revoke all on public.shops, public.print_jobs, public.supporters, public.app_admins from anon, authenticated;
grant insert on public.print_jobs to anon;
grant select on public.supporters to anon;
grant select, insert, update, delete on public.shops, public.print_jobs to authenticated;
grant select, insert, delete on public.supporters to authenticated;

-- Row level security ---------------------------------------------------------
alter table public.shops enable row level security;
alter table public.print_jobs enable row level security;
alter table public.supporters enable row level security;
alter table public.app_admins enable row level security;

create policy "owner reads shop" on public.shops for select to authenticated using (user_id = auth.uid());
create policy "owner creates shop" on public.shops for insert to authenticated with check (user_id = auth.uid());
create policy "owner updates shop" on public.shops for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admin manages shops" on public.shops for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "anyone queues a job" on public.print_jobs for insert to anon, authenticated
  with check (
    status = 'pending'
    and public.shop_exists(shop_unique_id)
    and strpos(file_url, '/temp_docs/' || shop_unique_id || '/') > 0
  );
create policy "owner reads jobs" on public.print_jobs for select to authenticated
  using (public.owns_shop(shop_unique_id));
create policy "owner updates jobs" on public.print_jobs for update to authenticated
  using (public.owns_shop(shop_unique_id)) with check (public.owns_shop(shop_unique_id));
create policy "admin manages jobs" on public.print_jobs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "anyone reads supporters" on public.supporters for select using (true);
create policy "admin adds supporters" on public.supporters for insert to authenticated with check (public.is_admin());
create policy "admin removes supporters" on public.supporters for delete to authenticated using (public.is_admin());

-- Live job queue in the shop app (still filtered by the policies above)
alter publication supabase_realtime add table public.print_jobs;

-- Private file storage: <shop_unique_id>/<file> ------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('temp_docs', 'temp_docs', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy "customer uploads into a real shop folder" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'temp_docs' and public.shop_exists((storage.foldername(name))[1]));
create policy "owner reads shop files" on storage.objects for select to authenticated
  using (bucket_id = 'temp_docs' and public.owns_shop((storage.foldername(name))[1]));
create policy "owner deletes shop files" on storage.objects for delete to authenticated
  using (bucket_id = 'temp_docs' and public.owns_shop((storage.foldername(name))[1]));
