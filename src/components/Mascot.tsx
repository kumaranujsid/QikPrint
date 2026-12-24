import React, { useEffect, useRef, useState } from 'react'

/**
 * "Qiko" - an original QikPrint mascot: a friendly little printer.
 * Its eyes follow the mouse pointer (or finger), its body leans toward it,
 * it blinks now and then, and it waves a sheet when you click it.
 */
export function Mascot({ className = '', santa = false }: { className?: string; santa?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState({ x: 0, y: 0 })
  const [blink, setBlink] = useState(false)
  const [happy, setHappy] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    let raf = 0
    const move = (cx: number, cy: number) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = wrapRef.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const dx = cx - (r.left + r.width / 2)
        const dy = cy - (r.top + r.height * 0.4)
        const dist = Math.hypot(dx, dy) || 1
        const k = Math.min(1, dist / 300)
        setLook({ x: (dx / dist) * k, y: (dy / dist) * k })
      })
    }
    const onMouse = (e: MouseEvent) => move(e.clientX, e.clientY)
    const onTouch = (e: TouchEvent) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY) }
    window.addEventListener('mousemove', onMouse)
    window.addEventListener('touchmove', onTouch, { passive: true })
    window.addEventListener('touchstart', onTouch, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', onMouse)
      window.removeEventListener('touchmove', onTouch)
      window.removeEventListener('touchstart', onTouch)
    }
  }, [])

  useEffect(() => {
    let t: number
    const loop = () => {
      t = window.setTimeout(() => {
        setBlink(true)
        window.setTimeout(() => setBlink(false), 140)
        loop()
      }, 2200 + Math.random() * 3000)
    }
    loop()
    return () => clearTimeout(t)
  }, [])

  const pupilX = look.x * 7
  const pupilY = look.y * 6
  const tilt = look.x * 5

  return (
    <div
      ref={wrapRef}
      className={className}
      onClick={() => { setHappy(true); window.setTimeout(() => setHappy(false), 900) }}
      role="img"
      aria-label="Qiko, the QikPrint printer mascot, watching your mouse pointer"
      style={{ cursor: 'pointer', userSelect: 'none' }}
    >
      <svg viewBox="0 0 200 200" width="100%" height="100%" style={{ overflow: 'visible' }}>
        <style>{`
          @keyframes qiko-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }
          @keyframes qiko-wave { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-12deg) } 75% { transform: rotate(12deg) } }
          .qiko-bob { animation: qiko-bob 3.2s ease-in-out infinite; transform-origin: 100px 190px }
          .qiko-wave { animation: qiko-wave .45s ease-in-out 2; transform-origin: 100px 70px }
          @media (prefers-reduced-motion: reduce) { .qiko-bob, .qiko-wave { animation: none } }
        `}</style>
        <ellipse cx="100" cy="192" rx="62" ry="7" fill="#000" opacity="0.08" />
        <g className="qiko-bob">
          <g style={{ transform: `rotate(${tilt}deg)`, transformOrigin: '100px 185px', transition: 'transform .15s ease-out' }}>
            {/* paper sheet on top */}
            <g className={happy ? 'qiko-wave' : ''}>
              <rect x="64" y="22" width="72" height="62" rx="5" fill="#fff" stroke="#cbd5e1" strokeWidth="3" />
              <line x1="76" y1="38" x2="124" y2="38" stroke="#93c5fd" strokeWidth="4" strokeLinecap="round" />
              <line x1="76" y1="50" x2="114" y2="50" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
              <line x1="76" y1="62" x2="120" y2="62" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
            </g>
            {/* body */}
            <rect x="26" y="70" width="148" height="104" rx="26" fill="#0071e3" />
            <rect x="26" y="70" width="148" height="22" rx="11" fill="#0a84ff" />
            {/* output slot */}
            <rect x="58" y="150" width="84" height="10" rx="5" fill="#0b4fa8" />
            {/* eyes */}
            {[72, 128].map(cx => (
              <g key={cx}>
                <ellipse cx={cx} cy="116" rx="19" ry={blink ? 2 : 22} fill="#fff" />
                {!blink && <circle cx={cx + pupilX} cy={116 + pupilY} r="9" fill="#0f172a" />}
                {!blink && <circle cx={cx + pupilX + 3} cy={116 + pupilY - 3} r="3" fill="#fff" />}
              </g>
            ))}
            {/* cheeks and mouth */}
            <circle cx="46" cy="136" r="6" fill="#7cc0ff" opacity="0.7" />
            <circle cx="154" cy="136" r="6" fill="#7cc0ff" opacity="0.7" />
            {happy
              ? <path d="M88 138 Q100 156 112 138 Z" fill="#0f172a" />
              : <path d="M90 140 Q100 148 110 140" fill="none" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />}
            {santa && (
              <g transform="rotate(-14 60 76)">
                <path d="M28 76 Q44 26 92 38 Q80 50 84 76 Z" fill="#dc2626" />
                <rect x="22" y="70" width="70" height="14" rx="7" fill="#fff" />
                <circle cx="94" cy="38" r="8" fill="#fff" />
              </g>
            )}
            {/* status light */}
            <circle cx="156" cy="82" r="4" fill="#34d399" />
          </g>
        </g>
      </svg>
    </div>
  )
}

export default Mascot
