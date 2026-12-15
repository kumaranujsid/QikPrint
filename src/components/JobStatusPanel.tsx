import { useCallback, useEffect, useState } from 'react'
import { supabase, SUPABASE_URL, SUPABASE_KEY, ShopRecord } from '../supabaseClient'

type Status = {
  status: string; token_no: number | null; payment_status: string | null
  payment_mode: string | null; total_amount: number | null; shop_name: string; ahead: number
}

declare global { interface Window { Razorpay?: any } }

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Razorpay'))
    document.head.appendChild(s)
  })
}

async function callFn(name: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error ?? 'Request failed')
  return data
}

/** Live token / queue position / payment for one submitted order. */
export default function JobStatusPanel({ jobId, shop, customer }: { jobId: string; shop: ShopRecord | null; customer: string }) {
  const [st, setSt] = useState<Status | null>(null)
  const [utr, setUtr] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const refresh = useCallback(async () => {
    const { data } = await supabase.rpc('get_job_status', { p_job_id: jobId }).maybeSingle()
    if (data) setSt(data as Status)
  }, [jobId])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 4000)
    return () => clearInterval(t)
  }, [refresh])

  async function payRazorpay() {
    setErr(''); setBusy(true)
    try {
      const [order] = await Promise.all([callFn('create-razorpay-order', { job_id: jobId }), loadRazorpay()])
      const rz = new window.Razorpay({
        key: order.key_id, order_id: order.order_id, amount: order.amount, currency: order.currency,
        name: shop?.shop_name ?? 'QikPrint', description: `Print order #${st?.token_no ?? ''}`,
        prefill: { name: customer },
        handler: async (r: any) => {
          try {
            await callFn('verify-razorpay-payment', {
              job_id: jobId, razorpay_order_id: r.razorpay_order_id,
              razorpay_payment_id: r.razorpay_payment_id, razorpay_signature: r.razorpay_signature,
            })
            refresh()
          } catch (e: any) { setErr(e.message) }
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      rz.open()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

  async function claimUpi() {
    setErr('')
    const { data, error } = await supabase.rpc('claim_upi_payment', { p_job_id: jobId, p_ref: utr.trim() })
    if (error || !data) return setErr('Enter the 12-digit UPI reference (UTR) from your payment app.')
    refresh()
  }

  if (!st) return null
  const amount = Number(st.total_amount ?? 0)
  const upiId = shop?.upi_id
  const upiLink = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(st.shop_name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Print #' + (st.token_no ?? ''))}`
    : ''

  const label: Record<string, string> = {
    pending: st.ahead > 0 ? `Waiting · ${st.ahead} ahead of you` : 'You are next',
    printed: 'Printed. Please collect at the counter',
    rejected: 'The shop could not print this',
    expired: 'Expired. Please upload again',
  }
  const needsPay = st.status === 'pending' && st.payment_status === 'unpaid'

  return (
    <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3.5 text-left text-xs mb-4 space-y-2">
      <div className="text-center">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">Your token</div>
        <div className="text-4xl font-extrabold text-white">#{st.token_no ?? '–'}</div>
      </div>
      <div className="flex justify-between"><span className="text-slate-400">Status</span>
        <span className="font-semibold text-emerald-400">{label[st.status] ?? st.status}</span></div>
      {amount > 0 && (
        <div className="flex justify-between"><span className="text-slate-400">Amount</span>
          <span className="font-semibold text-white">₹{amount.toFixed(2)}</span></div>
      )}
      <div className="flex justify-between"><span className="text-slate-400">Payment</span>
        <span className="font-semibold text-white">
          {st.payment_status === 'paid' ? '✓ Paid'
            : st.payment_status === 'claimed' ? 'Waiting for shop to confirm'
            : st.payment_status === 'unpaid' ? 'Not paid yet'
            : 'Pay at the counter'}
        </span></div>

      {needsPay && st.payment_mode === 'razorpay' && (
        <button disabled={busy} onClick={payRazorpay}
          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg">
          Pay ₹{amount.toFixed(2)} online
        </button>
      )}
      {needsPay && st.payment_mode === 'upi' && upiLink && (
        <div className="space-y-2 pt-1">
          <a href={upiLink} className="block text-center w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg">
            Pay ₹{amount.toFixed(2)} with UPI app
          </a>
          <div className="text-[11px] text-slate-400">Paying from another phone? Send ₹{amount.toFixed(2)} to <b className="text-white">{upiId}</b>. Then enter the UPI reference (UTR) below.</div>
          <div className="flex gap-2">
            <input value={utr} onChange={e => setUtr(e.target.value)} placeholder="UPI reference / UTR"
              className="flex-1 h-9 px-3 bg-[#131b2e] border border-[#1e293b] rounded-lg text-white outline-none" />
            <button onClick={claimUpi} className="px-3 rounded-lg bg-blue-600 text-white font-semibold">I paid</button>
          </div>
        </div>
      )}
      {err && <div className="text-amber-400">{err}</div>}
    </div>
  )
}
