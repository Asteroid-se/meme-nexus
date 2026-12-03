import { describe, expect, it } from 'vitest'
import { certBand, comboLevel, DEFAULT_BANDS, prescriptionHours } from './game'

describe('game helpers', () => {
  it('prescriptionHours', () => {
    expect(prescriptionHours(10)).toBe(0)
    expect(prescriptionHours(0)).toBe(10)
    expect(prescriptionHours(7)).toBe(3)
  })
  it('certBand', () => {
    expect(certBand(10, DEFAULT_BANDS).title).toBe('Meme Kültür Bakanı')
    expect(certBand(0, DEFAULT_BANDS).title).toBe('WASTED')
    expect(certBand(8, DEFAULT_BANDS).title).toBe('Kıdemli Memeci')
    expect(certBand(5, DEFAULT_BANDS).title).toBe('Stajyer Memeci')
    expect(certBand(2, DEFAULT_BANDS).title).toBe('Meme Çırağı')
  })
  it('comboLevel', () => {
    expect(comboLevel(2)).toBe(0)
    expect(comboLevel(3)).toBe(1)
    expect(comboLevel(5)).toBe(2)
    expect(comboLevel(7)).toBe(3)
  })
})
