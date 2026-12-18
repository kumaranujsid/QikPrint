import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = 'https://hivwxriflxrfalojqnix.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_wZwnvuhPAwuhcijnuB61Aw_KTjR0KyQ'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
})

export type ShopRecord = {
  id?: string
  user_id?: string
  shop_unique_id: string
  shop_name: string
  owner_name: string
  last_active_at?: string | null
  created_at?: string
  price_bw?: number
  price_color?: number
  payment_mode?: 'none' | 'upi' | 'razorpay'
  upi_id?: string | null
  razorpay_key_id?: string | null
  legal_extra?: number
  bulk_min_sheets?: number | null
  bulk_percent?: number
  min_order?: number
  is_paused?: boolean
  away_message?: string | null
  opens_at?: string | null
  closes_at?: string | null
  accepting?: boolean
  suspended?: boolean
}

export type CloudPrintJob = {
  id: string
  shop_unique_id: string
  customer_name: string
  file_url: string
  status: 'pending' | 'printed' | 'rejected' | 'processing' | 'expired'
  client_session_id?: string | null
  pages?: number | null
  copies?: number | null
  is_color?: boolean | null
  total_amount?: number | null
  payment_mode?: 'none' | 'upi' | 'razorpay' | null
  payment_status?: 'counter' | 'unpaid' | 'claimed' | 'paid' | null
  payment_ref?: string | null
  token_no?: number | null
  created_at?: string
}

export type SupporterRecord = {
  id: string
  name: string
  shop_or_city?: string | null
  created_at?: string
}

/**
 * Checks if a shop's desktop app heartbeat is active (within the last 90 seconds).
 */
export function isShopLive(lastActiveAt?: string | null): boolean {
  if (!lastActiveAt) return false
  const ts = new Date(lastActiveAt).getTime()
  if (Number.isNaN(ts)) return false
  return Date.now() - ts <= 90_000
}

/**
 * Extracts the storage relative path (e.g. "demo_shop/171234_doc.pdf")
 * from a Supabase public storage URL.
 */
export function getStoragePathFromUrl(fileUrl: string): string {
  try {
    const u = new URL(fileUrl)
    const marker = '/temp_docs/'
    const idx = u.pathname.indexOf(marker)
    if (idx !== -1) {
      return decodeURIComponent(u.pathname.substring(idx + marker.length))
    }
    // Fallback: take last segment
    const segments = u.pathname.split('/')
    return decodeURIComponent(segments.slice(-2).join('/'))
  } catch {
    return ''
  }
}

/**
 * Automatically deletes the file from temp_docs storage bucket.
 */
export async function deleteTempDoc(fileUrl: string): Promise<boolean> {
  const path = getStoragePathFromUrl(fileUrl)
  if (!path) return false
  try {
    const { error } = await supabase.storage.from('temp_docs').remove([path])
    if (error) {
      console.warn('Failed to delete temp doc from Supabase:', error)
      return false
    }
    return true
  } catch (err) {
    console.warn('Error deleting temp doc:', err)
    return false
  }
}

/**
 * temp_docs is private. A job's file_url only identifies the object; reading it
 * needs the signed-in owner of that shop.
 */
export async function downloadTempDoc(fileUrl: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from('temp_docs').download(getStoragePathFromUrl(fileUrl))
  if (error || !data) throw new Error(`Download failed: ${error?.message ?? 'no data'}`)
  return data
}

/** Short-lived link for previewing a customer document. */
export async function getTempDocSignedUrl(fileUrl: string): Promise<string> {
  const { data, error } = await supabase.storage.from('temp_docs').createSignedUrl(getStoragePathFromUrl(fileUrl), 60)
  if (error || !data) throw new Error(error?.message ?? 'Could not open document')
  return data.signedUrl
}
