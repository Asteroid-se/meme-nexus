export const FONT = "'Nunito', system-ui, sans-serif"
export const INK = '#141210'
export const MUTED = '#6B6B6B'
export const ORANGE = '#E8590C'
export const GOLD = '#C9A227'

/** Metni maxWidth'e sığacak en büyük boyutta ayarlar (minSize'a kadar küçültür). */
export function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = 800, minSize = 18) {
  let s = size
  ctx.font = `${weight} ${s}px ${FONT}`
  while (s > minSize && ctx.measureText(text).width > maxWidth) {
    s -= 2
    ctx.font = `${weight} ${s}px ${FONT}`
  }
  return s
}

export function text(
  ctx: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  o: { size: number; weight?: number; color?: string; maxWidth?: number; align?: CanvasTextAlign },
) {
  ctx.fillStyle = o.color ?? INK
  ctx.textAlign = o.align ?? 'center'
  ctx.textBaseline = 'alphabetic'
  if (o.maxWidth) fitFont(ctx, t, o.maxWidth, o.size, o.weight ?? 800)
  else ctx.font = `${o.weight ?? 800} ${o.size}px ${FONT}`
  ctx.fillText(t, x, y)
  return ctx.measureText(t).width
}

/** Görseli kutunun içine oranını koruyarak ortalar. */
export function drawContain(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const iw = (img as HTMLImageElement).naturalWidth || img.width
  const ih = (img as HTMLImageElement).naturalHeight || img.height
  if (!iw || !ih) return
  const k = Math.min(w / iw, h / ih)
  const dw = iw * k
  const dh = ih * k
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

export function frame(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, inset: number, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2)
  ctx.lineWidth = Math.max(2, width / 4)
  ctx.strokeRect(inset + width * 1.4, inset + width * 1.4, w - (inset + width * 1.4) * 2, h - (inset + width * 1.4) * 2)
}

export function underline(ctx: CanvasRenderingContext2D, cx: number, y: number, width: number, color: string, thickness: number) {
  ctx.fillStyle = color
  ctx.fillRect(cx - width / 2, y, width, thickness)
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('görsel yüklenemedi: ' + src))
    img.src = src
  })
}

export function formatDateTr(d = new Date()): string {
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function padNo(n: number): string {
  return String(n).padStart(4, '0')
}

const TR_SAMPLE = 'AaĞğÜüŞşİıÖöÇç0123456789'

/** Canvas'a çizmeden önce Nunito'nun tüm kalınlıklarını Türkçe harflerle birlikte yükler. */
export async function loadCanvasFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all([600, 700, 800, 900].map((w) => document.fonts.load(`${w} 48px Nunito`, TR_SAMPLE).catch(() => [])))
}
