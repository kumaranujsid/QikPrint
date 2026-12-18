// Mirrors job_before_insert() in the database, so customers see the same total the server will charge.
// The database is the source of truth: if this ever disagrees, the shop is charged the database's figure.
export type PriceRules = {
  price_bw?: number
  price_color?: number
  legal_extra?: number
  bulk_min_sheets?: number | null
  bulk_percent?: number
  min_order?: number
}
export type Service = { id: string; name: string; price: number }

export function computeTotal(
  rules: PriceRules,
  o: { sheets: number; copies: number; color: boolean; paper: 'A4' | 'Legal'; services?: Service[] },
) {
  const per = Number((o.color ? rules.price_color : rules.price_bw) ?? (o.color ? 10 : 2)) + (o.paper === 'Legal' ? Number(rules.legal_extra ?? 0) : 0)
  const units = o.sheets * o.copies
  const base = units * per
  const bulkOn = !!rules.bulk_min_sheets && Number(rules.bulk_percent ?? 0) > 0 && units >= rules.bulk_min_sheets
  const discount = bulkOn ? Math.round(base * Number(rules.bulk_percent) ) / 100 : 0
  const services = (o.services ?? []).reduce((t, s) => t + Number(s.price), 0)
  const total = Math.max(base - discount + services, Number(rules.min_order ?? 0))
  return { perSheet: per, base, discount: Math.round(discount * 100) / 100, services, total: Math.round(total * 100) / 100 }
}
