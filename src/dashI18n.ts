/** Small Hindi/English switch for the shop dashboard's most-used labels. */
export type DashLang = 'en' | 'hi'

const HI: Record<string, string> = {
  'Pending': 'बाकी',
  'Printing…': 'प्रिंट हो रहा है…',
  'Printed': 'प्रिंट हो गया',
  'Failed': 'विफल',
  'Rejected': 'अस्वीकृत',
  '✓ Paid': '✓ भुगतान हुआ',
  'Says paid, confirm': 'ग्राहक कहता है दिया, जाँचें',
  'Unpaid': 'बाकी भुगतान',
  'Collect': 'वसूलें',
  'Notify on WhatsApp': 'व्हाट्सऐप पर बताएँ',
  'Shop tools': 'दुकान टूल्स',
  'Sales': 'बिक्री',
  'Udhaar / Dues': 'उधार / बकाया',
  '₹ Prices & Payments': '₹ दाम और भुगतान',
  'Settings & Configuration': 'सेटिंग्स',
  'Printers': 'प्रिंटर',
  'Firewall': 'फ़ायरवॉल',
}

let current: DashLang = 'en'
export function setDashLang(l: DashLang) { current = l }
export function getInitialDashLang(): DashLang {
  try {
    const s = localStorage.getItem('qik_dash_lang')
    if (s === 'en' || s === 'hi') return s
  } catch {}
  return 'en'
}
export function saveDashLang(l: DashLang) { try { localStorage.setItem('qik_dash_lang', l) } catch {} }
/** Translate a label if Hindi is on and we have it; otherwise return it unchanged. */
export function tr(text: string): string { return current === 'hi' ? (HI[text] ?? text) : text }
