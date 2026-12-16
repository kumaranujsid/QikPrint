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

// Several pages on one sheet ("N-up"). Done on the customer's device like page selection,
// so the shop receives a normal PDF whose page count is the number of sheets.
export type PerSheet = 1 | 2 | 4 | 6 | 9
export const PER_SHEET_OPTIONS: PerSheet[] = [1, 2, 4, 6, 9]

/** Grid and sheet orientation for each option (2 and 6 use a landscape sheet). */
export const SHEET_LAYOUT: Record<PerSheet, { cols: number; rows: number; landscape: boolean }> = {
  1: { cols: 1, rows: 1, landscape: false },
  2: { cols: 2, rows: 1, landscape: true },
  4: { cols: 2, rows: 2, landscape: false },
  6: { cols: 3, rows: 2, landscape: true },
  9: { cols: 3, rows: 3, landscape: false },
}

const SHEET_SIZE: Record<string, [number, number]> = { A4: [595.28, 841.89], Legal: [612, 1008] }

export function sheetsNeeded(pages: number, perSheet: PerSheet): number {
  return Math.ceil(pages / perSheet)
}

export async function nUpPdf(file: Blob, pages: number[], perSheet: PerSheet, paper: 'A4' | 'Legal'): Promise<Blob> {
  const { PDFDocument, rgb } = await import('pdf-lib')
  const source = await PDFDocument.load(await file.arrayBuffer())
  const target = await PDFDocument.create()
  const { cols, rows, landscape } = SHEET_LAYOUT[perSheet]
  const [pw, ph] = SHEET_SIZE[paper] ?? SHEET_SIZE.A4
  const [sw, sh] = landscape ? [ph, pw] : [pw, ph]
  const margin = 18, gap = 8
  const cellW = (sw - margin * 2 - gap * (cols - 1)) / cols
  const cellH = (sh - margin * 2 - gap * (rows - 1)) / rows
  const embedded = await target.embedPages(pages.map(p => source.getPage(p - 1)))

  for (let start = 0; start < embedded.length; start += perSheet) {
    const sheet = target.addPage([sw, sh])
    embedded.slice(start, start + perSheet).forEach((page, i) => {
      const scale = Math.min(cellW / page.width, cellH / page.height)
      const w = page.width * scale, h = page.height * scale
      const col = i % cols, row = Math.floor(i / cols)
      const x = margin + col * (cellW + gap) + (cellW - w) / 2
      const y = sh - margin - row * (cellH + gap) - cellH + (cellH - h) / 2
      sheet.drawPage(page, { x, y, width: w, height: h })
      // thin outline so the page edges are visible on a crowded sheet
      sheet.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.4 })
    })
  }
  return new Blob([new Uint8Array(await target.save())], { type: 'application/pdf' })
}
