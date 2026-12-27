import { describe, it, expect } from 'vitest'
import { gridFor, bestOrientation, photosPerSheet } from './photoSheet'

describe('photo sheets', () => {
  it('fits 30 passport photos on A4 portrait (5x6)', () => {
    expect(photosPerSheet('A4', 'passport', false)).toBe(30)
  })
  it('4x6 sheet: landscape fits more passport photos than portrait', () => {
    expect(photosPerSheet('4x6', 'passport', true)).toBeGreaterThan(photosPerSheet('4x6', 'passport', false))
    expect(photosPerSheet('4x6', 'passport', true)).toBe(8)
    expect(bestOrientation('4x6', 'passport')).toBe('landscape')
  })
  it('never negative or zero-size grids', () => {
    expect(gridFor(10, 10, 35, 45).count).toBe(0)
  })
})
