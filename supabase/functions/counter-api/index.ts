// API for the Windows counter app. Authenticated by the shop's counter key (only its hash is stored).
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
const UUID = /^[0-9a-f-]{36}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let b: Record<string, unknown> = {}
  try { b = await req.json() } catch { return json({ error: 'bad request' }, 400) }
  const key = typeof b.key === 'string' ? b.key : ''
  if (!/^qpk_[0-9a-f]{64}$/.test(key)) return json({ error: 'invalid key' }, 401)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))
  const { data: row } = await db.from('counter_keys').select('shop_id').eq('key_hash', '\\x' + hash).maybeSingle()
  if (!row) return json({ error: 'invalid key' }, 401)
  const { data: shop } = await db.from('shops').select('id, shop_unique_id, shop_name').eq('id', row.shop_id).maybeSingle()
  if (!shop) return json({ error: 'invalid key' }, 401)

  const action = String(b.action ?? '')
  if (action === 'list') {
    await db.from('shops').update({ last_active_at: new Date().toISOString() }).eq('id', shop.id)
    const { data } = await db.from('print_jobs')
      .select('id, customer_name, token_no, pages, copies, is_color, payment_status, created_at')
      .eq('shop_unique_id', shop.shop_unique_id).eq('status', 'pending')
      .in('payment_status', ['paid', 'counter']).order('created_at').limit(25)
    return json({ shop: shop.shop_name, jobs: data ?? [] })
  }

  const jobId = String(b.job_id ?? '')
  if (!UUID.test(jobId)) return json({ error: 'bad job id' }, 400)
  const { data: job } = await db.from('print_jobs').select('id, file_url, status')
    .eq('id', jobId).eq('shop_unique_id', shop.shop_unique_id).maybeSingle()
  if (!job) return json({ error: 'not found' }, 404)

  if (action === 'file') {
    if (job.status !== 'pending') return json({ error: 'job is not pending' }, 409)
    const m = String(job.file_url).match(/\/temp_docs\/([^?]+)/)
    if (!m) return json({ error: 'no file' }, 404)
    const { data, error } = await db.storage.from('temp_docs').createSignedUrl(decodeURIComponent(m[1]), 120)
    if (error || !data) return json({ error: 'file unavailable' }, 404)
    return json({ url: data.signedUrl })
  }
  if (action === 'done' || action === 'reject') {
    await db.from('print_jobs').update({ status: action === 'done' ? 'printed' : 'rejected' })
      .eq('id', job.id).eq('status', 'pending')
    return json({ ok: true })
  }
  return json({ error: 'unknown action' }, 400)
})
