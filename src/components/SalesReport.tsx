import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'

type Row = { day: string; orders: number; printed: number; sheets: number; online_paid: number; at_counter: number; still_owed: number }
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const inr = (n: number) => `₹${Number(n).toFixed(2)}`

/** Daily sales for the owner's shop, with a CSV download for accounts. */
export default function SalesReport() {
  const today = new Date()
  const [from, setFrom] = useState(iso(new Date(today.getTime() - 6 * 86400000)))
  const [to, setTo] = useState(iso(today))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    setErr('')
    const { data, error } = await supabase.rpc('shop_sales', { p_from: from, p_to: to })
    if (error) { setErr(error.message); setRows([]) } else setRows((data as Row[]) ?? [])
  }, [from, to])
  useEffect(() => { load() }, [load])

  const sum = (k: keyof Row) => (rows ?? []).reduce((t, r) => t + Number(r[k]), 0)

  function csv() {
    const head = 'Date,Orders,Printed,Sheets,Paid online,Collected at counter,Still owed'
    const lines = (rows ?? []).map(r => [r.day, r.orders, r.printed, r.sheets, r.online_paid, r.at_counter, r.still_owed].join(','))
    const blob = new Blob([[head, ...lines].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `qikprint-sales-${from}-to-${to}.csv`; a.click()
    URL.revokeObjectURL(a.href)
  }

  const input = 'rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white text-slate-900'
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label>From<input type="date" className={input + ' block'} value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
        <label>To<input type="date" className={input + ' block'} value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
        <button className="rounded-lg border border-slate-400 px-3 py-2 text-xs" disabled={!rows?.length} onClick={csv}>Download CSV</button>
      </div>
      {err && <p role="alert" className="text-red-600">{err}</p>}
      {rows && rows.length === 0 && !err && <p className="text-slate-500">No orders in this period.</p>}
      {!!rows?.length && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-slate-300 p-2"><div className="text-xs text-slate-500">Paid online</div><b>{inr(sum('online_paid'))}</b></div>
            <div className="rounded-lg border border-slate-300 p-2"><div className="text-xs text-slate-500">At counter</div><b>{inr(sum('at_counter'))}</b></div>
            <div className="rounded-lg border border-slate-300 p-2"><div className="text-xs text-slate-500">Still owed</div><b>{inr(sum('still_owed'))}</b></div>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500"><tr><th className="py-1">Day</th><th>Printed</th><th>Sheets</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.day} className="border-t border-slate-200">
                  <td className="py-1.5">{new Date(r.day + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</td>
                  <td>{r.printed}/{r.orders}</td><td>{r.sheets}</td>
                  <td className="text-right font-semibold">{inr(Number(r.online_paid) + Number(r.at_counter))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500">Counts printed orders only. "Printed/orders" shows how many of the day's orders were printed.</p>
        </>
      )}
    </div>
  )
}
