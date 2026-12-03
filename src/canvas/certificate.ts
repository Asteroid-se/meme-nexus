import type { EventInfo } from '../lib/api'
import { drawContain, frame, GOLD, INK, MUTED, ORANGE, padNo, text, underline } from './draw'

export const STORY = { w: 1080, h: 1920 }
export const DOCUMENT = { w: 2480, h: 1754 }

export type CertificateData = {
  format: 'story' | 'document'
  event: EventInfo
  logo: HTMLImageElement | null
  nova: HTMLImageElement | null
  bandImage: HTMLImageElement | null
  title: string
  fullName: string
  role: string
  score: number
  certificateNo: number
  date: string
}

export function hostFirstName(possessive: string): string {
  return possessive.split(/['’]/)[0].trim().split(/\s+/)[0] ?? possessive
}

export function drawCertificate(ctx: CanvasRenderingContext2D, d: CertificateData) {
  if (d.format === 'story') drawStory(ctx, d)
  else drawDocument(ctx, d)
}

// Instagram hikayesi: önemli içerik y=250…1650 arasında (üst/alt arayüz alanı boş)
function drawStory(ctx: CanvasRenderingContext2D, d: CertificateData) {
  const { w: W, h: H } = STORY
  const primary = d.event.primaryColor
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  frame(ctx, W, H, primary, 36, 18)

  if (d.logo) drawContain(ctx, d.logo, W / 2 - 110, 250, 220, 130)

  text(ctx, d.event.name, W / 2, 450, { size: 60, weight: 900, color: primary, maxWidth: W - 200 })
  text(ctx, 'MEME SERTİFİKASI', W / 2, 510, { size: 36, weight: 800, color: MUTED })

  if (d.bandImage) drawContain(ctx, d.bandImage, W / 2 - 260, 550, 520, 440)

  const isTop = d.score === 10
  text(ctx, d.title, W / 2, 1075, { size: 84, weight: 900, color: isTop ? GOLD : primary, maxWidth: W - 180 })

  const nw = text(ctx, d.fullName, W / 2, 1210, { size: 92, weight: 900, color: INK, maxWidth: W - 180 })
  underline(ctx, W / 2, 1235, Math.min(nw + 40, W - 160), ORANGE, 10)
  text(ctx, d.role, W / 2, 1310, { size: 42, weight: 700, color: MUTED, maxWidth: W - 200 })

  text(ctx, `${d.score}/10`, W / 2, 1470, { size: 140, weight: 900, color: ORANGE })

  text(ctx, `No. ${padNo(d.certificateNo)}  ·  ${d.date}`, W / 2, 1560, { size: 36, weight: 700, color: MUTED })

  if (d.nova) drawContain(ctx, d.nova, W - 250, 1580, 64, 64)
  text(ctx, 'Nova Edge', W - 270, 1625, { size: 30, weight: 800, color: ORANGE, align: 'right' })
}

// Yatay A4 belge (300 dpi)
function drawDocument(ctx: CanvasRenderingContext2D, d: CertificateData) {
  const { w: W, h: H } = DOCUMENT
  const primary = d.event.primaryColor
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  frame(ctx, W, H, primary, 60, 26)

  if (d.logo) drawContain(ctx, d.logo, 200, 170, 300, 200)
  text(ctx, d.event.name, W / 2, 300, { size: 110, weight: 900, color: primary, maxWidth: W - 1000 })
  text(ctx, 'MEME SERTİFİKASI', W / 2, 390, { size: 56, weight: 800, color: MUTED })

  // Sol: bant görseli; sağ: metinler
  if (d.bandImage) drawContain(ctx, d.bandImage, 220, 460, 760, 960)

  const cx = 1640
  const isTop = d.score === 10
  text(ctx, d.title, cx, 620, { size: 120, weight: 900, color: isTop ? GOLD : primary, maxWidth: 1300 })
  text(ctx, 'Bu sertifika', cx, 740, { size: 48, weight: 600, color: MUTED })
  const nw = text(ctx, d.fullName, cx, 880, { size: 130, weight: 900, color: INK, maxWidth: 1300 })
  underline(ctx, cx, 910, Math.min(nw + 60, 1350), ORANGE, 14)
  text(ctx, d.role, cx, 1000, { size: 60, weight: 700, color: MUTED, maxWidth: 1300 })
  text(ctx, 'adına, meme bilgisini kanıtladığı için verilmiştir.', cx, 1090, { size: 48, weight: 600, color: MUTED, maxWidth: 1300 })
  text(ctx, `${d.score}/10`, cx, 1290, { size: 180, weight: 900, color: ORANGE })

  // İmza çizgisi
  const sx = 1640
  ctx.fillStyle = INK
  ctx.fillRect(sx - 340, 1420, 680, 4)
  text(ctx, `${hostFirstName(d.event.hostNamePossessive)} – Meme Komitesi`, sx, 1490, { size: 52, weight: 800, color: INK })

  text(ctx, `No. ${padNo(d.certificateNo)}`, 240, 1530, { size: 48, weight: 800, color: MUTED, align: 'left' })
  text(ctx, d.date, 240, 1600, { size: 44, weight: 700, color: MUTED, align: 'left' })

  if (d.nova) drawContain(ctx, d.nova, W - 300, H - 250, 90, 90)
  text(ctx, 'Nova Edge', W - 320, H - 188, { size: 40, weight: 800, color: ORANGE, align: 'right' })
}
