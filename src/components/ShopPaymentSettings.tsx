import { useEffect, useState } from 'react'
import { supabase, ShopRecord } from '../supabaseClient'

type Mode = 'none' | 'upi' | 'razorpay'

/** Lets a shop owner set page prices and how customers pay. */
export default function ShopPaymentSettings({ shop }: { shop: ShopRecord }) {
  const [bw, setBw] = useState(String(shop.price_bw ?? 2))
  const [color, setColor] = useState(String(shop.price_color ?? 10))
  const [mode, setMode] = useState<Mode>(shop.payment_mode ?? 'none')
  const [upi, setUpi] = useState(shop.upi_id ?? '')
  const [keyId, setKeyId] = useState(shop.razorpay_key_id ?? '')
  const [secret, setSecret] = useState('')
  const [hasSecret, setHasSecret] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    supabase.rpc('has_razorpay_secret').then(({ data }) => setHasSecret(data === true))
  }, [])

  async function save() {
    setMsg(null)
    const pBw = Number(bw), pColor = Number(color)
    if (!(pBw >= 0 && pBw <= 1000) || !(pColor >= 0 && pColor <= 1000)) {
      return setMsg({ ok: false, text: 'Enter prices between 0 and 1000.' })
    }
    if (mode === 'upi' && !/^[\w.\-]{2,}@[\w]{2,}$/.test(upi.trim())) {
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
        upi_id: mode === 'upi' ? upi.trim() : null,
        razorpay_key_id: mode === 'razorpay' ? keyId.trim() : null,
      }).eq('shop_unique_id', shop.shop_unique_id)
      if (error) throw error
      setMsg({ ok: true, text: 'Saved. Customers see the new prices right away.' })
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

      <label className="block">How do customers pay?
        <select className={input} value={mode} onChange={e => setMode(e.target.value as Mode)}>
          <option value="none">Pay at the counter</option>
          <option value="upi">My UPI ID (customer pays, I confirm)</option>
          <option value="razorpay">Razorpay (cards, UPI, netbanking, auto-confirmed)</option>
        </select>
      </label>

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

      {msg && <p className={msg.ok ? 'text-green-600' : 'text-red-600'}>{msg.text}</p>}
      <button disabled={busy} onClick={save} className="rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-50">
        {busy ? 'Saving…' : 'Save prices & payments'}
      </button>
    </div>
  )
}
