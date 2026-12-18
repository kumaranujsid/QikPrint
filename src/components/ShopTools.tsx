import { useCallback, useEffect, useState } from 'react'
import { supabase, ShopRecord } from '../supabaseClient'

type Service = { id: string; name: string; price: number; active: boolean }
const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white text-slate-900'
const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '')

/** Price rules, extra services, and opening hours / pause for one shop. */
export default function ShopTools({ shop }: { shop: ShopRecord }) {
  const [legal, setLegal] = useState(String(shop.legal_extra ?? 0))
  const [minOrder, setMinOrder] = useState(String(shop.min_order ?? 0))
  const [bulkMin, setBulkMin] = useState(shop.bulk_min_sheets ? String(shop.bulk_min_sheets) : '')
  const [bulkPct, setBulkPct] = useState(String(shop.bulk_percent ?? 0))
  const [paused, setPaused] = useState(!!shop.is_paused)
  const [away, setAway] = useState(shop.away_message ?? '')
  const [opens, setOpens] = useState(hhmm(shop.opens_at))
  const [closes, setCloses] = useState(hhmm(shop.closes_at))
  const [services, setServices] = useState<Service[]>([])
  const [newName, setNewName] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const loadServices = useCallback(async () => {
    const { data } = await supabase.from('shop_services').select('id, name, price, active').eq('shop_id', shop.id as string).order('created_at')
    setServices((data as Service[]) ?? [])
  }, [shop.id])
  useEffect(() => { loadServices() }, [loadServices])

  async function save() {
    setMsg(null)
    const n = (v: string) => Number(v || 0)
    if (n(legal) < 0 || n(legal) > 1000 || n(minOrder) < 0 || n(minOrder) > 10000) return setMsg({ ok: false, text: 'Check the amounts: they must be 0 or more.' })
    if (n(bulkPct) < 0 || n(bulkPct) > 90) return setMsg({ ok: false, text: 'Bulk discount can be 0 to 90 percent.' })
    if (bulkPct && n(bulkPct) > 0 && !(n(bulkMin) >= 2)) return setMsg({ ok: false, text: 'Enter the number of sheets where the discount starts (2 or more).' })
    if ((opens && !closes) || (!opens && closes)) return setMsg({ ok: false, text: 'Set both opening and closing time, or leave both empty.' })
    setBusy(true)
    const { error } = await supabase.from('shops').update({
      legal_extra: n(legal), min_order: n(minOrder),
      bulk_min_sheets: n(bulkPct) > 0 && n(bulkMin) >= 2 ? Math.floor(n(bulkMin)) : null, bulk_percent: n(bulkPct),
      is_paused: paused, away_message: away.trim() || null,
      opens_at: opens || null, closes_at: closes || null,
    }).eq('id', shop.id as string)
    setBusy(false)
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Saved. Customers see this right away.' })
  }

  async function addService() {
    const price = Number(newPrice)
    if (!newName.trim() || !(price >= 0 && price <= 10000)) return setMsg({ ok: false, text: 'Enter a service name and a price.' })
    const { error } = await supabase.from('shop_services').insert([{ shop_id: shop.id, name: newName.trim(), price }])
    if (error) return setMsg({ ok: false, text: error.message })
    setNewName(''); setNewPrice(''); setMsg(null); loadServices()
  }
  const toggleService = async (s: Service) => { await supabase.from('shop_services').update({ active: !s.active }).eq('id', s.id); loadServices() }
  const removeService = async (s: Service) => { if (window.confirm(`Remove "${s.name}"?`)) { await supabase.from('shop_services').delete().eq('id', s.id); loadServices() } }

  return (
    <div className="space-y-4 text-sm">
      <section className="space-y-2 rounded-lg border border-slate-300 p-3">
        <div className="font-semibold">Open / closed</div>
        <label className="flex items-center justify-between gap-3">
          <span>Pause orders now<span className="block text-xs text-slate-500">Customers can't send files while paused.</span></span>
          <input type="checkbox" role="switch" className="h-5 w-5 accent-indigo-600" checked={paused} onChange={e => setPaused(e.target.checked)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>Opens<input type="time" className={input} value={opens} onChange={e => setOpens(e.target.value)} /></label>
          <label>Closes<input type="time" className={input} value={closes} onChange={e => setCloses(e.target.value)} /></label>
        </div>
        <p className="text-xs text-slate-500">Hours use Indian time. Leave empty to accept orders whenever your counter is online.</p>
        <label className="block">Message when closed (optional)
          <input className={input} maxLength={160} value={away} onChange={e => setAway(e.target.value)} placeholder="Back in 10 minutes" /></label>
      </section>

      <section className="space-y-2 rounded-lg border border-slate-300 p-3">
        <div className="font-semibold">Price rules</div>
        <div className="grid grid-cols-2 gap-3">
          <label>Legal paper extra (₹ per sheet)<input type="number" min="0" step="0.5" className={input} value={legal} onChange={e => setLegal(e.target.value)} /></label>
          <label>Minimum order (₹)<input type="number" min="0" step="0.5" className={input} value={minOrder} onChange={e => setMinOrder(e.target.value)} /></label>
          <label>Bulk discount from (sheets)<input type="number" min="2" className={input} value={bulkMin} onChange={e => setBulkMin(e.target.value)} placeholder="e.g. 50" /></label>
          <label>Bulk discount (%)<input type="number" min="0" max="90" className={input} value={bulkPct} onChange={e => setBulkPct(e.target.value)} /></label>
        </div>
        <p className="text-xs text-slate-500">Sheets count copies too: 30 sheets × 2 copies = 60. The discount applies to printing, not to services.</p>
      </section>

      {msg && <p role="alert" className={msg.ok ? 'text-green-600' : 'text-red-600'}>{msg.text}</p>}
      <button disabled={busy} onClick={save} className="rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save open/closed and price rules'}</button>

      <section className="space-y-2 rounded-lg border border-slate-300 p-3">
        <div className="font-semibold">Extra services (added to the bill)</div>
        {services.length === 0 && <p className="text-xs text-slate-500">None yet. Examples: Lamination ₹15, Spiral binding ₹30.</p>}
        {services.map(s => (
          <div key={s.id} className="flex items-center justify-between gap-2">
            <span className={s.active ? '' : 'text-slate-400 line-through'}>{s.name} · ₹{Number(s.price).toFixed(2)}</span>
            <span className="flex gap-2">
              <button className="text-xs underline" onClick={() => toggleService(s)}>{s.active ? 'Turn off' : 'Turn on'}</button>
              <button className="text-xs text-red-600 underline" onClick={() => removeService(s)}>Remove</button>
            </span>
          </div>
        ))}
        <div className="flex gap-2">
          <input className={input} placeholder="Service name" maxLength={40} value={newName} onChange={e => setNewName(e.target.value)} />
          <input className={input + ' !w-24'} type="number" min="0" placeholder="₹" value={newPrice} onChange={e => setNewPrice(e.target.value)} />
          <button className="rounded-lg border border-slate-400 px-3 text-xs" onClick={addService}>Add</button>
        </div>
      </section>
    </div>
  )
}
