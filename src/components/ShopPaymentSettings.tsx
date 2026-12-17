import { useEffect, useState } from 'react'
import { supabase, ShopRecord } from '../supabaseClient'

type Mode = 'none' | 'upi' | 'razorpay'

/** Lets a shop owner set page prices and how customers pay. */
export default function ShopPaymentSettings({ shop }: { shop: ShopRecord }) {
  const [bw, setBw] = useState(String(shop.price_bw ?? 2))
  const [color, setColor] = useState(String(shop.price_color ?? 10))
  const [enabled, setEnabled] = useState((shop.payment_mode ?? 'none') !== 'none')
  const [method, setMethod] = useState<Exclude<Mode, 'none'>>(
    shop.payment_mode === 'razorpay' ? 'razorpay' : 'upi')
  const mode: Mode = enabled ? method : 'none'
  const [upi, setUpi] = useState(shop.upi_id ?? '')
  const [keyId, setKeyId] = useState(shop.razorpay_key_id ?? '')
  const [secret, setSecret] = useState('')
  const [hasSecret, setHasSecret] = useState(false)
  const [busy, setBusy] = useState(false)
  const [hasCounterKey, setHasCounterKey] = useState(false)
  const [newKey, setNewKey] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    supabase.rpc('has_razorpay_secret').then(({ data }) => setHasSecret(data === true))
    supabase.rpc('has_counter_key').then(({ data }) => setHasCounterKey(data === true))
  }, [])

  async function makeCounterKey() {
    if (hasCounterKey && !window.confirm('This replaces your current key. The counter app on your shop PC stops printing until you paste the new key. Continue?')) return
    const { data, error } = await supabase.rpc('create_counter_key')
    if (error || typeof data !== 'string') return setMsg({ ok: false, text: error?.message ?? 'Could not create a key.' })
    setNewKey(data)
    setHasCounterKey(true)
  }

  async function save() {
    setMsg(null)
    const pBw = Number(bw), pColor = Number(color)
    if (!(pBw >= 0 && pBw <= 1000) || !(pColor >= 0 && pColor <= 1000)) {
      return setMsg({ ok: false, text: 'Enter prices between 0 and 1000.' })
    }
    if (keyId.trim() && !/^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(keyId.trim())) {
      return setMsg({ ok: false, text: 'Key ID should look like rzp_test_… or rzp_live_…' })
    }
    if ((mode === 'upi' || upi.trim()) && !/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$/.test(upi.trim())) {
      return setMsg({ ok: false, text: 'Enter a valid UPI ID like name@bank.' })
    }
    if (mode === 'razorpay' && (!keyId.trim() || (!hasSecret && !secret.trim()))) {
      return setMsg({ ok: false, text: 'Razorpay needs a Key ID and a Key Secret.' })
    }
    setBusy(true)
    try {
      if (mode === 'razorpay' && secret.trim()) {
        const { error } = await supabase.rpc('set_razorpay_secret', { p_secret: secret.trim() })
        if (error) throw error
        setSecret('')
        setHasSecret(true)
      }
      const { error } = await supabase.from('shops').update({
        price_bw: pBw,
        price_color: pColor,
        payment_mode: mode,
        // Details are kept while payments are switched off, so turning them on again is one tap
        upi_id: upi.trim() || null,
        razorpay_key_id: keyId.trim() || null,
      }).eq('shop_unique_id', shop.shop_unique_id)
      if (error) throw error
      setMsg({ ok: true, text: 'Saved. Payments are now '+(mode==='none'?'OFF (pay at counter)':'ON')+'. Customers see this right away.' })
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">Black &amp; white (₹ / page)
          <input className={input} type="number" min="0" step="0.5" value={bw} onChange={e => setBw(e.target.value)} />
        </label>
        <label className="block">Colour (₹ / page)
          <input className={input} type="number" min="0" step="0.5" value={color} onChange={e => setColor(e.target.value)} />
        </label>
      </div>

      <label className="flex items-center justify-between rounded-lg border border-slate-300 px-3 py-2.5 cursor-pointer">
        <span>
          <span className="block font-semibold">Accept online payments</span>
          <span className="block text-xs text-slate-500">
            {enabled ? 'On: customers pay from their phone.' : 'Off: customers pay at the counter.'}
          </span>
        </span>
        <input type="checkbox" role="switch" checked={enabled} onChange={e => setEnabled(e.target.checked)}
          className="h-5 w-5 accent-indigo-600" />
      </label>

      {enabled && (
        <label className="block">Payment method
          <select className={input} value={method} onChange={e => setMethod(e.target.value as Exclude<Mode, 'none'>)}>
            <option value="upi">My UPI ID (customer pays, I confirm)</option>
            <option value="razorpay">Razorpay (cards, UPI, netbanking, auto-confirmed)</option>
          </select>
        </label>
      )}

      {mode === 'upi' && (
        <label className="block">Your UPI ID
          <input className={input} value={upi} onChange={e => setUpi(e.target.value)} placeholder="name@bank" />
        </label>
      )}

      {mode === 'razorpay' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Money goes straight to your own Razorpay account. Use test keys (rzp_test_…) first.</p>
          <label className="block">Key ID
            <input className={input} value={keyId} onChange={e => setKeyId(e.target.value)} placeholder="rzp_live_…" />
          </label>
          <label className="block">Key Secret {hasSecret && <span className="text-green-600">(saved, leave empty to keep)</span>}
            <input className={input} type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} />
          </label>
        </div>
      )}

      <div className="rounded-lg border border-slate-300 p-3 space-y-2">
        <div className="font-semibold">Counter app (Windows, QikPrint v2)</div>
        <p className="text-xs text-slate-500">
          The counter app on your shop PC uses this key to print your paid orders. Keep it private.
          {hasCounterKey ? ' A key exists. Create a new one only if you lost it.' : ''}
        </p>
        {newKey && (
          <div className="space-y-1">
            <input readOnly value={newKey} onFocus={e => e.currentTarget.select()} className={input + ' font-mono text-xs'} />
            <p className="text-xs text-amber-600">Copy it now. It is shown only once.</p>
          </div>
        )}
        <button type="button" onClick={makeCounterKey} className="rounded-lg border border-slate-400 px-3 py-1.5 text-xs">
          {hasCounterKey ? 'Create a new key' : 'Create counter key'}
        </button>
      </div>

      {msg && <p className={msg.ok ? 'text-green-600' : 'text-red-600'}>{msg.text}</p>}
      <button disabled={busy} onClick={save} className="rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-50">
        {busy ? 'Saving…' : 'Save prices & payments'}
      </button>
    </div>
  )
}
