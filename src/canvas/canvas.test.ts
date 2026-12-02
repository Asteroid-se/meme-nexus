import { describe, expect, it, vi } from 'vitest'
import { drawCertificate } from './certificate'
import { drawPrescription } from './prescription'
import { EVENT } from '../test/fixtures'

function mockCtx() {
  const ctx = {
    canvas: { width: 0, height: 0 },
    font: '10px sans-serif',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    fillText: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    roundRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setLineDash: vi.fn(),
    measureText: vi.fn((t: string) => {
      const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 10)
      return { width: t.length * size * 0.55 }
    }),
  }
  return ctx
}

const img = { width: 400, height: 300, naturalWidth: 400, naturalHeight: 300 } as HTMLImageElement

const texts = (ctx: ReturnType<typeof mockCtx>) => ctx.fillText.mock.calls.map((c) => String(c[0]))

const BASE = {
  event: EVENT,
  logo: img,
  nova: img,
  bandImage: img,
  title: 'Kıdemli Memeci',
  fullName: 'Elif İlke Sulan',
  role: 'Head Of Public Relations',
  score: 8,
  certificateNo: 42,
  date: '5 Aralık 2026',
}

describe('drawCertificate', () => {
  it('story draws the full name and the padded number within the safe zone', () => {
    const ctx = mockCtx()
    drawCertificate(ctx as unknown as CanvasRenderingContext2D, { ...BASE, format: 'story' })
    const t = texts(ctx)
    expect(t).toContain('Elif İlke Sulan')
    expect(t.some((s) => s.includes('No. 0042'))).toBe(true)
    for (const call of ctx.fillText.mock.calls) {
      expect(call[2]).toBeGreaterThanOrEqual(250)
      expect(call[2]).toBeLessThanOrEqual(1650)
    }
  })

  it('document draws name, number and the committee signature', () => {
    const ctx = mockCtx()
    drawCertificate(ctx as unknown as CanvasRenderingContext2D, { ...BASE, format: 'document' })
    const t = texts(ctx)
    expect(t).toContain('Elif İlke Sulan')
    expect(t.some((s) => s.includes('No. 0042'))).toBe(true)
    expect(t).toContain('Çağrı – Meme Komitesi')
  })

  it('works without an event logo', () => {
    const ctx = mockCtx()
    drawCertificate(ctx as unknown as CanvasRenderingContext2D, { ...BASE, logo: null, format: 'story' })
    expect(texts(ctx)).toContain('Elif İlke Sulan')
  })
})

describe('drawPrescription', () => {
  it('draws patient name and hours', () => {
    const ctx = mockCtx()
    drawPrescription(ctx as unknown as CanvasRenderingContext2D, { fullName: 'Deniz Kaya', hours: 3, date: '5 Aralık 2026', bug: img })
    const t = texts(ctx).join(' | ')
    expect(t).toContain('Hasta: Deniz Kaya')
    expect(t).toContain('3 saat sosyal medya')
  })
})
