import { describe, it, expect } from 'vitest'
import { computeTotal } from './pricing'

const rules = { price_bw: 2, price_color: 10, legal_extra: 1, bulk_min_sheets: 50, bulk_percent: 10, min_order: 3 }

describe('computeTotal (matches the database tests)', () => {
  it('minimum order', () => expect(computeTotal(rules, { sheets: 1, copies: 1, color: false, paper: 'A4' }).total).toBe(3))
  it('colour Legal', () => expect(computeTotal(rules, { sheets: 10, copies: 1, color: true, paper: 'Legal' }).total).toBe(110))
  it('bulk discount', () => {
    const r = computeTotal(rules, { sheets: 30, copies: 2, color: false, paper: 'A4' })
    expect(r.total).toBe(108); expect(r.discount).toBe(12)
  })
  it('services are added', () => expect(computeTotal(rules, { sheets: 5, copies: 1, color: false, paper: 'A4', services: [{ id: 'a', name: 'Lamination', price: 15 }] }).total).toBe(25))
  it('no rules = plain price', () => expect(computeTotal({ price_bw: 2, price_color: 10 }, { sheets: 4, copies: 2, color: false, paper: 'A4' }).total).toBe(16))
})
