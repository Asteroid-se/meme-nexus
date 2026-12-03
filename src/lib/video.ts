export const CLIP_MAX_BYTES = 2 * 1024 * 1024
export const CLIP_MAX_SECONDS = 8
export const CLIP_TOO_BIG = 'Klip çok büyük — 8 saniyeyi ve 2 MB\'ı geçmesin'

/** Yükleme kuralı: mp4, ≤ 2 MB, ≤ 8 sn (kodlayıcı yuvarlaması için 0.25 sn pay). */
export function clipProblem(file: { type: string; name: string; size: number }, durationS: number): string | null {
  if (file.type !== 'video/mp4' && !/\.mp4$/i.test(file.name)) return 'Klip mp4 olmalı (H.264).'
  if (file.size > CLIP_MAX_BYTES || !(durationS <= CLIP_MAX_SECONDS + 0.25)) return CLIP_TOO_BIG
  return null
}

function withVideo<T>(file: File, fn: (v: HTMLVideoElement) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.preload = 'auto'
  v.muted = true
  v.playsInline = true
  v.src = url
  return fn(v).finally(() => URL.revokeObjectURL(url))
}

function once(v: HTMLVideoElement, ev: string): Promise<void> {
  return new Promise((res, rej) => {
    v.addEventListener(ev, () => res(), { once: true })
    v.addEventListener('error', () => rej(new Error('Klip okunamadı')), { once: true })
  })
}

export function clipDuration(file: File): Promise<number> {
  return withVideo(file, async (v) => {
    await once(v, 'loadedmetadata')
    return v.duration
  })
}

/** Kurulum klibinin ilk karesinden poster (WebP, ≤ 720px). */
export function firstFrameWebp(file: File, maxW = 720): Promise<Blob> {
  return withVideo(file, async (v) => {
    await once(v, 'loadeddata')
    v.currentTime = 0.05
    await once(v, 'seeked')
    const k = Math.min(1, maxW / v.videoWidth)
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * k)
    c.height = Math.round(v.videoHeight * k)
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
    return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('poster oluşturulamadı'))), 'image/webp', 0.85))
  })
}
