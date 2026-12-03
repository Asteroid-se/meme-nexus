import { drawContain, FONT, INK, MUTED, ORANGE, text } from './draw'

export const PRESCRIPTION_W = 1080
export const PRESCRIPTION_H = 1350

export type PrescriptionData = { fullName: string; hours: number; date: string; bug: HTMLImageElement; nova?: HTMLImageElement | null }

export function drawPrescription(ctx: CanvasRenderingContext2D, d: PrescriptionData) {
  const W = PRESCRIPTION_W
  const H = PRESCRIPTION_H
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  // Hamamböceği doktor
  drawContain(ctx, d.bug, 140, 40, W - 280, 560)

  // Reçete kartı
  const cx = 90
  const cy = 620
  const cw = W - 180
  const ch = 620
  ctx.fillStyle = '#FBF8F3'
  ctx.fillRect(cx, cy, cw, ch)
  ctx.strokeStyle = '#E4DED4'
  ctx.lineWidth = 4
  ctx.strokeRect(cx, cy, cw, ch)
  ctx.fillStyle = ORANGE
  ctx.fillRect(cx, cy, cw, 14)

  text(ctx, 'Rx', cx + 50, cy + 110, { size: 84, weight: 900, color: ORANGE, align: 'left' })
  text(ctx, 'REÇETE', cx + cw - 50, cy + 100, { size: 40, weight: 900, color: MUTED, align: 'right' })

  text(ctx, `Hasta: ${d.fullName}`, cx + 50, cy + 210, { size: 50, weight: 800, color: INK, align: 'left', maxWidth: cw - 100 })

  ctx.strokeStyle = '#E4DED4'
  ctx.lineWidth = 3
  ctx.setLineDash([14, 10])
  ctx.beginPath()
  ctx.moveTo(cx + 50, cy + 250)
  ctx.lineTo(cx + cw - 50, cy + 250)
  ctx.stroke()
  ctx.setLineDash([])

  text(ctx, 'Doktorun tavsiyesi:', W / 2, cy + 340, { size: 48, weight: 700, color: MUTED })
  text(ctx, `${d.hours} saat sosyal medya`, W / 2, cy + 440, { size: 88, weight: 900, color: ORANGE, maxWidth: cw - 80 })
  text(ctx, d.hours === 0 ? 'Tebrikler, tam bir meme lordusun.' : 'Günde, tok karnına. Bol meme ile.', W / 2, cy + 510, {
    size: 34,
    weight: 600,
    color: MUTED,
    maxWidth: cw - 80,
  })

  text(ctx, d.date, cx + 50, cy + ch - 40, { size: 32, weight: 700, color: MUTED, align: 'left' })

  // Nova Edge imzası
  if (d.nova) drawContain(ctx, d.nova, W - 90 - 72, H - 96, 64, 64)
  ctx.font = `800 28px ${FONT}`
  text(ctx, 'Nova Edge', W - 90 - 84, H - 52, { size: 28, weight: 800, color: ORANGE, align: 'right' })
}
