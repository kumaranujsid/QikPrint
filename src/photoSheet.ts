/** Passport / ID photo sheets: tile copies of one photo on a sheet, with light cut lines. */
export type PhotoSize = 'none' | 'passport' | 'stamp' | 'visa'

export const PHOTO_SIZES: Record<Exclude<PhotoSize, 'none'>, { w: number; h: number; label: string }> = {
  passport: { w: 35, h: 45, label: 'Passport 35×45 mm' },
  stamp: { w: 20, h: 25, label: 'Stamp 20×25 mm' },
  visa: { w: 51, h: 51, label: 'Visa 2×2 in (51×51 mm)' },
}

export const SHEET_MM: Record<'A4' | 'Legal' | '4x6', { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  Legal: { w: 215.9, h: 355.6 },
  '4x6': { w: 101.6, h: 152.4 },
}

const GAP = 2
const MARGIN = 3

export function gridFor(sheetW: number, sheetH: number, w: number, h: number) {
  const cols = Math.max(0, Math.floor((sheetW - 2 * MARGIN + GAP) / (w + GAP)))
  const rows = Math.max(0, Math.floor((sheetH - 2 * MARGIN + GAP) / (h + GAP)))
  return { cols, rows, count: cols * rows }
}

/** Which orientation fits more photos on this sheet. */
export function bestOrientation(sheet: 'A4' | 'Legal' | '4x6', size: Exclude<PhotoSize, 'none'>): 'portrait' | 'landscape' {
  const s = SHEET_MM[sheet], p = PHOTO_SIZES[size]
  const portrait = gridFor(s.w, s.h, p.w, p.h).count
  const landscape = gridFor(s.h, s.w, p.w, p.h).count
  return landscape > portrait ? 'landscape' : 'portrait'
}

export function photosPerSheet(sheet: 'A4' | 'Legal' | '4x6', size: Exclude<PhotoSize, 'none'>, landscape: boolean) {
  const s = SHEET_MM[sheet], p = PHOTO_SIZES[size]
  return landscape ? gridFor(s.h, s.w, p.w, p.h).count : gridFor(s.w, s.h, p.w, p.h).count
}

/** Draw the tiled sheet onto a canvas sized for `dpi`. */
export function drawPhotoSheet(
  src: CanvasImageSource & { width: number; height: number },
  sheet: 'A4' | 'Legal' | '4x6',
  size: Exclude<PhotoSize, 'none'>,
  landscape: boolean,
  dpi: number,
): HTMLCanvasElement {
  const s = SHEET_MM[sheet], p = PHOTO_SIZES[size]
  const sw = landscape ? s.h : s.w, sh = landscape ? s.w : s.h
  const mm = dpi / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * mm)
  canvas.height = Math.round(sh * mm)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const { cols, rows } = gridFor(sw, sh, p.w, p.h)
  if (!cols || !rows) return canvas
  const totalW = cols * p.w + (cols - 1) * GAP
  const totalH = rows * p.h + (rows - 1) * GAP
  const x0 = (sw - totalW) / 2, y0 = (sh - totalH) / 2
  const iw = (src as any).naturalWidth || src.width
  const ih = (src as any).naturalHeight || src.height
  // cover-crop the photo into one cell
  const cellRatio = p.w / p.h
  let cw = iw, ch = ih
  if (iw / ih > cellRatio) cw = ih * cellRatio
  else ch = iw / cellRatio
  const cx = (iw - cw) / 2, cy = (ih - ch) / 2
  ctx.strokeStyle = '#bbb'
  ctx.lineWidth = Math.max(1, dpi / 150)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = (x0 + c * (p.w + GAP)) * mm, dy = (y0 + r * (p.h + GAP)) * mm
      ctx.drawImage(src, cx, cy, cw, ch, dx, dy, p.w * mm, p.h * mm)
      ctx.strokeRect(dx, dy, p.w * mm, p.h * mm)
    }
  }
  return canvas
}
