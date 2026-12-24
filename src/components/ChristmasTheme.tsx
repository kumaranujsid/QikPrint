import React, { useEffect, useRef, useState } from 'react'

/** Seasonal decorations: snowfall, string lights and a tree. On by default 1 Dec - 5 Jan, with a switch. */
export function isFestiveSeason(d = new Date()) {
  const m = d.getMonth(), day = d.getDate()
  return m === 11 || (m === 0 && day <= 5)
}

export function useChristmas(): [boolean, () => void] {
  const [on, setOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('qik_christmas')
      if (saved === 'on') return true
      if (saved === 'off') return false
    } catch {}
    return isFestiveSeason()
  })
  const toggle = () => setOn(v => {
    try { localStorage.setItem('qik_christmas', v ? 'off' : 'on') } catch {}
    return !v
  })
  return [on, toggle]
}

export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, raf = 0, running = true
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth; h = window.innerHeight
      canvas.width = w * dpr; canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const count = reduce ? 0 : Math.min(120, Math.round((window.innerWidth * window.innerHeight) / 14000))
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: 1 + Math.random() * 2.6, s: 0.4 + Math.random() * 1.1, p: Math.random() * Math.PI * 2,
    }))
    const tick = () => {
      if (!running) return
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(125,185,255,0.85)'
      ctx.shadowColor = 'rgba(255,255,255,0.9)'
      ctx.shadowBlur = 3
      for (const f of flakes) {
        f.y += f.s; f.p += 0.015; f.x += Math.sin(f.p) * 0.5
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    const vis = () => {
      running = !document.hidden
      if (running) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick) }
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', vis)
    return () => {
      running = false; cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 h-full w-full" />
}

const COLORS = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f472b6']

export function ChristmasLights() {
  const n = 28
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-14 overflow-hidden">
      <style>{`
        @keyframes qik-twinkle { 0%,100% { opacity: 1; filter: brightness(1.2) } 50% { opacity: .35; filter: brightness(.8) } }
        .qik-bulb { animation: qik-twinkle 1.6s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .qik-bulb { animation: none } }
      `}</style>
      <svg viewBox={`0 0 ${n * 50} 56`} preserveAspectRatio="none" width="100%" height="100%">
        <path d={`M0 6 ${Array.from({ length: n }, (_, i) => `Q${i * 50 + 25} 22 ${(i + 1) * 50} 6`).join(' ')}`} fill="none" stroke="#14532d" strokeWidth="2" />
        {Array.from({ length: n }, (_, i) => {
          const c = COLORS[i % COLORS.length]
          const x = i * 50 + 25
          return (
            <g key={i}>
              <rect x={x - 3} y="12" width="6" height="7" rx="1.5" fill="#374151" />
              <ellipse className="qik-bulb" cx={x} cy="28" rx="7" ry="10" fill={c}
                style={{ animationDelay: `${(i % 5) * 0.32}s`, filter: `drop-shadow(0 0 6px ${c})` }} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function ChristmasTree({ className = '' }: { className?: string }) {
  const bulbs: [number, number, string][] = [[85, 82, '#ef4444'], [118, 96, '#facc15'], [70, 118, '#3b82f6'], [102, 128, '#f472b6'], [132, 138, '#ef4444'], [62, 156, '#facc15'], [96, 166, '#22c55e'], [140, 168, '#3b82f6']]
  return (
    <div className={className} aria-hidden="true">
      <svg viewBox="0 0 200 220" width="100%" height="100%" style={{ overflow: 'visible' }}>
        <ellipse cx="100" cy="212" rx="62" ry="6" fill="#000" opacity="0.08" />
        <rect x="88" y="182" width="24" height="28" rx="3" fill="#7c4a21" />
        <polygon points="100,70 160,132 40,132" fill="#15803d" />
        <polygon points="100,102 172,170 28,170" fill="#16a34a" />
        <polygon points="100,134 184,192 16,192" fill="#15803d" />
        {bulbs.map(([x, y, c], i) => (
          <circle key={i} className="qik-bulb" cx={x} cy={y} r="5" fill={c}
            style={{ animationDelay: `${i * 0.25}s`, filter: `drop-shadow(0 0 4px ${c})` }} />
        ))}
        <polygon points="100,18 106,38 127,38 110,50 116,70 100,58 84,70 90,50 73,38 94,38" fill="#facc15"
          style={{ filter: 'drop-shadow(0 0 6px #facc15)' }} />
      </svg>
    </div>
  )
}

export function ChristmasToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={on ? 'Turn off the Christmas theme' : 'Turn on the Christmas theme'}
      className="fixed bottom-4 left-4 z-50 rounded-full border border-black/10 bg-white/90 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] shadow-sm backdrop-blur hover:bg-white"
    >
      {on ? '🎄 Christmas: on' : '🎄 Christmas: off'}
    </button>
  )
}
