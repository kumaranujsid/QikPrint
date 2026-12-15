-- Run once in the Supabase SQL editor after deploying the cleanup-temp-docs function.
-- Replace <ANON_KEY> with the project's anon (publishable legacy JWT) key.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'cleanup-temp-docs', '17 * * * *',
  $$ select net.http_post(
       url := 'https://hivwxriflxrfalojqnix.supabase.co/functions/v1/cleanup-temp-docs',
       headers := jsonb_build_object('Authorization', 'Bearer <ANON_KEY>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb) $$);
