import { useEffect, useRef, useState } from 'react'

/** Small thumbnails of the pages that will be printed (first 6). Loaded on demand. */
export default function PagePreview({ file, pages }: { file: File; pages: number[] }) {
  const [thumbs, setThumbs] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const key = useRef('')
  const shown = pages.slice(0, 6)

  useEffect(() => {
    const id = `${file.name}:${file.size}:${shown.join(',')}`
    key.current = id
    let stale = false
    setFailed(false)
    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
        pdfjs.GlobalWorkerOptions.workerSrc = worker
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
        const out: string[] = []
        for (const n of shown) {
          const page = await doc.getPage(n)
          const vp = page.getViewport({ scale: 0.35 })
          const canvas = document.createElement('canvas')
          canvas.width = vp.width
          canvas.height = vp.height
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise
          out.push(canvas.toDataURL('image/jpeg', 0.7))
          if (stale) return
        }
        if (!stale) setThumbs(out)
        doc.destroy()
      } catch {
        if (!stale) setFailed(true)
      }
    })()
    return () => { stale = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, shown.join(',')])

  if (failed || !shown.length) return null
  return (
    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
      {thumbs.length === 0
        ? shown.map(n => <div key={n} className="w-16 h-20 shrink-0 rounded bg-[#131b2e] animate-pulse" />)
        : thumbs.map((src, i) => (
            <div key={shown[i]} className="shrink-0 text-center">
              <img src={src} alt={`Page ${shown[i]}`} className="h-20 rounded border border-[#1e293b] bg-white" />
              <div className="text-[10px] text-slate-400 mt-0.5">p.{shown[i]}</div>
            </div>
          ))}
      {pages.length > shown.length && (
        <div className="shrink-0 self-center text-[11px] text-slate-400">+{pages.length - shown.length} more</div>
      )}
    </div>
  )
}
