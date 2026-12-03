export type CertBand = { min: number; max: number; title: string; image: string }

export const DEFAULT_BANDS: CertBand[] = [
  { min: 10, max: 10, title: 'Meme Kültür Bakanı', image: '/img/gigachad.png' },
  { min: 7, max: 9, title: 'Kıdemli Memeci', image: '/img/gigachad.png' },
  { min: 4, max: 6, title: 'Stajyer Memeci', image: '/brand/nova-edge-asteroid.svg' },
  { min: 1, max: 3, title: 'Meme Çırağı', image: '/brand/nova-edge-asteroid.svg' },
  { min: 0, max: 0, title: 'WASTED', image: '/img/doktor-bocek.png' },
]

export function prescriptionHours(score: number): number {
  return Math.max(0, Math.min(10, 10 - score))
}

export function certBand(score: number, bands: CertBand[]): CertBand {
  const list = bands.length ? bands : DEFAULT_BANDS
  return (
    list.find((b) => score >= b.min && score <= b.max) ??
    DEFAULT_BANDS.find((b) => score >= b.min && score <= b.max) ??
    DEFAULT_BANDS[DEFAULT_BANDS.length - 1]
  )
}

export function comboLevel(streak: number): 0 | 1 | 2 | 3 {
  if (streak >= 7) return 3
  if (streak >= 5) return 2
  if (streak >= 3) return 1
  return 0
}
