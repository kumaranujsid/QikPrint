-- Upload limits and cleanup of abandoned uploads.

-- Jobs can now expire (pending for over a day: the shop never printed or rejected them)
alter table public.print_jobs drop constraint print_jobs_status_check;
alter table public.print_jobs add constraint print_jobs_status_check
  check (status in ('pending','processing','printed','rejected','expired'));

-- Limits that apply to strangers ---------------------------------------------
-- 3 waiting jobs per phone session, 100 per shop.
create function public.can_queue_job(p_shop_id text, p_session_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_session_id is not null
     and char_length(p_session_id) between 1 and 100
     and (select count(*) from public.print_jobs
          where shop_unique_id = p_shop_id and client_session_id = p_session_id and status = 'pending') < 3
     and (select count(*) from public.print_jobs
          where shop_unique_id = p_shop_id and status = 'pending') < 100;
$$;

-- At most 300 files waiting in one shop's folder.
create function public.storage_has_room(p_shop_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects
          where bucket_id = 'temp_docs' and (storage.foldername(name))[1] = p_shop_id) < 300;
$$;

revoke execute on function public.can_queue_job(text, text), public.storage_has_room(text)
  from public, anon, authenticated;
grant execute on function public.can_queue_job(text, text), public.storage_has_room(text)
  to anon, authenticated;

drop policy "anyone queues a job" on public.print_jobs;
create policy "anyone queues a job" on public.print_jobs for insert to anon, authenticated
  with check (
    status = 'pending'
    and public.shop_exists(shop_unique_id)
    and strpos(file_url, '/temp_docs/' || shop_unique_id || '/') > 0
    and char_length(file_url) <= 500
    and public.can_queue_job(shop_unique_id, client_session_id)
  );

drop policy "customer uploads into a real shop folder" on storage.objects;
create policy "customer uploads into a real shop folder" on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'temp_docs'
    and char_length(name) <= 200
    and public.shop_exists((storage.foldername(name))[1])
    and public.storage_has_room((storage.foldername(name))[1])
  );

-- Only PDFs and images, at most 10 MB each (the app itself asks for under 5 MB)
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp']
where id = 'temp_docs';

-- Cleanup ---------------------------------------------------------------------
-- Run by the cleanup-temp-docs Edge Function, which uses the service role.
create function public.expired_temp_docs(p_hours int default 24) returns table (name text)
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'temp_docs' and o.created_at < now() - make_interval(hours => p_hours);
$$;

create function public.expire_old_jobs(p_hours int default 24) returns integer
language sql security definer set search_path = '' as $$
  with e as (
    update public.print_jobs set status = 'expired'
    where status = 'pending' and created_at < now() - make_interval(hours => p_hours)
    returning 1)
  select count(*)::int from e;
$$;

revoke execute on function public.expired_temp_docs(int), public.expire_old_jobs(int)
  from public, anon, authenticated;
grant execute on function public.expired_temp_docs(int), public.expire_old_jobs(int) to service_role;
