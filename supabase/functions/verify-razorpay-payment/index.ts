// Marks a job paid only if Razorpay's signature over (order_id|payment_id) checks out
// with the shop's secret, and the order is the one created for this job.
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let b: Record<string, string> = {}
  try { b = await req.json() } catch { return json({ error: 'bad request' }, 400) }
  const { job_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = b
  if (![job_id, razorpay_order_id, razorpay_payment_id, razorpay_signature].every(v => typeof v === 'string' && v.length > 5 && v.length < 200)) {
    return json({ error: 'bad request' }, 400)
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: job } = await db.from('print_jobs')
    .select('id, shop_unique_id, payment_status, payment_ref').eq('id', job_id).maybeSingle()
  if (!job || job.payment_ref !== razorpay_order_id) return json({ error: 'order mismatch' }, 409)
  if (job.payment_status === 'paid') return json({ paid: true })
  if (job.payment_status !== 'unpaid') return json({ error: 'order not awaiting payment' }, 409)

  const { data: shop } = await db.from('shops').select('id').eq('shop_unique_id', job.shop_unique_id).maybeSingle()
  const { data: secret } = shop
    ? await db.from('shop_secrets').select('razorpay_key_secret').eq('shop_id', shop.id).maybeSingle()
    : { data: null }
  if (!secret?.razorpay_key_secret) return json({ error: 'shop payments are not set up' }, 409)

  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret.razorpay_key_secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${razorpay_order_id}|${razorpay_payment_id}`)))
  const given = razorpay_signature.toLowerCase()
  let diff = expected.length ^ given.length
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (given.charCodeAt(i) || 0)
  if (diff !== 0) return json({ error: 'signature check failed' }, 400)

  await db.from('print_jobs').update({ payment_status: 'paid', payment_ref: razorpay_payment_id })
    .eq('id', job.id).eq('payment_status', 'unpaid')
  return json({ paid: true })
})
