import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, ShopRecord } from '../supabaseClient'

type Entry = { id: string; customer_name: string; customer_phone: string | null; kind: 'credit' | 'payment'; amount: number; note: string | null; created_at: string }
const inr = (n: number) => `₹${Number(n).toFixed(2)}`

/** Customers who take print-outs on credit: add a credit or a payment, see who owes what, send a WhatsApp reminder. */
export default function CustomerDues({ shop }: { shop: ShopRecord }) {
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('customer_dues').select('*').eq('shop_id', shop.shop_unique_id).order('created_at', { ascending: false }).limit(1000)
    if (error) { setMsg(error.message); setRows([]) } else setRows((data as Entry[]) ?? [])
  }, [shop.shop_unique_id])
  useEffect(() => { load() }, [load])

  const people = useMemo(() => {
    const map = new Map<string, { name: string; phone: string | null; balance: number }>()
    for (const r of rows ?? []) {
      const key = (r.customer_phone || r.customer_name).toLowerCase()
      const cur = map.get(key) ?? { name: r.customer_name, phone: r.customer_phone, balance: 0 }
      cur.balance += r.kind === 'credit' ? Number(r.amount) : -Number(r.amount)
      if (!cur.phone && r.customer_phone) cur.phone = r.customer_phone
      map.set(key, cur)
    }
    return [...map.values()].sort((a, b) => b.balance - a.balance)
  }, [rows])
  const totalOwed = people.reduce((t, p) => t + Math.max(0, p.balance), 0)

  async function add(kind: 'credit' | 'payment') {
    setMsg('')
    const amt = Number(amount)
    let ph = phone.replace(/\D/g, '')
    if (ph.length === 12 && ph.startsWith('91')) ph = ph.slice(2)
    if (!name.trim()) return setMsg('Enter the customer name.')
    if (!(amt > 0 && amt <= 100000)) return setMsg('Enter an amount between 1 and 100000.')
    if (ph && ph.length !== 10) return setMsg('Phone must be 10 digits (or leave empty).')
    setBusy(true)
    const { error } = await supabase.from('customer_dues').insert([{ shop_id: shop.shop_unique_id, customer_name: name.trim(), customer_phone: ph || null, kind, amount: amt, note: note.trim() || null }])
    setBusy(false)
    if (error) return setMsg(error.message)
    setAmount(''); setNote(''); setMsg(kind === 'credit' ? 'Credit added.' : 'Payment recorded.')
    load()
  }

  const remind = (p: { name: string; phone: string | null; balance: number }) =>
    `https://wa.me/91${p.phone}?text=${encodeURIComponent(`Hello ${p.name}, a small reminder: ${inr(p.balance)} is pending at ${shop.shop_name || 'our print shop'}. Thank you!`)}`

  return (
    <div className="flex flex-col gap-4">
      <div className="p-3.5 rounded-xl border border-border bg-card/50">
        <div className="text-[11px] text-muted-foreground">Total pending from customers</div>
        <div className="text-2xl font-bold">{inr(totalOwed)}</div>
      </div>

      <div className="p-3.5 rounded-xl border border-border bg-card/50 flex flex-col gap-2">
        <div className="font-semibold text-sm">Add credit or payment</div>
        <div className="grid grid-cols-2 gap-2">
          <input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="Customer name" className="px-3 py-2 rounded-lg border border-border bg-background" />
          <input value={phone} onChange={e => setPhone(e.target.value)} inputMode="numeric" maxLength={14} placeholder="Mobile (optional)" className="px-3 py-2 rounded-lg border border-border bg-background" />
          <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="Amount ₹" className="px-3 py-2 rounded-lg border border-border bg-background" />
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={100} placeholder="Note (optional)" className="px-3 py-2 rounded-lg border border-border bg-background" />
        </div>
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => add('credit')} className="px-3 py-2 rounded-lg bg-red-500/15 text-red-600 font-semibold disabled:opacity-50">Gave on credit</button>
          <button disabled={busy} onClick={() => add('payment')} className="px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-600 font-semibold disabled:opacity-50">Received payment</button>
        </div>
        {!!msg && <div className="text-[11px] text-muted-foreground">{msg}</div>}
      </div>

      <div className="rounded-xl border border-border overflow-hidden">
        <div className="px-3.5 py-2 text-[11px] font-semibold bg-card/60">Balances</div>
        {rows === null && <div className="p-3.5 text-muted-foreground">Loading…</div>}
        {rows !== null && people.length === 0 && <div className="p-3.5 text-muted-foreground">No credit entries yet.</div>}
        {people.map(p => (
          <div key={(p.phone || p.name) + p.name} className="flex items-center justify-between px-3.5 py-2 border-t border-border">
            <div>
              <div className="font-semibold">{p.name}</div>
              <div className="text-[11px] text-muted-foreground">{p.phone || 'no phone'}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className={p.balance > 0 ? 'font-bold text-red-600' : 'font-bold text-emerald-600'}>
                {p.balance > 0 ? `Owes ${inr(p.balance)}` : p.balance < 0 ? `Advance ${inr(-p.balance)}` : 'Settled'}
              </span>
              {p.balance > 0 && !!p.phone && (
                <a href={remind(p)} target="_blank" rel="noopener noreferrer" className="text-[11px] font-semibold px-2 py-0.5 rounded-full border text-green-600 bg-green-500/10 border-green-500/30">Remind</a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
