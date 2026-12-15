export const siteConfig = {
  brandName: 'QikPrint',
  domain:
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_APP_URL ||
    window.location.origin,
  tagline: 'Print from anywhere in the shop. Zero cables. Zero Wi-Fi passwords.',
  creator: {
    name: 'Anuj Sharma',
    role: 'Owner & Maintainer',
    email: 'kumaranujsid@gmail.com',
    githubUrl: 'https://github.com/kumaranujsid',
    githubHandle: '@kumaranujsid',
    instagramHandle: '@sharmadghr',
    instagramUrl: 'https://instagram.com/sharmadghr',
  },
  support: {
    upiId: 'kumaranujsid@oksbi',
    qrImagePath: '/donate-qr.png',
  },
  github: {
    repoOwner: 'kumaranujsid',
    repoName: 'nearbyprint',
    releasesApiUrl: 'https://api.github.com/repos/kumaranujsid/nearbyprint/releases/latest',
    releasesPageUrl: 'https://github.com/kumaranujsid/nearbyprint/releases/latest',
    fallbackVersion: 'v0.2.0',
    fallbackWindowsUrl: 'https://github.com/kumaranujsid/nearbyprint/releases/latest',
    fallbackMacUrl: 'https://github.com/kumaranujsid/nearbyprint/releases/latest',
  },
  adsense: {
    // Replace with your approved AdSense publisher ID (e.g. 'ca-pub-1234567890123456')
    clientId: '',
    defaultSlot: '0000000000',
  },
} as const

export function navigateTo(path: string) {
  if (typeof window === 'undefined') return
  if (window.location.pathname + window.location.search === path) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// Override with VITE_ADMIN_EMAILS; each address must also be in the app_admins table
const DEFAULT_ADMIN_EMAILS: string[] = ['kumaranujsid@gmail.com']

function parseAdminEmails(): string[] {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  const raw = env?.VITE_ADMIN_EMAILS
  if (!raw || !raw.trim()) {
    return DEFAULT_ADMIN_EMAILS
  }
  const parsed = raw
    .split(',')
    .map(email => email.trim().toLowerCase())
    .filter(Boolean)
  return parsed.length > 0 ? parsed : DEFAULT_ADMIN_EMAILS
}

export const ADMIN_EMAILS: string[] = parseAdminEmails()

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false
  return ADMIN_EMAILS.includes(email.trim().toLowerCase())
}
