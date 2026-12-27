import { countPdfPages, extractPdfPages, formatPages, parsePageRange, nUpPdf, sheetsNeeded, PER_SHEET_OPTIONS, SHEET_LAYOUT, PerSheet } from './pdfPages'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { supabase, ShopRecord, isShopLive } from './supabaseClient'
import { computeTotal, Service } from './pricing'
import { PhotoSize, PHOTO_SIZES, bestOrientation, photosPerSheet, drawPhotoSheet } from './photoSheet'
import JobStatusPanel from './components/JobStatusPanel'
import PagePreview from './components/PagePreview'
import { Point2D, detectCardCorners, warpPerspectiveTransform } from './lib/cardDetector'
import { LogoLoader } from './components/LogoLoader'

// -------------------------------------------------------------
// Bilingual Localization (Professional English & Pure Hindi)
// -------------------------------------------------------------
const I18N = {
  en: {
    portalTitle: 'QikPrint Self-Service',
    langLabel: 'हिन्दी',
    cloudBadge: 'Cloud Online',
    customerNameLabel: 'Customer Name',
    customerNameHint: '(Auto-filled, tap to change)',
    randomizeName: '🎲 Randomize',
    customerPlaceholder: 'e.g. Rahul Sharma',
    tabCard: 'Aadhaar / PAN (CR80)',
    tabDoc: 'Document / Photos',
    cardLayoutLabel: 'Card Print Layout',
    layoutBoth: 'Front & Back',
    layoutFront: 'Front Only',
    layoutBack: 'Back Only',
    placementLabel: 'Xerox Page Placement',
    placeTop: 'Upper Half (Standard Xerox)',
    placeCenter: 'Center of Page',
    docSidesLabel: 'Print Sides',
    sideSingle: 'Single-Sided (1-Side)',
    sideDouble: 'Double-Sided (Duplex)',
    paperSizeLabel: 'Paper Size',
    orientationLabel: 'Orientation',
    portrait: 'Portrait',
    landscape: 'Landscape',
    frontTitle: 'Front Side',
    frontHint: 'Tap to upload',
    backTitle: 'Back Side',
    backHint: 'Tap to upload',
    cropBtn: '✂️ Crop',
    a4PreviewTitle: 'A4 Xerox Sheet Preview',
    a4PreviewSub: 'Standard CR80 Layout',
    a4LayoutDesc: 'Both Front & Back cards are automatically aligned in the upper half of A4 page.',
    uploadDocTitle: 'Upload Document or Photo',
    uploadDocSub: 'PDF, JPG, PNG (Max 5MB)',
    filterLabel: 'Document Enhancement Filter',
    filterSub: 'Adobe Scan Filter',
    filterBwTitle: 'Crisp B&W',
    filterBwSub: '(Shadow-free)',
    filterColorTitle: 'Magic Color',
    filterColorSub: '(Clean paper)',
    filterOrigTitle: 'Original',
    filterOrigSub: '(As captured)',
    copiesLabel: 'Copies',
    colorModeLabel: 'Print Color',
    btnBw: 'B&W',
    btnColor: 'Color',
    submitBtn: '🚀 Send to Printer',
    submitting: 'Submitting Job…',
    uploadingFile: 'Uploading to Cloud…',
    privacyFooter: '🔒 Files are automatically deleted from server memory immediately after printing.',
    successTitle: 'Print Job Submitted Successfully!',
    successSub: 'Your document has been sent directly to the counter printer.',
    resCustomerLabel: 'Customer:',
    resDetailsLabel: 'Print Details:',
    resStatusLabel: 'Status:',
    resStatusVal: 'Waiting for Counter Print',
    resShopLabel: 'Shop:',
    printAnotherBtn: '+ Print Another Document',
    cropHeader: '📐 Adobe Corner Crop & Straighten',
    cropAutoBtn: '🎯 Auto Detect',
    cropResetBtn: '🔄 Reset',
    cropApplyBtn: '✓ Crop & Apply',
    btnChange: '🔄 Change',
    frontCardPlaceholder: 'Front (Top)',
    backCardPlaceholder: 'Back (Bottom)',
    alertEnterName: 'Please enter your name.',
    alertUploadCard: 'Please upload at least one side of your Aadhaar or PAN card.',
    alertSelectDoc: 'Please select a document or image to print.',
    pagesLabel: 'Pages to Print',
    pagesAll: 'All pages',
    pagesSelected: 'Selected pages',
    pagesPlaceholder: 'e.g. 1-3, 5',
    pagesCount: 'pages in this PDF',
    pagesInvalid: 'Enter valid page numbers, for example 1-3, 5',
    pagesLocked: 'This PDF is locked or unreadable, so all pages will be sent.',
    alertUploadFail: 'Print upload failed. Please try again.',
  },
  hi: {
    portalTitle: 'QikPrint सेल्फ़-सर्विस',
    langLabel: 'English',
    cloudBadge: 'क्लाउड ऑनलाइन',
    customerNameLabel: 'ग्राहक का नाम',
    customerNameHint: '(स्वतः भरा गया, बदलने के लिए टैप करें)',
    randomizeName: '🎲 नया नाम',
    customerPlaceholder: 'जैसे: राहुल शर्मा',
    tabCard: 'आधार / पैन कार्ड (CR80)',
    tabDoc: 'दस्तावेज़ / फ़ोटो',
    cardLayoutLabel: 'कार्ड प्रिंट लेआउट',
    layoutBoth: 'सामने और पीछे (दोनों)',
    layoutFront: 'केवल सामने (Front Only)',
    layoutBack: 'केवल पीछे (Back Only)',
    placementLabel: 'जेरॉक्स स्थिति (Placement)',
    placeTop: 'ऊपरी आधा भाग (मानक जेरॉक्स)',
    placeCenter: 'कागज़ के बीच में',
    docSidesLabel: 'प्रिंट की सतह',
    sideSingle: 'एक तरफ (Single Sided)',
    sideDouble: 'दोनों तरफ (Duplex)',
    paperSizeLabel: 'कागज़ का साइज़',
    orientationLabel: 'दिशा (Orientation)',
    portrait: 'लंबवत (Portrait)',
    landscape: 'क्षैतिज (Landscape)',
    frontTitle: 'सामने का भाग (Front)',
    frontHint: 'फ़ोटो अपलोड करें',
    backTitle: 'पीछे का भाग (Back)',
    backHint: 'फ़ोटो अपलोड करें',
    cropBtn: '✂️ क्रॉप करें',
    a4PreviewTitle: 'A4 जेरॉक्स शीट प्रीव्यू',
    a4PreviewSub: 'मानक CR80 लेआउट',
    a4LayoutDesc: 'सामने और पीछे के दोनों भाग A4 शीट के ऊपरी हिस्से में स्वचालित रूप से व्यवस्थित हैं।',
    uploadDocTitle: 'दस्तावेज़ या फ़ोटो अपलोड करें',
    uploadDocSub: 'PDF, JPG, PNG (अधिकतम 5MB)',
    filterLabel: 'दस्तावेज़ सुधार फ़िल्टर',
    filterSub: 'अडोब स्कैन फ़िल्टर',
    filterBwTitle: 'स्पष्ट B&W',
    filterBwSub: '(छाया रहित)',
    filterColorTitle: 'मैजिक कलर',
    filterColorSub: '(साफ़ कागज़)',
    filterOrigTitle: 'मूल प्रति',
    filterOrigSub: '(जैसा खींचा गया)',
    copiesLabel: 'प्रतियों की संख्या (Copies)',
    colorModeLabel: 'प्रिंट का प्रकार',
    btnBw: 'ब्लैक & व्हाइट',
    btnColor: 'रंगीन (Color)',
    submitBtn: '🚀 प्रिंट के लिए भेजें',
    submitting: 'भेजा जा रहा है…',
    uploadingFile: 'क्लाउड पर अपलोड हो रहा है…',
    privacyFooter: '🔒 प्रिंट होते ही फ़ाइल सिस्टम से स्वतः हमेशा के लिए हटा दी जाती है।',
    successTitle: 'प्रिंट सफलतापूर्वक भेजा गया!',
    successSub: 'आपका दस्तावेज़ सीधे काउंटर प्रिंटर को भेज दिया गया है।',
    resCustomerLabel: 'ग्राहक:',
    resDetailsLabel: 'प्रिंट विवरण:',
    resStatusLabel: 'स्थिति:',
    resStatusVal: 'काउंटर प्रिंट की प्रतीक्षा में',
    resShopLabel: 'दुकान:',
    printAnotherBtn: '+ दूसरा दस्तावेज़ प्रिंट करें',
    cropHeader: '📐 कॉर्नर क्रॉप और सीधा करें',
    cropAutoBtn: '🎯 स्वतः पहचान',
    cropResetBtn: '🔄 रीसेट',
    cropApplyBtn: '✓ क्रॉप लागू करें',
    btnChange: '🔄 बदलें',
    frontCardPlaceholder: 'सामने (ऊपर)',
    backCardPlaceholder: 'पीछे (नीचे)',
    alertEnterName: 'कृपया अपना नाम दर्ज करें।',
    alertUploadCard: 'कृपया आधार या पैन कार्ड का कम से कम एक भाग अपलोड करें।',
    alertSelectDoc: 'कृपया प्रिंट करने के लिए कोई दस्तावेज़ या फ़ोटो चुनें।',
    pagesLabel: 'कौन से पेज प्रिंट करें',
    pagesAll: 'सभी पेज',
    pagesSelected: 'चुने हुए पेज',
    pagesPlaceholder: 'जैसे 1-3, 5',
    pagesCount: 'पेज इस PDF में हैं',
    pagesInvalid: 'सही पेज नंबर लिखें, जैसे 1-3, 5',
    pagesLocked: 'यह PDF लॉक या खराब है, इसलिए सभी पेज भेजे जाएँगे।',
    alertUploadFail: 'प्रिंट अपलोड विफल रहा। कृपया पुनः प्रयास करें।',
  }
}

// -------------------------------------------------------------
// Adobe Scan Local Adaptive Threshold & Shadow Removal Filter
// -------------------------------------------------------------
function applyAdobeScanFilter(canvas: HTMLCanvasElement, filterType: 'bw' | 'color' | 'original') {
  if (filterType === 'original') return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data

  const len = w * h
  const gray = new Uint8Array(len)
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
  }

  // Fast Summed Area Table (Integral Image) for O(1) local mean
  const rowW = w + 1
  const integral = new Int32Array(rowW * (h + 1))
  for (let y = 0; y < h; y++) {
    let rowSum = 0
    const yRow = (y + 1) * rowW
    const prevYRow = y * rowW
    const gRow = y * w
    for (let x = 0; x < w; x++) {
      rowSum += gray[gRow + x]
      integral[yRow + x + 1] = integral[prevYRow + x + 1] + rowSum
    }
  }

  const radius = Math.max(14, Math.min(36, Math.round(Math.min(w, h) / 32)))

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(h, y + radius + 1)
    const gRow = y * w
    const dRow = gRow * 4

    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(w, x + radius + 1)
      const count = (x1 - x0) * (y1 - y0)
      const sum = integral[y1 * rowW + x1] - integral[y0 * rowW + x1] - integral[y1 * rowW + x0] + integral[y0 * rowW + x0]
      const localMean = sum / count

      const idx = dRow + (x * 4)
      const g = gray[gRow + x]
      const ratio = g / (localMean + 1e-4)

      if (filterType === 'bw') {
        let val: number
        if (ratio >= 0.88) {
          val = 255
        } else if (ratio <= 0.65) {
          val = Math.max(0, Math.round((ratio / 0.65) * 45))
        } else {
          val = Math.round(45 + ((ratio - 0.65) / 0.23) * 210)
        }
        data[idx] = val
        data[idx + 1] = val
        data[idx + 2] = val
      } else if (filterType === 'color') {
        const factor = ratio >= 0.88 ? (255 / Math.max(1, g)) : Math.min(1.4, 1.0 / Math.max(0.45, ratio))
        data[idx] = Math.min(255, Math.round(data[idx] * factor))
        data[idx + 1] = Math.min(255, Math.round(data[idx + 1] * factor))
        data[idx + 2] = Math.min(255, Math.round(data[idx + 2] * factor))
      }
    }
  }

  ctx.putImageData(imgData, 0, 0)
}

// -------------------------------------------------------------
// Projective Homography (OpenCV / Heckbert warpPerspective)
// -------------------------------------------------------------
const warpPerspective = warpPerspectiveTransform

export default function CustomerUploadPortal() {
  // Localization
  const [lang, setLang] = useState<'en' | 'hi'>(() => {
    const saved = localStorage.getItem('qik_portal_lang')
    if (saved === 'en' || saved === 'hi') return saved
    return (typeof navigator !== 'undefined' && navigator.language && navigator.language.toLowerCase().startsWith('hi')) ? 'hi' : 'en'
  })
  const t = I18N[lang]

  const toggleLanguage = () => {
    const next = lang === 'en' ? 'hi' : 'en'
    setLang(next)
    localStorage.setItem('qik_portal_lang', next)
  }

  // Shop Context from URL
  const [shopId, setShopId] = useState<string>('demo_shop')
  const [shopDetails, setShopDetails] = useState<ShopRecord | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true)
  const [isShopOnline, setIsShopOnline] = useState<boolean>(true)
  const [clientSessionId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem('qik_client_session_id')
      if (existing) return existing
      const generated = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem('qik_client_session_id', generated)
      return generated
    } catch {
      return `sess_${Date.now()}`
    }
  })

  useEffect(() => {
    const startTime = Date.now()
    let resolved = ''
    try {
      const search = new URLSearchParams(window.location.search)
      resolved = search.get('shop') || ''
      if (!resolved && window.location.hash.includes('?')) {
        const hashQuery = window.location.hash.split('?')[1]
        const hashParams = new URLSearchParams(hashQuery)
        resolved = hashParams.get('shop') || ''
      }
      if (!resolved && window.location.pathname.startsWith('/shop/')) {
        resolved = window.location.pathname.replace('/shop/', '').split('/')[0]
      }
    } catch {
      resolved = ''
    }

    if (!resolved) {
      resolved = localStorage.getItem('qik_last_visited_shop') || 'demo_shop'
    }
    setShopId(resolved)
    localStorage.setItem('qik_last_visited_shop', resolved)

    // Load shop details and check 90-second heartbeat
    const fetchShop = async (isFirst = false) => {
      try {
        const { data } = await supabase
          .rpc('get_public_shop', { p_shop_id: resolved })
          .maybeSingle()

        if (data) {
          setShopDetails(data as ShopRecord)
          // Check if last_active_at is within 90 seconds
          setIsShopOnline(isShopLive((data as ShopRecord).last_active_at))
        } else {
          setShopDetails({
            shop_unique_id: resolved,
            shop_name: resolved.replace(/_/g, ' ').toUpperCase(),
            owner_name: 'Store Counter'
          })
          setIsShopOnline(false)
        }
      } catch {
        // Fallback default
      } finally {
        if (isFirst) {
          const elapsed = Date.now() - startTime
          const remaining = Math.max(0, 650 - elapsed)
          setTimeout(() => setIsInitialLoading(false), remaining)
        }
      }
    }
    fetchShop(true)
    const heartbeatCheck = setInterval(() => fetchShop(false), 20_000)
    return () => clearInterval(heartbeatCheck)
  }, [])

  // Form State
  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    try { return localStorage.getItem('qik_customer_phone') || '' } catch { return '' }
  })
  const [customerName, setCustomerName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('qik_customer_name')
      if (saved && saved.trim()) return saved
      const randomNum = Math.floor(1000 + Math.random() * 9000)
      return `Customer #${randomNum}`
    } catch {
      return `Customer #${Math.floor(1000 + Math.random() * 9000)}`
    }
  })
  const [mode, setMode] = useState<'card' | 'doc'>('card')
  const [cardLayout, setCardLayout] = useState<'both' | 'front_only' | 'back_only'>('both')
  const [placement, setPlacement] = useState<'top' | 'center'>('top')
  const [paperSize, setPaperSize] = useState<'A4' | 'Legal' | '4x6'>('A4')
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait')
  const [photoSize, setPhotoSize] = useState<PhotoSize>('none')
  const [docSides, setDocSides] = useState<'single' | 'double'>('single')
  const [copies, setCopies] = useState<number>(1)
  const [colorMode, setColorMode] = useState<'bw' | 'color'>('bw')
  const [docFilter, setDocFilter] = useState<'bw' | 'color' | 'original'>('bw')

  // Document mode state
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null)
  const [docImageObj, setDocImageObj] = useState<HTMLImageElement | null>(null)

  // PDF page selection: null = counting, 0 = locked or unreadable
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null)
  const [onlySomePages, setOnlySomePages] = useState(false)
  const [perSheet, setPerSheet] = useState<PerSheet>(1)
  const [pageInput, setPageInput] = useState('')
  const isPdfDoc = !!selectedDocFile && /\.pdf$/i.test(selectedDocFile.name)
  // Locked/unreadable PDFs: the customer types the page count so the price can be shown
  const [manualPages, setManualPages] = useState('1')

  // Pages that will actually be printed (before copies)
  const chosenPageList: number[] | null =
    mode !== 'card' && isPdfDoc && onlySomePages && pdfPageCount
      ? parsePageRange(pageInput, pdfPageCount) : null
  const pagesToPrint =
    mode === 'card' || !isPdfDoc ? 1
    : pdfPageCount === 0 ? Math.max(1, Math.min(500, Math.floor(Number(manualPages) || 1)))
    : chosenPageList ? chosenPageList.length
    : pdfPageCount ?? 1
  // Several pages per sheet: only readable PDFs on A4/Legal. The shop is charged per sheet.
  const canNUp = mode !== 'card' && isPdfDoc && !!pdfPageCount && paperSize !== '4x6'
  const activePerSheet: PerSheet = canNUp ? perSheet : 1
  const sheetsToPrint = sheetsNeeded(pagesToPrint, activePerSheet)
  // Extra services the shop offers (lamination, binding, ...)
  const [shopServices, setShopServices] = useState<Service[]>([])
  const [pickedServices, setPickedServices] = useState<string[]>([])
  const chosenServices = shopServices.filter(sv => pickedServices.includes(sv.id))
  const shopClosed = shopDetails?.accepting === false
  const bill = computeTotal(shopDetails ?? {}, {
    sheets: sheetsToPrint, copies, color: colorMode === 'color',
    paper: paperSize === 'Legal' ? 'Legal' : 'A4', services: chosenServices,
  })
  const pricePerPage = bill.perSheet
  const estTotal = bill.total
  useEffect(() => {
    if (!shopId) return
    supabase.rpc('get_shop_services', { p_shop_id: shopId }).then(({ data }) => setShopServices((data as Service[]) ?? []))
  }, [shopId])

  useEffect(() => {
    setPdfPageCount(null)
    setOnlySomePages(false)
    setPerSheet(1)
    setPageInput('')
    if (!selectedDocFile || !/\.pdf$/i.test(selectedDocFile.name)) return
    let stale = false
    countPdfPages(selectedDocFile)
      .then(n => { if (!stale) setPdfPageCount(n) })
      .catch(() => { if (!stale) setPdfPageCount(0) })
    return () => { stale = true }
  }, [selectedDocFile])
  const [docProcessed, setDocProcessed] = useState<HTMLImageElement | null>(null)
  const [docPreviewUrl, setDocPreviewUrl] = useState<string>('')

  // Card images state
  const [frontOriginal, setFrontOriginal] = useState<HTMLCanvasElement | HTMLImageElement | null>(null)
  const [frontProcessed, setFrontProcessed] = useState<HTMLImageElement | null>(null)
  const [frontRotation, setFrontRotation] = useState<number>(0)

  const [backOriginal, setBackOriginal] = useState<HTMLCanvasElement | HTMLImageElement | null>(null)
  const [backProcessed, setBackProcessed] = useState<HTMLImageElement | null>(null)
  const [backRotation, setBackRotation] = useState<number>(0)

  // Submitting & Success
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitProgress, setSubmitProgress] = useState(0)
  const [successJob, setSuccessJob] = useState<{
    customer: string
    details: string
    shop: string
    id: string
  } | null>(null)

  // Canvas Ref for A4 live preview
  const a4CanvasRef = useRef<HTMLCanvasElement>(null)
  const frontInputRef = useRef<HTMLInputElement>(null)
  const backInputRef = useRef<HTMLInputElement>(null)
  const docInputRef = useRef<HTMLInputElement>(null)

  // -------------------------------------------------------------
  // Process Card Image Helper
  // -------------------------------------------------------------
  const processCard = useCallback((
    orig: HTMLCanvasElement | HTMLImageElement | null,
    rotation: number,
    filter: 'bw' | 'color' | 'original',
    onDone: (img: HTMLImageElement) => void
  ) => {
    if (!orig) return
    const canvas = document.createElement('canvas')
    const is90 = rotation === 90 || rotation === 270
    const w = 'width' in orig ? orig.width : (orig as HTMLImageElement).naturalWidth
    const h = 'height' in orig ? orig.height : (orig as HTMLImageElement).naturalHeight

    canvas.width = is90 ? h : w
    canvas.height = is90 ? w : h
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.drawImage(orig, -w / 2, -h / 2)

    applyAdobeScanFilter(canvas, filter)

    const resImg = new Image()
    resImg.onload = () => onDone(resImg)
    resImg.src = canvas.toDataURL('image/jpeg', 0.95)
  }, [])

  // Re-process when filter changes (yield briefly so UI/modal paints first)
  useEffect(() => {
    if (!frontOriginal) return
    const timer = setTimeout(() => {
      processCard(frontOriginal, frontRotation, docFilter, setFrontProcessed)
    }, 60)
    return () => clearTimeout(timer)
  }, [frontOriginal, frontRotation, docFilter, processCard])

  useEffect(() => {
    if (!backOriginal) return
    const timer = setTimeout(() => {
      processCard(backOriginal, backRotation, docFilter, setBackProcessed)
    }, 60)
    return () => clearTimeout(timer)
  }, [backOriginal, backRotation, docFilter, processCard])

  useEffect(() => {
    if (!docImageObj) {
      setDocProcessed(null)
      return
    }
    if (docFilter === 'original') {
      setDocProcessed(docImageObj)
      setDocPreviewUrl(docImageObj.src)
      return
    }
    const timer = setTimeout(() => {
      processCard(docImageObj, 0, docFilter, img => {
        setDocProcessed(img)
        setDocPreviewUrl(img.src)
      })
    }, 60)
    return () => clearTimeout(timer)
  }, [docImageObj, docFilter, processCard])

  // Helper for round rectangles on canvas
  const drawRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number, r: number,
    fill: boolean, stroke: boolean
  ) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
    if (fill) ctx.fill()
    if (stroke) ctx.stroke()
  }

  // Draw Card Slot on A4 Canvas
  const drawCardSlot = useCallback((
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | null,
    x: number, y: number, w: number, h: number,
    label: string
  ) => {
    ctx.save()
    if (!img) {
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 1.2
      ctx.fillStyle = '#f8fafc'
      drawRoundRect(ctx, x, y, w, h, 6, true, true)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, x + w / 2, y + h / 2 + 4)
    } else {
      drawRoundRect(ctx, x, y, w, h, 6, false, false)
      ctx.clip()
      ctx.drawImage(img, x, y, w, h)
      ctx.restore()

      ctx.save()
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 0.8
      drawRoundRect(ctx, x, y, w, h, 6, false, true)
    }
    ctx.restore()
  }, [])

  // Passport/ID photo sheet: pick the orientation that fits most photos
  useEffect(() => {
    if (photoSize !== 'none') setOrientation(bestOrientation(paperSize, photoSize))
  }, [photoSize, paperSize])

  const photoPreview = React.useMemo(() => {
    const src = docProcessed || docImageObj
    if (photoSize === 'none' || !src) return ''
    try {
      return drawPhotoSheet(src as any, paperSize, photoSize, orientation === 'landscape', 40).toDataURL('image/jpeg', 0.8)
    } catch { return '' }
  }, [photoSize, paperSize, orientation, docProcessed, docImageObj])

  const getPaperSpec = (size: 'A4' | 'Legal' | '4x6', isLandscape: boolean) => {
    const specs = {
      A4:    { previewW: 595, previewH: 842,  printW: 2480, printH: 3508, mmW: 210.0, mmH: 297.0, label: 'A4' },
      Legal: { previewW: 612, previewH: 1008, printW: 2550, printH: 4200, mmW: 215.9, mmH: 355.6, label: 'Legal (8.5×14")' },
      '4x6': { previewW: 288, previewH: 432,  printW: 1200, printH: 1800, mmW: 101.6, mmH: 152.4, label: '4×6 Photo' },
    }
    const base = specs[size] || specs.A4
    return {
      previewW: isLandscape ? base.previewH : base.previewW,
      previewH: isLandscape ? base.previewW : base.previewH,
      printW: isLandscape ? base.printH : base.printW,
      printH: isLandscape ? base.printW : base.printH,
      mmW: isLandscape ? base.mmH : base.mmW,
      mmH: isLandscape ? base.mmW : base.mmH,
      label: base.label,
    }
  }

  const computeCardLayoutMetrics = (
    w: number,
    h: number,
    mmW: number,
    layout: 'both' | 'front_only' | 'back_only',
    place: 'top' | 'center'
  ) => {
    // Standard CR80 Size: 85.60 mm x 53.98 mm (~1.586 ratio)
    let cardW = Math.round(w * (85.60 / mmW))
    let cardH = Math.round(cardW / 1.586)
    let cardGap = Math.round(h * 0.03)
    const margin = Math.max(10, Math.round(h * 0.04))

    // Keep cards inside page bounds on compact sheets (e.g. 4x6 landscape)
    const maxWidth = w - margin * 2
    if (cardW > maxWidth) {
      cardW = maxWidth
      cardH = Math.round(cardW / 1.586)
    }
    const neededH = layout === 'both' ? (cardH * 2 + cardGap) : cardH
    const availH = h - margin * 2
    if (neededH > availH) {
      const scale = availH / neededH
      cardW = Math.round(cardW * scale)
      cardH = Math.round(cardH * scale)
      cardGap = Math.round(cardGap * scale)
    }

    const totalH = layout === 'both' ? (cardH * 2 + cardGap) : cardH
    const startY = place === 'center'
      ? Math.max(margin, Math.round((h - totalH) / 2))
      : Math.min(Math.round(h * 0.045), Math.max(margin, h - totalH - margin))
    const cardX = Math.round((w - cardW) / 2)

    return { cardW, cardH, cardGap, cardX, startY }
  }

  // Update Sheet Canvas (A4 / Legal / 4x6)
  const updateA4Canvas = useCallback(() => {
    const canvas = a4CanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const isLandscape = orientation === 'landscape'
    const spec = getPaperSpec(paperSize, isLandscape)

    canvas.width = spec.previewW
    canvas.height = spec.previewH

    const w = canvas.width
    const h = canvas.height

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)

    const { cardW, cardH, cardGap, cardX, startY } = computeCardLayoutMetrics(
      w, h, spec.mmW, cardLayout, placement
    )

    if (cardLayout === 'both') {
      drawCardSlot(ctx, frontProcessed, cardX, startY, cardW, cardH, t.frontCardPlaceholder)
      drawCardSlot(ctx, backProcessed, cardX, startY + cardH + cardGap, cardW, cardH, t.backCardPlaceholder)
    } else if (cardLayout === 'front_only') {
      drawCardSlot(ctx, frontProcessed, cardX, startY, cardW, cardH, t.frontCardPlaceholder)
    } else if (cardLayout === 'back_only') {
      drawCardSlot(ctx, backProcessed, cardX, startY, cardW, cardH, t.backCardPlaceholder)
    }

    // Faint dashed midline if top placement and portrait
    if (placement === 'top' && !isLandscape && cardLayout === 'both') {
      ctx.save()
      ctx.strokeStyle = '#f1f5f9'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(20, h / 2)
      ctx.lineTo(w - 20, h / 2)
      ctx.stroke()
      ctx.restore()
    }
  }, [orientation, paperSize, cardLayout, placement, frontProcessed, backProcessed, drawCardSlot, t])

  useEffect(() => {
    if (mode === 'card') {
      updateA4Canvas()
    }
  }, [mode, updateA4Canvas])

  // -------------------------------------------------------------
  // Crop Modal State & Adobe Scan Algorithms
  // -------------------------------------------------------------
  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [cropTarget, setCropTarget] = useState<'front' | 'back' | 'doc'>('front')
  const [cropImgSource, setCropImgSource] = useState<HTMLCanvasElement | HTMLImageElement | null>(null)
  const [cropCorners, setCropCorners] = useState<Point2D[]>([])
  const [activePinIndex, setActivePinIndex] = useState<number>(-1)
  const [activeEdgeIndex, setActiveEdgeIndex] = useState<number>(-1)

  const cropCanvasRef = useRef<HTMLCanvasElement>(null)
  const cropLoupeRef = useRef<HTMLDivElement>(null)
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null)
  const dragStartRef = useRef<{ pos: Point2D; corners: Point2D[] } | null>(null)

  // Auto Corner Detection Logic (Client-Side OpenCV.js + Canvas Engine)
  const runAutoDetect = useCallback(async (src: HTMLCanvasElement | HTMLImageElement, target?: 'front' | 'back' | 'doc') => {
    const tType = target || cropTarget
    const corners = await detectCardCorners(src, tType)
    setCropCorners(corners)
  }, [cropTarget])

  // Open Crop Modal
  const openCropModal = (target: 'front' | 'back' | 'doc', e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    setCropTarget(target)
    let src: HTMLCanvasElement | HTMLImageElement | null = null
    if (target === 'front') src = frontOriginal
    else if (target === 'back') src = backOriginal
    else if (target === 'doc') src = docImageObj

    if (!src) return
    setCropImgSource(src)
    setCropModalOpen(true)
    setTimeout(() => {
      runAutoDetect(src!, target)
    }, 20)
  }

  // Draw Crop Canvas
  const drawCropCanvas = useCallback(() => {
    const canvas = cropCanvasRef.current
    if (!canvas || !cropImgSource || cropCorners.length < 4) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const srcW = 'width' in cropImgSource ? cropImgSource.width : (cropImgSource as HTMLImageElement).naturalWidth
    const srcH = 'height' in cropImgSource ? cropImgSource.height : (cropImgSource as HTMLImageElement).naturalHeight
    canvas.width = srcW
    canvas.height = srcH

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(cropImgSource, 0, 0)

    // Darken outside quadrilateral
    ctx.save()
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Cut out quad
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.moveTo(cropCorners[0].x, cropCorners[0].y)
    ctx.lineTo(cropCorners[1].x, cropCorners[1].y)
    ctx.lineTo(cropCorners[2].x, cropCorners[2].y)
    ctx.lineTo(cropCorners[3].x, cropCorners[3].y)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // Faint Rule of Thirds grid
    ctx.save()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.lineWidth = 1.5
    const [tl, tr, br, bl] = cropCorners
    for (let tStep = 1; tStep <= 2; tStep++) {
      const frac = tStep / 3
      const lx = tl.x + (bl.x - tl.x) * frac
      const ly = tl.y + (bl.y - tl.y) * frac
      const rx = tr.x + (br.x - tr.x) * frac
      const ry = tr.y + (br.y - tr.y) * frac
      ctx.beginPath()
      ctx.moveTo(lx, ly)
      ctx.lineTo(rx, ry)
      ctx.stroke()

      const tx = tl.x + (tr.x - tl.x) * frac
      const ty = tl.y + (tr.y - tl.y) * frac
      const bx = bl.x + (br.x - bl.x) * frac
      const by = bl.y + (br.y - bl.y) * frac
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
    ctx.restore()

    // Quad Outline
    ctx.save()
    ctx.strokeStyle = '#2563eb'
    ctx.lineWidth = Math.max(3.5, Math.round(canvas.width / 220))
    ctx.beginPath()
    ctx.moveTo(cropCorners[0].x, cropCorners[0].y)
    ctx.lineTo(cropCorners[1].x, cropCorners[1].y)
    ctx.lineTo(cropCorners[2].x, cropCorners[2].y)
    ctx.lineTo(cropCorners[3].x, cropCorners[3].y)
    ctx.closePath()
    ctx.stroke()

    // 4 Edge Midpoint Handles
    const edgeRadius = Math.max(7, Math.round(canvas.width / 110))
    for (let eIdx = 0; eIdx < 4; eIdx++) {
      const p1 = cropCorners[eIdx]
      const p2 = cropCorners[(eIdx + 1) % 4]
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
      ctx.beginPath()
      ctx.arc(mid.x, mid.y, edgeRadius, 0, Math.PI * 2)
      ctx.fillStyle = eIdx === activeEdgeIndex ? '#00f2fe' : '#ffffff'
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#2563eb'
      ctx.stroke()
    }

    // 4 Corner Pin Handles
    const pinRadius = Math.max(15, Math.round(canvas.width / 50))
    cropCorners.forEach((pt, idx) => {
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pinRadius, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = idx === activePinIndex ? '#00f2fe' : '#2563eb'
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pinRadius * 0.35, 0, Math.PI * 2)
      ctx.fillStyle = idx === activePinIndex ? '#00f2fe' : '#2563eb'
      ctx.fill()
    })
    ctx.restore()
  }, [cropImgSource, cropCorners, activePinIndex, activeEdgeIndex])

  useEffect(() => {
    if (cropModalOpen) {
      drawCropCanvas()
    }
  }, [cropModalOpen, drawCropCanvas])

  // Magnifying Loupe Update
  const updateLoupe = useCallback((screenX: number, screenY: number, cornerX: number, cornerY: number) => {
    const loupe = cropLoupeRef.current
    const lCanvas = loupeCanvasRef.current
    if (!loupe || !lCanvas || !cropImgSource) return
    loupe.style.display = 'block'

    const loupeRadius = 55
    const loupeTop = Math.max(10, screenY - 140)
    const loupeLeft = Math.max(10, Math.min(window.innerWidth - 120, screenX - loupeRadius))
    loupe.style.top = `${loupeTop}px`
    loupe.style.left = `${loupeLeft}px`

    const lCtx = lCanvas.getContext('2d')
    if (!lCtx) return
    const zoom = 2.5
    const lw = lCanvas.width
    const lh = lCanvas.height
    lCtx.clearRect(0, 0, lw, lh)

    const srcSize = lw / zoom
    const sx = cornerX - srcSize / 2
    const sy = cornerY - srcSize / 2

    lCtx.drawImage(
      cropImgSource,
      sx, sy, srcSize, srcSize,
      0, 0, lw, lh
    )
  }, [cropImgSource])

  const hideLoupe = useCallback(() => {
    if (cropLoupeRef.current) {
      cropLoupeRef.current.style.display = 'none'
    }
  }, [])

  // Corner Snap to Edge on pointer up
  const snapCornerToEdge = useCallback((cornerIdx: number, corners: Point2D[]) => {
    if (!cropImgSource) return
    const pt = corners[cornerIdx]
    const searchRadius = 24
    const srcW = 'width' in cropImgSource ? cropImgSource.width : (cropImgSource as HTMLImageElement).naturalWidth
    const srcH = 'height' in cropImgSource ? cropImgSource.height : (cropImgSource as HTMLImageElement).naturalHeight

    const minX = Math.max(2, Math.round(pt.x - searchRadius))
    const maxX = Math.min(srcW - 3, Math.round(pt.x + searchRadius))
    const minY = Math.max(2, Math.round(pt.y - searchRadius))
    const maxY = Math.min(srcH - 3, Math.round(pt.y + searchRadius))
    const w = maxX - minX + 1
    const h = maxY - minY + 1
    if (w <= 4 || h <= 4) return

    const pCanvas = document.createElement('canvas')
    pCanvas.width = w
    pCanvas.height = h
    const pCtx = pCanvas.getContext('2d')
    if (!pCtx) return
    pCtx.drawImage(cropImgSource, minX, minY, w, h, 0, 0, w, h)
    const pData = pCtx.getImageData(0, 0, w, h).data

    let bestX = pt.x
    let bestY = pt.y
    let maxG = 0

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const getL = (px: number, py: number) => {
          const i = (py * w + px) * 4
          return 0.299 * pData[i] + 0.587 * pData[i + 1] + 0.114 * pData[i + 2]
        }
        const gx = -getL(x - 1, y) + getL(x + 1, y)
        const gy = -getL(x, y - 1) + getL(x, y + 1)
        const g = Math.hypot(gx, gy)
        if (g > maxG) {
          maxG = g
          bestX = minX + x
          bestY = minY + y
        }
      }
    }

    if (maxG > 35 && Math.hypot(bestX - pt.x, bestY - pt.y) <= searchRadius) {
      corners[cornerIdx].x = bestX
      corners[cornerIdx].y = bestY
    }
  }, [cropImgSource])

  // Pointer drag interactions
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = cropCanvasRef.current
    if (!canvas || cropCorners.length < 4) return
    canvas.setPointerCapture(e.pointerId)

    const rect = canvas.getBoundingClientRect()
    const scaleX = rect.width / canvas.width
    const scaleY = rect.height / canvas.height
    const clientX = e.clientX
    const clientY = e.clientY

    let foundPin = -1
    let minCornerDist = Infinity
    const cornerTouchRadius = 44

    cropCorners.forEach((pt, idx) => {
      const screenX = rect.left + pt.x * scaleX
      const screenY = rect.top + pt.y * scaleY
      const dist = Math.hypot(screenX - clientX, screenY - clientY)
      if (dist < cornerTouchRadius && dist < minCornerDist) {
        minCornerDist = dist
        foundPin = idx
      }
    })

    let foundEdge = -1
    if (foundPin === -1) {
      const edgeTouchRadius = 38
      let minEdgeDist = Infinity
      for (let eIdx = 0; eIdx < 4; eIdx++) {
        const p1 = cropCorners[eIdx]
        const p2 = cropCorners[(eIdx + 1) % 4]
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
        const screenX = rect.left + mid.x * scaleX
        const screenY = rect.top + mid.y * scaleY
        const dist = Math.hypot(screenX - clientX, screenY - clientY)
        if (dist < edgeTouchRadius && dist < minEdgeDist) {
          minEdgeDist = dist
          foundEdge = eIdx
        }
      }
    }

    setActivePinIndex(foundPin)
    setActiveEdgeIndex(foundEdge)

    const canvasX = (clientX - rect.left) * (canvas.width / rect.width)
    const canvasY = (clientY - rect.top) * (canvas.height / rect.height)

    if (foundPin !== -1) {
      updateLoupe(clientX, clientY, cropCorners[foundPin].x, cropCorners[foundPin].y)
    } else if (foundEdge !== -1) {
      dragStartRef.current = {
        pos: { x: canvasX, y: canvasY },
        corners: cropCorners.map(p => ({ x: p.x, y: p.y }))
      }
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = cropCanvasRef.current
    if (!canvas) return
    if (activePinIndex === -1 && activeEdgeIndex === -1) return

    const rect = canvas.getBoundingClientRect()
    const clientX = e.clientX
    const clientY = e.clientY
    const canvasX = Math.max(0, Math.min(canvas.width, (clientX - rect.left) * (canvas.width / rect.width)))
    const canvasY = Math.max(0, Math.min(canvas.height, (clientY - rect.top) * (canvas.height / rect.height)))

    if (activePinIndex !== -1) {
      setCropCorners(prev => {
        const next = [...prev]
        next[activePinIndex] = { x: canvasX, y: canvasY }
        return next
      })
      updateLoupe(clientX, clientY, canvasX, canvasY)
    } else if (activeEdgeIndex !== -1 && dragStartRef.current) {
      const dx = canvasX - dragStartRef.current.pos.x
      const dy = canvasY - dragStartRef.current.pos.y
      const startCorners = dragStartRef.current.corners
      const idx1 = activeEdgeIndex
      const idx2 = (activeEdgeIndex + 1) % 4

      setCropCorners(prev => {
        const next = [...prev]
        next[idx1] = {
          x: Math.max(0, Math.min(canvas.width, startCorners[idx1].x + dx)),
          y: Math.max(0, Math.min(canvas.height, startCorners[idx1].y + dy))
        }
        next[idx2] = {
          x: Math.max(0, Math.min(canvas.width, startCorners[idx2].x + dx)),
          y: Math.max(0, Math.min(canvas.height, startCorners[idx2].y + dy))
        }
        return next
      })
    }
  }

  const handlePointerUp = () => {
    if (activePinIndex !== -1) {
      setCropCorners(prev => {
        const next = [...prev]
        snapCornerToEdge(activePinIndex, next)
        return next
      })
      setActivePinIndex(-1)
    }
    setActiveEdgeIndex(-1)
    dragStartRef.current = null
    hideLoupe()
  }

  // Apply Crop and Warp
  const applyCropAndClose = () => {
    if (!cropImgSource || cropCorners.length < 4) return
    const [tl, tr, br, bl] = cropCorners
    const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y)
    const botW = Math.hypot(br.x - bl.x, br.y - bl.y)
    const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y)
    const rightH = Math.hypot(br.x - tr.x, br.y - tr.y)

    let targetW = Math.round(Math.max(topW, botW))
    let targetH = Math.round(Math.max(leftH, rightH))

    if (cropTarget === 'front' || cropTarget === 'back') {
      // Standard ISO/IEC CR80 aspect ratio (85.60mm / 53.98mm = 1.58577)
      // Cap at 1100px wide (>300 DPI on A4/4x6) so warp & filter never lag
      targetW = Math.min(1100, Math.max(400, targetW))
      targetH = Math.round(targetW / 1.58577)
    }

    const srcW = 'width' in cropImgSource ? cropImgSource.width : (cropImgSource as HTMLImageElement).naturalWidth
    const srcH = 'height' in cropImgSource ? cropImgSource.height : (cropImgSource as HTMLImageElement).naturalHeight

    const warpedCanvas = warpPerspective(cropImgSource, srcW, srcH, { tl, tr, br, bl }, targetW, targetH)

    const croppedImg = new Image()
    croppedImg.onload = () => {
      if (cropTarget === 'front') {
        setFrontOriginal(croppedImg)
      } else if (cropTarget === 'back') {
        setBackOriginal(croppedImg)
      } else if (cropTarget === 'doc') {
        setDocImageObj(croppedImg)
        setDocPreviewUrl(croppedImg.src)
        warpedCanvas.toBlob(blob => {
          if (blob) {
            const originalName = selectedDocFile?.name || 'document.jpg'
            const cleanName = originalName.replace(/\.[^/.]+$/, '') + '.jpg'
            const croppedFile = new File([blob], cleanName, { type: 'image/jpeg' })
            setSelectedDocFile(croppedFile)
          }
        }, 'image/jpeg', 0.95)
      }
      setCropModalOpen(false)
      hideLoupe()
    }
    croppedImg.src = warpedCanvas.toDataURL('image/jpeg', 0.95)
  }

  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
  const validateFileSize = (file: File): boolean => {
    if (file.size > MAX_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2)
      alert(
        lang === 'hi'
          ? `फ़ाइल का साइज़ (${sizeMb} MB) 5 MB से अधिक है! कृपया 5 MB से कम साइज़ की फ़ाइल अपलोड करें।`
          : `File is too large (${sizeMb} MB)! Please upload a file smaller than 5 MB.`
      )
      return false
    }
    return true
  }

  // Card file loader
  const handleCardFile = (e: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    if (!validateFileSize(file)) {
      e.target.value = ''
      return
    }
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxD = 1400
      let finalCanvasOrImg: HTMLCanvasElement | HTMLImageElement = img
      if (img.width > maxD || img.height > maxD) {
        const s = maxD / Math.max(img.width, img.height)
        const dc = document.createElement('canvas')
        dc.width = Math.round(img.width * s)
        dc.height = Math.round(img.height * s)
        dc.getContext('2d')?.drawImage(img, 0, 0, dc.width, dc.height)
        finalCanvasOrImg = dc
      }

      if (side === 'front') {
        setFrontOriginal(finalCanvasOrImg)
        setFrontRotation(0)
      } else {
        setBackOriginal(finalCanvasOrImg)
        setBackRotation(0)
      }

      // Auto launch crop modal with instant default quad; refine corners async
      const iw = finalCanvasOrImg.width
      const ih = finalCanvasOrImg.height
      const mX = Math.round(iw * 0.08)
      const cW = iw - 2 * mX
      const cH = Math.min(Math.round(ih * 0.84), Math.round(cW / 1.58577))
      const sY = Math.max(0, Math.round((ih - cH) / 2))
      setCropCorners([
        { x: mX, y: sY },
        { x: mX + cW, y: sY },
        { x: mX + cW, y: Math.min(ih, sY + cH) },
        { x: mX, y: Math.min(ih, sY + cH) },
      ])
      setCropTarget(side)
      setCropImgSource(finalCanvasOrImg)
      setCropModalOpen(true)
      setTimeout(() => {
        runAutoDetect(finalCanvasOrImg, side)
      }, 40)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
    }
    img.src = objectUrl
    e.target.value = ''
  }

  // Document file loader
  const handleDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    if (!validateFileSize(file)) {
      e.target.value = ''
      return
    }
    setSelectedDocFile(file)

    if (file.type.startsWith('image/')) {
      const objectUrl = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        const maxD = 1800
        if (img.width > maxD || img.height > maxD) {
          const s = maxD / Math.max(img.width, img.height)
          const dc = document.createElement('canvas')
          dc.width = Math.round(img.width * s)
          dc.height = Math.round(img.height * s)
          dc.getContext('2d')?.drawImage(img, 0, 0, dc.width, dc.height)
          const scaledDataUrl = dc.toDataURL('image/jpeg', 0.9)
          URL.revokeObjectURL(objectUrl)
          const scaledImg = new Image()
          scaledImg.onload = () => {
            setDocImageObj(scaledImg)
            setDocPreviewUrl(scaledDataUrl)
          }
          scaledImg.src = scaledDataUrl
        } else {
          setDocImageObj(img)
          setDocPreviewUrl(objectUrl)
        }
      }
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl)
      }
      img.src = objectUrl
    } else {
      setDocImageObj(null)
      setDocPreviewUrl('')
    }
    e.target.value = ''
  }

  // -------------------------------------------------------------
  // Generate 300 DPI High-Resolution Sheet Blob for Printing
  // -------------------------------------------------------------
  const generateHighResA4Blob = async (): Promise<Blob> => {
    const printCanvas = document.createElement('canvas')
    const isLandscape = orientation === 'landscape'
    const spec = getPaperSpec(paperSize, isLandscape)

    printCanvas.width = spec.printW
    printCanvas.height = spec.printH
    const ctx = printCanvas.getContext('2d')!
    const w = printCanvas.width
    const h = printCanvas.height

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)

    const { cardW, cardH, cardGap, cardX, startY } = computeCardLayoutMetrics(
      w, h, spec.mmW, cardLayout, placement
    )

    if (cardLayout === 'both') {
      if (frontProcessed) ctx.drawImage(frontProcessed, cardX, startY, cardW, cardH)
      if (backProcessed) ctx.drawImage(backProcessed, cardX, startY + cardH + cardGap, cardW, cardH)
    } else if (cardLayout === 'front_only') {
      if (frontProcessed) ctx.drawImage(frontProcessed, cardX, startY, cardW, cardH)
    } else if (cardLayout === 'back_only') {
      if (backProcessed) ctx.drawImage(backProcessed, cardX, startY, cardW, cardH)
    }

    return new Promise((resolve) => {
      printCanvas.toBlob(blob => resolve(blob!), 'image/jpeg', 0.96)
    })
  }

  // Render Document/Photo onto 300 DPI Sheet (A4 / Legal / 4x6) with active filter
  const generateHighResDocBlob = async (): Promise<Blob> => {
    const src = docProcessed || docImageObj
    if (!src) return selectedDocFile!
    if (photoSize !== 'none') {
      const sheet = drawPhotoSheet(src as any, paperSize, photoSize, orientation === 'landscape', 300)
      return new Promise((resolve) => sheet.toBlob(blob => resolve(blob!), 'image/jpeg', 0.95))
    }
    const printCanvas = document.createElement('canvas')
    const isLandscape = orientation === 'landscape'
    const spec = getPaperSpec(paperSize, isLandscape)

    printCanvas.width = spec.printW
    printCanvas.height = spec.printH
    const ctx = printCanvas.getContext('2d')!
    const w = printCanvas.width
    const h = printCanvas.height

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)

    const srcW = src.naturalWidth || src.width
    const srcH = src.naturalHeight || src.height
    const margin = paperSize === '4x6' ? 0 : Math.round(Math.min(w, h) * 0.03)
    const maxW = w - margin * 2
    const maxH = h - margin * 2
    const scale = Math.min(maxW / srcW, maxH / srcH)
    const drawW = Math.round(srcW * scale)
    const drawH = Math.round(srcH * scale)
    const drawX = Math.round((w - drawW) / 2)
    const drawY = Math.round((h - drawH) / 2)

    ctx.drawImage(src, drawX, drawY, drawW, drawH)

    return new Promise((resolve) => {
      printCanvas.toBlob(blob => resolve(blob!), 'image/jpeg', 0.95)
    })
  }

  // -------------------------------------------------------------
  // Submit Print Job directly to Supabase Cloud
  // -------------------------------------------------------------
  const handleSubmit = async () => {
    const trimmedName = customerName.trim()
    if (!trimmedName) {
      alert(t.alertEnterName)
      return
    }

    let payloadBlob: Blob | File
    let fileName: string
    const isCard = mode === 'card'
    let pageNote = ''

    if (isCard) {
      if (!frontOriginal && !backOriginal) {
        alert(t.alertUploadCard)
        return
      }
      setIsSubmitting(true)
      setSubmitProgress(20)
      payloadBlob = await generateHighResA4Blob()
      fileName = `${trimmedName.replace(/[^a-zA-Z0-9]/g, '_')}_IDCard_${paperSize}.jpg`
    } else {
      if (!selectedDocFile) {
        alert(t.alertSelectDoc)
        return
      }
      const chosenPages = isPdfDoc && onlySomePages ? parsePageRange(pageInput, pdfPageCount ?? 0) : null
      if (isPdfDoc && onlySomePages && !chosenPages) {
        alert(t.pagesInvalid)
        return
      }
      setIsSubmitting(true)
      setSubmitProgress(20)
      if (activePerSheet > 1 && pdfPageCount) {
        try {
          const list = chosenPages ?? Array.from({ length: pdfPageCount }, (_, i) => i + 1)
          payloadBlob = await nUpPdf(selectedDocFile, list, activePerSheet, paperSize === 'Legal' ? 'Legal' : 'A4')
        } catch (err) {
          alert(`${t.alertUploadFail} (${err instanceof Error ? err.message : String(err)})`)
          setIsSubmitting(false)
          return
        }
        fileName = selectedDocFile.name
        pageNote = ` · ${activePerSheet} pages per sheet${chosenPages ? ' (Pages ' + formatPages(chosenPages) + ')' : ''}`
      } else if (chosenPages) {
        try {
          payloadBlob = await extractPdfPages(selectedDocFile, chosenPages)
        } catch (err) {
          alert(`${t.alertUploadFail} (${err instanceof Error ? err.message : String(err)})`)
          setIsSubmitting(false)
          return
        }
        fileName = selectedDocFile.name
        pageNote = ` · Pages ${formatPages(chosenPages)}`
      } else if (docImageObj) {
        payloadBlob = await generateHighResDocBlob()
        const baseName = selectedDocFile.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_')
        fileName = `${baseName}_${paperSize}.jpg`
        if (photoSize !== 'none') pageNote = ` · ${photosPerSheet(paperSize, photoSize, orientation === 'landscape')} ${PHOTO_SIZES[photoSize].label} photos`
      } else {
        payloadBlob = selectedDocFile
        fileName = selectedDocFile.name
      }
    }

    try {
      // 0A. Check Shop Online Heartbeat
      const { data: latestShop } = await supabase
        .rpc('get_public_shop', { p_shop_id: shopId })
        .maybeSingle()

      if (latestShop && (latestShop as ShopRecord).accepting === false) {
        setShopDetails(latestShop as ShopRecord)
        alert((latestShop as ShopRecord).away_message || 'The shop is not taking orders right now. Please try again later.')
        setIsSubmitting(false)
        return
      }
      if (latestShop && !isShopLive((latestShop as ShopRecord).last_active_at)) {
        setIsShopOnline(false)
        alert('Shop Counter is currently Offline. Please ask the shopkeeper to open QikPrint.')
        setIsSubmitting(false)
        return
      }

      // 0B. Rate Limit Check (Max 3 pending jobs per client_session_id)
      const { data: pendingCount, error: countErr } = await supabase
        .rpc('pending_job_count', { p_shop_id: shopId, p_session_id: clientSessionId })

      if (!countErr && Number(pendingCount ?? 0) >= 3) {
        alert('Rate limit reached: You already have 3 pending print jobs. Please wait for the shopkeeper to print or reject them.')
        setIsSubmitting(false)
        return
      }

      setSubmitProgress(45)
      const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
      const timestamp = Date.now()
      const storagePath = `${shopId}/${timestamp}_${cleanFileName}`

      // 1. Upload to Supabase Storage 'temp_docs' bucket
      const { error: uploadError } = await supabase.storage
        .from('temp_docs')
        .upload(storagePath, payloadBlob, {
          cacheControl: '3600',
          upsert: false,
          contentType: payloadBlob.type || 'image/jpeg',
        })

      if (uploadError) {
        console.error('Storage upload error:', uploadError)
        throw new Error(uploadError.message || 'File upload failed')
      }

      setSubmitProgress(75)

      // 2. Object URL, stored as an identifier only (the bucket is private)
      const { data: publicUrlData } = supabase.storage
        .from('temp_docs')
        .getPublicUrl(storagePath)

      const fileUrl = publicUrlData.publicUrl

      setSubmitProgress(90)

      // 3. Format customer name with metadata for desktop queue
      const printDetailsStr = `${copies} ${copies > 1 ? 'Copies' : 'Copy'} · ${colorMode === 'bw' ? 'B&W' : 'Color'} · ${paperSize} (${activePerSheet > 1 ? (SHEET_LAYOUT[activePerSheet].landscape ? 'landscape' : 'portrait') : orientation})${isCard ? ' · CR80 ' + cardLayout : ' · ' + (docSides === 'single' ? '1-Sided' : 'Duplex')}${pageNote}`
      const formattedCustomer = `${trimmedName} [${printDetailsStr}]`
      let phoneDigits = customerPhone.replace(/\D/g, '')
      if (phoneDigits.length === 12 && phoneDigits.startsWith('91')) phoneDigits = phoneDigits.slice(2)
      if (phoneDigits && !/^[0-9]{10}$/.test(phoneDigits)) throw new Error('Enter a 10-digit mobile number or leave it empty')
      try { localStorage.setItem('qik_customer_phone', phoneDigits) } catch {}

      // 4. Insert row into print_jobs table (with client_session_id for anti-spam rate limiting)
      const jobId = crypto.randomUUID()
      let { error: jobError } = await supabase
        .from('print_jobs')
        .insert([
          {
            id: jobId,
            pages: sheetsToPrint,
            copies,
            is_color: colorMode === 'color',
            paper: paperSize === 'Legal' ? 'Legal' : 'A4',
            service_ids: chosenServices.map(sv => sv.id),
            shop_unique_id: shopId,
            customer_name: formattedCustomer,
            customer_phone: phoneDigits || null,
            file_url: fileUrl,
            status: 'pending',
            client_session_id: clientSessionId,
          }
        ])

      // Graceful fallback if client_session_id column has not been migrated yet
      if (jobError && jobError.message?.toLowerCase().includes('client_session_id')) {
        const retry = await supabase
          .from('print_jobs')
          .insert([
            {
              id: jobId,
              pages: sheetsToPrint,
              copies,
              is_color: colorMode === 'color',
              paper: paperSize === 'Legal' ? 'Legal' : 'A4',
              service_ids: chosenServices.map(sv => sv.id),
              shop_unique_id: shopId,
              customer_name: formattedCustomer,
              customer_phone: phoneDigits || null,
              file_url: fileUrl,
              status: 'pending',
            }
          ])
        jobError = retry.error
      }

      if (jobError) {
        console.error('Database insert error:', jobError)
        throw new Error(jobError.message || 'Failed to submit print job')
      }

      setSubmitProgress(100)
      setSuccessJob({
        customer: trimmedName,
        details: printDetailsStr,
        shop: shopDetails?.shop_name || shopId,
        id: jobId
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err: unknown) {
      alert(`${t.alertUploadFail} (${err instanceof Error ? err.message : String(err)})`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setSelectedDocFile(null)
    setDocImageObj(null)
    setDocPreviewUrl('')
    setFrontOriginal(null)
    setFrontProcessed(null)
    setBackOriginal(null)
    setBackProcessed(null)
    setSuccessJob(null)
    setSubmitProgress(0)
  }

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center px-4">
        <LogoLoader size={160} label={t.portalTitle} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-[#f8fafc] font-sans antialiased pb-12 selection:bg-blue-600 selection:text-white">
      {/* Top Header */}
      <header className="bg-[#131b2e] border-b border-[#1e293b] sticky top-0 z-30 px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt="QikPrint" className="w-8 h-8 rounded-lg shadow-sm object-contain bg-white p-0.5" />
          <div>
            <div className="font-bold text-sm leading-tight text-white flex items-center gap-1.5">
              <span>{t.portalTitle}</span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase tracking-wider">
                BETA
              </span>
            </div>
            {shopDetails && (
              <div className="text-[11px] text-blue-400 font-medium leading-none mt-0.5">
                {shopDetails.shop_name}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Switcher */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="bg-[#090d16] border border-[#1e293b] text-[#f8fafc] hover:border-blue-500 px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-colors"
          >
            🌐 <span>{t.langLabel}</span>
          </button>

          {/* Cloud Online / Offline Badge */}
          {isShopOnline && !shopClosed ? (
            <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{t.cloudBadge}</span>
            </div>
          ) : (
            <div className="bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              <span>{shopClosed ? 'Closed' : 'Counter Offline'}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-[520px] mx-auto px-4 mt-4">
        {!isShopOnline || shopClosed ? (
          <div className="bg-[#131b2e] border border-red-500/40 rounded-2xl p-6 sm:p-8 shadow-xl text-center flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-2xl">
              🔒
            </div>
            <h2 className="text-lg font-bold text-white">{shopClosed ? 'Shop is closed right now' : 'Counter Offline'}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {shopClosed
                ? `${shopDetails?.away_message || 'The shop is not taking orders right now. Please try again later.'}${shopDetails?.opens_at && shopDetails?.closes_at ? ` Hours: ${shopDetails.opens_at.slice(0, 5)} to ${shopDetails.closes_at.slice(0, 5)}.` : ''}`
                : 'Shop Counter is currently Offline. Please ask the shopkeeper to open QikPrint.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
            >
              🔄 Check Again
            </button>
          </div>
        ) : !successJob ? (
          <div className="bg-[#131b2e] border border-[#1e293b] rounded-2xl p-4 sm:p-5 shadow-xl">
            {/* Customer Name */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-200">
                  {t.customerNameLabel}{' '}
                  <span className="text-slate-400 font-normal">{t.customerNameHint}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const randomNum = Math.floor(1000 + Math.random() * 9000)
                    const newName = `Customer #${randomNum}`
                    setCustomerName(newName)
                    try { localStorage.setItem('qik_customer_name', newName) } catch {}
                  }}
                  className="text-[10px] text-blue-400 hover:text-blue-300 font-medium transition-colors"
                >
                  {t.randomizeName}
                </button>
              </div>
              <input
                type="text"
                value={customerName}
                onChange={e => {
                  setCustomerName(e.target.value)
                  try { localStorage.setItem('qik_customer_name', e.target.value) } catch {}
                }}
                placeholder={t.customerPlaceholder}
                className="w-full px-3.5 py-2.5 bg-transparent border border-[#1e293b] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-white placeholder-slate-500 outline-none transition-all"
                required
              />
            </div>

            {/* Optional WhatsApp number */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                {lang === 'hi' ? 'व्हाट्सऐप नंबर' : 'WhatsApp number'}{' '}
                <span className="text-slate-400 font-normal">{lang === 'hi' ? '(वैकल्पिक, ऑर्डर तैयार होने पर सूचना)' : '(optional, to tell you when it is ready)'}</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={14}
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
                placeholder="98765 43210"
                className="w-full px-3.5 py-2.5 bg-transparent border border-[#1e293b] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-white placeholder-slate-500 outline-none transition-all"
              />
            </div>

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#090d16] p-1 rounded-xl border border-[#1e293b] mb-4">
              <button
                type="button"
                onClick={() => setMode('card')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  mode === 'card'
                    ? 'bg-[#131b2e] text-blue-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>🪪</span>
                <span>{t.tabCard}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('doc')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  mode === 'doc'
                    ? 'bg-[#131b2e] text-blue-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>📄</span>
                <span>{t.tabDoc}</span>
              </button>
            </div>

            {/* Card Mode Section */}
            {mode === 'card' && (
              <div>
                {/* Card Print Layout */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {t.cardLayoutLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCardLayout('both')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        cardLayout === 'both'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      🪪 {t.layoutBoth}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardLayout('front_only')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        cardLayout === 'front_only'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      📄 {t.layoutFront}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardLayout('back_only')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        cardLayout === 'back_only'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      📑 {t.layoutBack}
                    </button>
                  </div>
                </div>

                {/* Card Upload Grid */}
                <div className={`grid gap-3 mb-4 ${cardLayout === 'both' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {/* Front Card */}
                  {(cardLayout === 'both' || cardLayout === 'front_only') && (
                    <div
                      onClick={() => {
                        if (!frontProcessed && frontInputRef.current) {
                          frontInputRef.current.click()
                        }
                      }}
                      className="border-2 border-dashed border-[#1e293b] hover:border-blue-500 rounded-xl aspect-[1.586] flex flex-col items-center justify-center relative bg-[#090d16] overflow-hidden cursor-pointer transition-colors"
                    >
                      <input
                        ref={frontInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png"
                        onChange={e => handleCardFile(e, 'front')}
                        className="hidden"
                      />
                      {!frontProcessed ? (
                        <div className="text-center p-2">
                          <div className="text-2xl">📸</div>
                          <div className="text-xs font-semibold text-slate-200 mt-1">{t.frontTitle}</div>
                          <div className="text-[10px] text-slate-500">{t.frontHint}</div>
                        </div>
                      ) : (
                        <>
                          <img
                            src={frontProcessed.src}
                            alt="Front"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute bottom-1.5 right-1.5 flex gap-1 z-10">
                            <button
                              type="button"
                              onClick={e => openCropModal('front', e)}
                              className="bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              {t.cropBtn}
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                setFrontRotation(r => (r + 90) % 360)
                              }}
                              className="bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              ↻ 90°
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                if (frontInputRef.current) frontInputRef.current.click()
                              }}
                              className="bg-blue-600 hover:bg-blue-500 text-white px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              {t.btnChange}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Back Card */}
                  {(cardLayout === 'both' || cardLayout === 'back_only') && (
                    <div
                      onClick={() => {
                        if (!backProcessed && backInputRef.current) {
                          backInputRef.current.click()
                        }
                      }}
                      className="border-2 border-dashed border-[#1e293b] hover:border-blue-500 rounded-xl aspect-[1.586] flex flex-col items-center justify-center relative bg-[#090d16] overflow-hidden cursor-pointer transition-colors"
                    >
                      <input
                        ref={backInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png"
                        onChange={e => handleCardFile(e, 'back')}
                        className="hidden"
                      />
                      {!backProcessed ? (
                        <div className="text-center p-2">
                          <div className="text-2xl">📸</div>
                          <div className="text-xs font-semibold text-slate-200 mt-1">{t.backTitle}</div>
                          <div className="text-[10px] text-slate-500">{t.backHint}</div>
                        </div>
                      ) : (
                        <>
                          <img
                            src={backProcessed.src}
                            alt="Back"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute bottom-1.5 right-1.5 flex gap-1 z-10">
                            <button
                              type="button"
                              onClick={e => openCropModal('back', e)}
                              className="bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              {t.cropBtn}
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                setBackRotation(r => (r + 90) % 360)
                              }}
                              className="bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              ↻ 90°
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                if (backInputRef.current) backInputRef.current.click()
                              }}
                              className="bg-blue-600 hover:bg-blue-500 text-white px-1.5 py-1 rounded text-[10px] font-semibold"
                            >
                              {t.btnChange}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Xerox Page Placement */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {t.placementLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPlacement('top')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        placement === 'top'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      ⬆️ {t.placeTop}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlacement('center')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        placement === 'center'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      🎯 {t.placeCenter}
                    </button>
                  </div>
                </div>

                {/* A4 Xerox Sheet Preview Box */}
                <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4">
                  <div className="flex items-center justify-between text-xs font-semibold mb-2">
                    <span className="text-slate-300">
                {paperSize === 'A4'
                  ? t.a4PreviewTitle
                  : `${paperSize === '4x6' ? '4×6 Photo' : 'Legal (8.5×14")'} ${lang === 'hi' ? 'शीट प्रीव्यू' : 'Sheet Preview'}`}
              </span>
                    <span className="text-blue-400">{t.a4PreviewSub}</span>
                  </div>
                  <div className="max-w-[210px] mx-auto shadow-2xl rounded overflow-hidden">
                    <canvas
                      ref={a4CanvasRef}
                      width={595}
                      height={842}
                      className="w-full h-auto block bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 text-center mt-2.5">
                    {t.a4LayoutDesc}
                  </p>
                </div>
              </div>
            )}

            {/* Document Mode Section */}
            {mode === 'doc' && (
              <div>
                {!selectedDocFile ? (
                  <div
                    onClick={() => docInputRef.current?.click()}
                    className="border-2 border-dashed border-[#1e293b] hover:border-blue-500 rounded-xl p-7 text-center bg-[#090d16] cursor-pointer mb-4 transition-colors"
                  >
                    <input
                      ref={docInputRef}
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={handleDocFile}
                      className="hidden"
                    />
                    <div className="text-3xl mb-1">📁</div>
                    <div className="text-sm font-semibold text-slate-200">{t.uploadDocTitle}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{t.uploadDocSub}</div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-3 bg-[#090d16] border border-[#1e293b] rounded-xl mb-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {docPreviewUrl ? (
                        <img
                          src={docPreviewUrl}
                          alt="Doc"
                          className="w-12 h-12 object-cover rounded-lg border border-[#1e293b]"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-xl text-blue-400 font-bold">
                          📄
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-200 truncate max-w-[190px]">
                          {selectedDocFile.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {(selectedDocFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to print
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {docImageObj && (
                        <button
                          type="button"
                          onClick={e => openCropModal('doc', e)}
                          className="bg-blue-600 hover:bg-blue-500 text-white px-2 py-1 rounded-lg text-xs font-semibold"
                        >
                          {t.cropBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocFile(null)
                          setDocImageObj(null)
                          setDocPreviewUrl('')
                        }}
                        className="bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 px-2 py-1 rounded-lg text-xs font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {/* Print Sides (Duplex) */}
                <div className="mb-4">
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {t.docSidesLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDocSides('single')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        docSides === 'single'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      📄 {t.sideSingle}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocSides('double')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center ${
                        docSides === 'double'
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#090d16] text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      📑 {t.sideDouble}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PDF page selection */}
            {mode !== 'card' && isPdfDoc && pdfPageCount !== null && pdfPageCount !== 1 && (
              <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4">
                {pdfPageCount === 0 ? (
                  <div className="text-xs text-amber-400">
                    {t.pagesLocked}
                    <label className="mt-2 flex items-center justify-between text-slate-300">
                      <span>Number of pages (for the price)</span>
                      <input type="number" min={1} max={500} value={manualPages} onChange={e => setManualPages(e.target.value)}
                        className="w-20 h-8 px-2 bg-[#131b2e] border border-[#1e293b] rounded-lg text-white text-sm" />
                    </label>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs font-semibold mb-2">
                      <span className="text-slate-300">{t.pagesLabel}</span>
                      <span className="text-blue-400">{pdfPageCount} {t.pagesCount}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[false, true].map(some => (
                        <button
                          key={String(some)}
                          type="button"
                          onClick={() => setOnlySomePages(some)}
                          className={`py-2 rounded-lg border text-xs font-semibold ${
                            onlySomePages === some
                              ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                              : 'border-[#1e293b] bg-[#131b2e] text-slate-400'
                          }`}
                        >
                          {some ? t.pagesSelected : t.pagesAll}
                        </button>
                      ))}
                    </div>
                    {onlySomePages && (
                      <>
                        <input
                          type="text"
                          value={pageInput}
                          onChange={e => setPageInput(e.target.value)}
                          placeholder={t.pagesPlaceholder}
                          aria-label={t.pagesLabel}
                          className="mt-2 w-full h-10 px-3 bg-[#131b2e] border border-[#1e293b] rounded-lg text-sm text-white outline-none focus:border-blue-500"
                        />
                        {pageInput && !parsePageRange(pageInput, pdfPageCount) && (
                          <div className="mt-1 text-[11px] text-amber-400">{t.pagesInvalid}</div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {canNUp && (
              <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4">
                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                  <span className="text-slate-300">Pages per sheet</span>
                  <span className="text-blue-400">Saves paper</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {PER_SHEET_OPTIONS.map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPerSheet(n)}
                      className={`py-2 rounded-lg border text-xs font-semibold ${
                        perSheet === n
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-[#1e293b] bg-[#131b2e] text-slate-400'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                {perSheet > 1 && (
                  <div className="mt-2 text-[11px] text-slate-400">
                    {pagesToPrint} {pagesToPrint === 1 ? 'page' : 'pages'} will print on {sheetsToPrint} {sheetsToPrint === 1 ? 'sheet' : 'sheets'}
                    {SHEET_LAYOUT[perSheet].landscape ? ' (sheet turned sideways)' : ''}. Text gets smaller with more pages per sheet.
                  </div>
                )}
              </div>
            )}

            {mode !== 'card' && isPdfDoc && selectedDocFile && !!pdfPageCount && (
              <div className="mb-4">
                <div className="text-[11px] text-slate-400">Preview of pages to print</div>
                <PagePreview
                  file={selectedDocFile}
                  pages={chosenPageList ?? Array.from({ length: Math.min(pdfPageCount, 6) }, (_, i) => i + 1)}
                />
              </div>
            )}

            {/* Adobe Scan Enhancement Filter */}
            <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4">
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-slate-300">{t.filterLabel}</span>
                <span className="text-blue-400">{t.filterSub}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setDocFilter('bw')}
                  className={`py-2 px-1 rounded-lg border text-center transition-all ${
                    docFilter === 'bw'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-400 font-semibold'
                      : 'border-[#1e293b] bg-[#131b2e] text-slate-400'
                  }`}
                >
                  <div className="text-xs">✨ {t.filterBwTitle}</div>
                  <div className="text-[10px] text-slate-500 font-normal">{t.filterBwSub}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDocFilter('color')}
                  className={`py-2 px-1 rounded-lg border text-center transition-all ${
                    docFilter === 'color'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-400 font-semibold'
                      : 'border-[#1e293b] bg-[#131b2e] text-slate-400'
                  }`}
                >
                  <div className="text-xs">🎨 {t.filterColorTitle}</div>
                  <div className="text-[10px] text-slate-500 font-normal">{t.filterColorSub}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDocFilter('original')}
                  className={`py-2 px-1 rounded-lg border text-center transition-all ${
                    docFilter === 'original'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-400 font-semibold'
                      : 'border-[#1e293b] bg-[#131b2e] text-slate-400'
                  }`}
                >
                  <div className="text-xs">📷 {t.filterOrigTitle}</div>
                  <div className="text-[10px] text-slate-500 font-normal">{t.filterOrigSub}</div>
                </button>
              </div>
            </div>

            {/* Paper Size & Orientation */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {t.paperSizeLabel}
                </label>
                <select
                  value={paperSize}
                  onChange={e => setPaperSize(e.target.value as 'A4' | 'Legal' | '4x6')}
                  className="w-full h-10 px-3 bg-[#090d16] border border-[#1e293b] rounded-xl text-xs font-semibold text-white outline-none focus:border-blue-500"
                >
                  <option value="A4">A4 (Standard Xerox)</option>
                  <option value="Legal">Legal (8.5×14")</option>
                  <option value="4x6">4×6 Photo</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {t.orientationLabel}
                </label>
                <div className="grid grid-cols-2 h-10 border border-[#1e293b] rounded-xl overflow-hidden bg-[#090d16]">
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`text-xs font-semibold transition-colors ${
                      orientation === 'portrait' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.portrait}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`text-xs font-semibold transition-colors ${
                      orientation === 'landscape' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.landscape}
                  </button>
                </div>
              </div>
            </div>

            {/* Passport / ID photo sheet */}
            {!!docImageObj && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {lang === 'hi' ? 'पासपोर्ट / ID फ़ोटो शीट' : 'Passport / ID photo sheet'}
                </label>
                <select
                  value={photoSize}
                  onChange={e => { setPhotoSize(e.target.value as PhotoSize); if (e.target.value !== 'none') setDocFilter('original') }}
                  className="w-full h-10 px-3 bg-[#090d16] border border-[#1e293b] rounded-xl text-xs font-semibold text-white outline-none focus:border-blue-500"
                >
                  <option value="none">{lang === 'hi' ? 'सामान्य (एक फ़ोटो)' : 'Normal (one picture)'}</option>
                  {(Object.keys(PHOTO_SIZES) as Array<keyof typeof PHOTO_SIZES>).map(k => (
                    <option key={k} value={k}>
                      {PHOTO_SIZES[k].label} {lang === 'hi' ? '- कई कॉपी एक शीट पर' : `- ${photosPerSheet(paperSize, k, orientation === 'landscape')} per sheet`}
                    </option>
                  ))}
                </select>
                {photoSize !== 'none' && !!photoPreview && (
                  <div className="mt-2 max-w-[220px] mx-auto rounded overflow-hidden shadow-2xl border border-[#1e293b]">
                    <img src={photoPreview} alt="Photo sheet preview" className="w-full h-auto block bg-white" />
                  </div>
                )}
              </div>
            )}

            {/* Copies & Color Mode */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {t.copiesLabel}
                </label>
                <div className="flex items-center h-10 border border-[#1e293b] rounded-xl overflow-hidden bg-[#090d16]">
                  <button
                    type="button"
                    onClick={() => setCopies(c => Math.max(1, c - 1))}
                    className="w-10 h-full text-base font-bold text-slate-300 hover:bg-slate-800"
                  >
                    -
                  </button>
                  <div className="flex-1 text-center font-bold text-sm text-white">{copies}</div>
                  <button
                    type="button"
                    onClick={() => setCopies(c => Math.min(99, c + 1))}
                    className="w-10 h-full text-base font-bold text-slate-300 hover:bg-slate-800"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {t.colorModeLabel}
                </label>
                <div className="grid grid-cols-2 h-10 border border-[#1e293b] rounded-xl overflow-hidden bg-[#090d16]">
                  <button
                    type="button"
                    onClick={() => setColorMode('bw')}
                    className={`text-xs font-semibold transition-colors ${
                      colorMode === 'bw' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.btnBw}
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorMode('color')}
                    className={`text-xs font-semibold transition-colors ${
                      colorMode === 'color' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.btnColor}
                  </button>
                </div>
              </div>
            </div>

            {/* Extra services */}
            {shopServices.length > 0 && (
              <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4">
                <div className="text-xs font-semibold text-slate-300 mb-2">Extras</div>
                {shopServices.map(sv => (
                  <label key={sv.id} className="flex items-center justify-between py-1.5 text-sm text-slate-200 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pickedServices.includes(sv.id)}
                        onChange={e => setPickedServices(prev => (e.target.checked ? [...prev, sv.id] : prev.filter(x => x !== sv.id)))}
                      />
                      {sv.name}
                    </span>
                    <span className="text-slate-400">+₹{Number(sv.price).toFixed(2)}</span>
                  </label>
                ))}
              </div>
            )}

            {/* Price */}
            <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3 mb-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">
                  {sheetsToPrint} {sheetsToPrint === 1 ? 'sheet' : 'sheets'} × {copies} {copies === 1 ? 'copy' : 'copies'} × ₹{pricePerPage}
                </span>
                <span className="text-lg font-extrabold text-white">₹{estTotal.toFixed(2)}</span>
              </div>
              {bill.discount > 0 && <div className="mt-1 text-emerald-400">Bulk discount −₹{bill.discount.toFixed(2)}</div>}
              {bill.services > 0 && <div className="mt-1 text-slate-400">Extras +₹{bill.services.toFixed(2)}</div>}
              {bill.total > bill.base - bill.discount + bill.services && <div className="mt-1 text-slate-400">Minimum order ₹{Number(shopDetails?.min_order ?? 0).toFixed(2)} applies</div>}
            </div>

            {/* Send to Printer Button */}
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmit}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>{submitProgress > 50 ? t.uploadingFile : t.submitting} ({submitProgress}%)</span>
                </>
              ) : (
                <span>{t.submitBtn}</span>
              )}
            </button>

            {/* Footer Notice */}
            <p className="text-[11px] text-slate-400 text-center mt-3.5 leading-relaxed">
              {t.privacyFooter}
            </p>
          </div>
        ) : (
          /* Success Screen */
          <div className="bg-[#131b2e] border border-[#1e293b] rounded-2xl p-6 text-center shadow-2xl animate-in fade-in zoom-in-95 duration-300">
            <div className="w-14 h-14 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 rounded-full flex items-center justify-center text-2xl mx-auto mb-3 shadow-lg shadow-emerald-500/10">
              ✓
            </div>
            <h2 className="text-lg font-bold text-white mb-1">{t.successTitle}</h2>
            <p className="text-xs text-slate-400 mb-4">{t.successSub}</p>

            <div className="bg-[#090d16] border border-[#1e293b] rounded-xl p-3.5 text-left text-xs mb-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">{t.resCustomerLabel}</span>
                <span className="font-semibold text-white">{successJob.customer}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.resShopLabel}</span>
                <span className="font-semibold text-blue-400">{successJob.shop}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.resDetailsLabel}</span>
                <span className="font-semibold text-white">{successJob.details}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-800">
                <span className="text-slate-400">{t.resStatusLabel}</span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  {t.resStatusVal}
                </span>
              </div>
            </div>

            <JobStatusPanel jobId={successJob.id} shop={shopDetails} customer={successJob.customer} />

            {/* Google AdSense / Sponsor Placeholder */}
            <div className="bg-[#090d16] border border-dashed border-[#1e293b] rounded-xl p-3 mb-5 text-center">
              <div className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">
                Advertisement
              </div>
              <div className="text-xs font-semibold text-slate-200">QikPrint Smart Self-Service</div>
              <div className="text-[11px] text-slate-400">Fast · 100% Private · Zero WhatsApp Hassle</div>
            </div>

            <button
              type="button"
              onClick={resetForm}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs rounded-xl transition-colors"
            >
              {t.printAnotherBtn}
            </button>
          </div>
        )}
      </div>

      {/* Adobe Scan 4-Corner Crop Modal */}
      {cropModalOpen && (
        <div className="fixed inset-0 bg-black/95 z-50 flex flex-col touch-none">
          <div className="p-3.5 px-4 flex items-center justify-between text-white bg-slate-900 border-b border-slate-800">
            <span className="font-semibold text-sm">{t.cropHeader}</span>
            <button
              type="button"
              onClick={() => {
                setCropModalOpen(false)
                hideLoupe()
              }}
              className="text-slate-400 hover:text-white text-lg p-1"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 relative flex items-center justify-center p-2.5 overflow-hidden">
            <canvas
              ref={cropCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="max-w-full max-h-full block shadow-2xl cursor-crosshair touch-none"
            />
          </div>

          <div className="p-3 px-4 flex items-center justify-between bg-slate-900 border-t border-slate-800 gap-2">
            <button
              type="button"
              onClick={() => {
                if (cropImgSource) runAutoDetect(cropImgSource, cropTarget)
              }}
              className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-2 rounded-lg text-xs font-semibold border border-slate-700"
            >
              {t.cropAutoBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!cropImgSource) return
                const w = 'width' in cropImgSource ? cropImgSource.width : (cropImgSource as HTMLImageElement).naturalWidth
                const h = 'height' in cropImgSource ? cropImgSource.height : (cropImgSource as HTMLImageElement).naturalHeight
                if (cropTarget === 'doc') {
                  const mX = Math.round(w * 0.08)
                  const mY = Math.round(h * 0.08)
                  setCropCorners([
                    { x: mX, y: mY },
                    { x: w - mX, y: mY },
                    { x: w - mX, y: h - mY },
                    { x: mX, y: h - mY }
                  ])
                } else {
                  const marginX = Math.round(w * 0.08)
                  const cardW = w - 2 * marginX
                  const cardH = Math.min(Math.round(h * 0.84), Math.round(cardW / 1.58577))
                  const startY = Math.max(0, Math.round((h - cardH) / 2))
                  setCropCorners([
                    { x: marginX, y: startY },
                    { x: marginX + cardW, y: startY },
                    { x: marginX + cardW, y: Math.min(h, startY + cardH) },
                    { x: marginX, y: Math.min(h, startY + cardH) }
                  ])
                }
              }}
              className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-2 rounded-lg text-xs font-semibold border border-slate-700"
            >
              {t.cropResetBtn}
            </button>
            <button
              type="button"
              onClick={applyCropAndClose}
              className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md shadow-blue-600/30"
            >
              {t.cropApplyBtn}
            </button>
          </div>
        </div>
      )}

      {/* Magnifying Loupe Overlay */}
      <div
        ref={cropLoupeRef}
        style={{ display: 'none' }}
        className="fixed w-[110px] h-[110px] rounded-full border-[3px] border-white shadow-2xl pointer-events-none z-[150] overflow-hidden bg-black"
      >
        <canvas
          ref={loupeCanvasRef}
          width={120}
          height={120}
          className="w-full h-full block"
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-[18px] h-[2px] bg-[#00f2fe] shadow-[0_0_4px_rgba(0,0,0,0.8)] absolute" />
          <div className="h-[18px] w-[2px] bg-[#00f2fe] shadow-[0_0_4px_rgba(0,0,0,0.8)] absolute" />
        </div>
      </div>
    </div>
  )
}
