// Page selection is done on the customer's device: only the chosen pages are
// uploaded, so the shop previews and prints exactly those.

/** "1-3, 5" -> [1,2,3,5]. Returns null if the text is empty, malformed or out of range. */
export function parsePageRange(input: string, total: number): number[] | null {
  const pages = new Set<number>()
  for (const part of input.split(',').map(p => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!m) return null
    const from = Number(m[1])
    const to = Number(m[2] ?? m[1])
    if (from < 1 || to < from || to > total) return null
    for (let p = from; p <= to; p++) pages.add(p)
  }
  return pages.size ? [...pages].sort((a, b) => a - b) : null
}

/** [1,2,3,5] -> "1-3,5" */
export function formatPages(pages: number[]): string {
  const out: string[] = []
  for (let i = 0; i < pages.length; i++) {
    let j = i
    while (pages[j + 1] === pages[j] + 1) j++
    out.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`)
    i = j
  }
  return out.join(',')
}

/** Throws for password-protected or damaged files. pdf-lib is loaded only when needed. */
export async function countPdfPages(file: Blob): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  return (await PDFDocument.load(await file.arrayBuffer())).getPageCount()
}

export async function extractPdfPages(file: Blob, pages: number[]): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib')
  const source = await PDFDocument.load(await file.arrayBuffer())
  const target = await PDFDocument.create()
  const copied = await target.copyPages(source, pages.map(p => p - 1))
  copied.forEach(page => target.addPage(page))
  return new Blob([new Uint8Array(await target.save())], { type: 'application/pdf' })
}
