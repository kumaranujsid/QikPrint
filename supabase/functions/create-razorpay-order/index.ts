// Creates a Razorpay order for one print job, on the shop's own Razorpay account.
// The amount comes from the job row (set by the database), never from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let jobId = ''
  try { jobId = String((await req.json()).job_id ?? '') } catch { /* handled below */ }
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: 'bad job id' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: job } = await db.from('print_jobs')
    .select('id, shop_unique_id, total_amount, payment_mode, payment_status, status, payment_ref')
    .eq('id', jobId).maybeSingle()
  if (!job || job.payment_mode !== 'razorpay' || job.payment_status !== 'unpaid' || job.status !== 'pending' || !(job.total_amount > 0)) {
    return json({ error: 'this order does not need payment' }, 409)
  }
  const { data: shop } = await db.from('shops').select('id, razorpay_key_id').eq('shop_unique_id', job.shop_unique_id).maybeSingle()
  const { data: secret } = shop
    ? await db.from('shop_secrets').select('razorpay_key_secret').eq('shop_id', shop.id).maybeSingle()
    : { data: null }
  if (!shop?.razorpay_key_id || !secret?.razorpay_key_secret) return json({ error: 'shop payments are not set up' }, 409)

  const amount = Math.round(Number(job.total_amount) * 100)
  // Reuse the order if one was already created for this job
  if (typeof job.payment_ref === 'string' && job.payment_ref.startsWith('order_')) {
    return json({ order_id: job.payment_ref, key_id: shop.razorpay_key_id, amount, currency: 'INR' })
  }

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + btoa(`${shop.razorpay_key_id}:${secret.razorpay_key_secret}`),
    },
    body: JSON.stringify({ amount, currency: 'INR', receipt: job.id.slice(0, 40), notes: { job_id: job.id } }),
  })
  const order = await res.json()
  if (!res.ok || !order.id) {
    console.error('razorpay order failed', res.status, JSON.stringify(order?.error ?? order))
    return json({ error: order?.error?.description ?? 'Razorpay refused the order' }, 502)
  }
  await db.from('print_jobs').update({ payment_ref: order.id }).eq('id', job.id).eq('payment_status', 'unpaid')
  return json({ order_id: order.id, key_id: shop.razorpay_key_id, amount, currency: 'INR' })
})
