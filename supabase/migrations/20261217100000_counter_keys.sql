-- A "counter key" lets the shop's Windows counter app fetch and print that shop's orders
-- without a Google sign-in. Only a hash is stored; the key is shown once when created.
create table public.counter_keys (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  key_hash bytea not null,
  created_at timestamptz not null default now()
);
alter table public.counter_keys enable row level security;
revoke all on public.counter_keys from anon, authenticated;
grant select on public.counter_keys to service_role;

create function public.create_counter_key() returns text
language plpgsql security definer set search_path = '' as $$
declare k text := 'qpk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.counter_keys (shop_id, key_hash)
  select id, sha256(convert_to(k, 'utf8')) from public.shops where user_id = auth.uid()
  on conflict (shop_id) do update set key_hash = excluded.key_hash, created_at = now();
  if not found then raise exception 'no shop for this account'; end if;
  return k;
end $$;

create function public.has_counter_key() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.counter_keys c join public.shops s on s.id = c.shop_id where s.user_id = auth.uid());
$$;

revoke execute on function public.create_counter_key(), public.has_counter_key() from public, anon, authenticated;
grant execute on function public.create_counter_key(), public.has_counter_key() to authenticated;
