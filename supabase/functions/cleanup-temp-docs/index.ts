// Deletes customer files older than 24 hours and expires the jobs that pointed to them.
// Called once an hour by pg_cron (see supabase/cleanup-schedule.sql). Calling it early is harmless:
// it only ever touches files and jobs that are already more than 24 hours old.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: expired, error } = await db.rpc('expired_temp_docs', { p_hours: 24 })
  if (error) return new Response(error.message, { status: 500 })

  const names: string[] = (expired ?? []).map((r: { name: string }) => r.name)
  let removed = 0
  for (let i = 0; i < names.length; i += 100) {
    const batch = names.slice(i, i + 100)
    const { error: rmErr } = await db.storage.from('temp_docs').remove(batch)
    if (rmErr) return new Response(rmErr.message, { status: 500 })
    removed += batch.length
  }
  const { data: jobs } = await db.rpc('expire_old_jobs', { p_hours: 24 })
  return Response.json({ filesRemoved: removed, jobsExpired: jobs ?? 0 })
})
