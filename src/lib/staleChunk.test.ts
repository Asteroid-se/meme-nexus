import { describe, expect, it } from 'vitest'
import { shouldReloadForStaleChunk } from './staleChunk'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('shouldReloadForStaleChunk', () => {
  it('reloads once, then not again within 30 s, then again later', () => {
    const s = mem()
    expect(shouldReloadForStaleChunk(s, 1_000_000)).toBe(true)
    expect(shouldReloadForStaleChunk(s, 1_010_000)).toBe(false)
    expect(shouldReloadForStaleChunk(s, 1_040_001)).toBe(true)
  })
  it('never reloads when storage is unavailable', () => {
    const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
    expect(shouldReloadForStaleChunk(broken)).toBe(false)
  })
})
