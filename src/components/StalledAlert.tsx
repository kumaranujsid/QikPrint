import { useEffect, useRef, useState } from 'react'

type Waiting = { id: string | number; token_no?: number | null; created_at?: string; payment_status?: string | null }

const STALLED_AFTER_MIN = 3

/** Warns the shop when a ready-to-print order has been waiting too long, which usually means
 *  the printer is off, out of paper, or the app lost its connection. Works while this app is open. */
export default function StalledAlert({ waiting, autoPrint }: { waiting: Waiting[]; autoPrint: boolean }) {
  const [, tick] = useState(0)
  const alerted = useRef<Set<string | number>>(new Set())

  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 15_000)
    return () => clearInterval(t)
  }, [])

  const now = Date.now()
  const stalled = waiting
    .filter(j => (j.payment_status === 'paid' || j.payment_status === 'counter' || !j.payment_status) && j.created_at)
    .map(j => ({ ...j, mins: Math.floor((now - new Date(j.created_at as string).getTime()) / 60000) }))
    .filter(j => j.mins >= STALLED_AFTER_MIN)
    .sort((a, b) => b.mins - a.mins)

  const newIds = stalled.filter(j => !alerted.current.has(j.id)).map(j => j.id)
  const key = newIds.join(',')
  useEffect(() => {
    if (!newIds.length) return
    newIds.forEach(id => alerted.current.add(id))
    try { // short beep
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain()
      o.connect(g); g.connect(ctx.destination); g.gain.value = 0.15; o.frequency.value = 880
      o.start(); o.stop(ctx.currentTime + 0.35)
    } catch { /* sound is a bonus */ }
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('QikPrint: an order is not printing', { body: 'Check the printer and the QikPrint app.' })
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!stalled.length) return null
  const worst = stalled[0]
  return (
    <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
      <b>{stalled.length === 1 ? `Order #${worst.token_no ?? '?'} is` : `${stalled.length} orders are`} not printing.</b>{' '}
      The oldest has waited {worst.mins} minutes{autoPrint ? ' even though auto-print is on' : ' and auto-print is off'}.
      Check that the printer is on, has paper, and is connected.
      {'Notification' in window && Notification.permission === 'default' && (
        <button className="ml-2 underline" onClick={() => Notification.requestPermission().then(() => tick(n => n + 1))}>Allow alerts</button>
      )}
    </div>
  )
}
