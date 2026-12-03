import { describe, expect, it } from 'vitest'
import { CLIP_TOO_BIG, clipProblem } from './video'

const f = (size: number, type = 'video/mp4', name = 'a.mp4') => ({ size, type, name })

describe('clipProblem', () => {
  it('accepts a small short mp4', () => expect(clipProblem(f(900_000), 5)).toBeNull())
  it('rejects > 2 MB', () => expect(clipProblem(f(2 * 1024 * 1024 + 1), 5)).toBe(CLIP_TOO_BIG))
  it('rejects > 8 s', () => expect(clipProblem(f(100), 8.6)).toBe(CLIP_TOO_BIG))
  it('allows encoder rounding at 8 s', () => expect(clipProblem(f(100), 8.04)).toBeNull())
  it('rejects unknown duration', () => expect(clipProblem(f(100), NaN)).toBe(CLIP_TOO_BIG))
  it('rejects non-mp4', () => expect(clipProblem(f(100, 'video/webm', 'a.webm'), 3)).toMatch(/mp4/))
})
