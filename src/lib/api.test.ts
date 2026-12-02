import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('./supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))

import { finishGame, GameError, getEvent, getRolePeople, startGame, submitAnswer, useJoker } from './api'

beforeEach(() => { rpc.mockReset() })

describe('api', () => {
  it('maps startGame snake_case to camelCase', async () => {
    rpc.mockResolvedValue({
      data: {
        session_id: 's1',
        remaining_after: 2,
        questions: [
          { no: 1, image_url: 'u', options: ['a', 'b', 'c', 'd'], media_type: 'image', video_url: null, prompt: null },
          { no: 2, image_url: 'p', options: ['a', 'b', 'c', 'd'], media_type: 'video', video_url: 'v.mp4', prompt: 'Sırada ne var?' },
        ],
      },
      error: null,
    })
    const g = await startGame({ slug: 'eral', role: 'Delege', personId: null, fullName: 'Deniz Kaya', deviceId: 'd' })
    expect(rpc).toHaveBeenCalledWith('start_game', {
      p_slug: 'eral', p_role: 'Delege', p_person_id: null, p_full_name: 'Deniz Kaya', p_device_id: 'd',
    })
    expect(g).toEqual({
      sessionId: 's1',
      remainingAfter: 2,
      questions: [
        { no: 1, imageUrl: 'u', options: ['a', 'b', 'c', 'd'], mediaType: 'image', videoUrl: null, prompt: null },
        { no: 2, imageUrl: 'p', options: ['a', 'b', 'c', 'd'], mediaType: 'video', videoUrl: 'v.mp4', prompt: 'Sırada ne var?' },
      ],
    })
  })

  it('maps LIMIT_REACHED to GameError code', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'LIMIT_REACHED', code: 'P0001' } })
    const err = await startGame({ slug: 'eral', role: 'Delege', personId: null, fullName: 'A B', deviceId: 'd' }).catch((e) => e)
    expect(err).toBeInstanceOf(GameError)
    expect(err.code).toBe('LIMIT_REACHED')
  })

  it('maps network failure to NETWORK', async () => {
    rpc.mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await getEvent('eral').catch((e) => e)
    expect(err).toBeInstanceOf(GameError)
    expect(err.code).toBe('NETWORK')
  })

  it('maps fetch error object to NETWORK', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } })
    const err = await getEvent('eral').catch((e) => e)
    expect(err.code).toBe('NETWORK')
  })

  it('maps event, people, answer, joker, finish', async () => {
    rpc.mockResolvedValueOnce({
      data: {
        id: 'e', slug: 'eral', name: 'ERAL', logo_url: null, primary_color: '#C8102E', host_name_possessive: "Çağrı'nın",
        sponsor_name: 'Deniz Tek', reward_text: null, play_limit: 3, cert_bands: [], roles: [{ name: 'Delege', is_important: false }],
      },
      error: null,
    })
    const ev = await getEvent('eral')
    expect(ev.hostNamePossessive).toBe("Çağrı'nın")
    expect(ev.roles[0]).toEqual({ name: 'Delege', isImportant: false })

    rpc.mockResolvedValueOnce({ data: [{ person_id: 'p', display_name: 'Deniz Tek', is_sponsor: true }], error: null })
    expect(await getRolePeople('eral', 'X')).toEqual([{ personId: 'p', displayName: 'Deniz Tek', isSponsor: true }])

    rpc.mockResolvedValueOnce({ data: { is_correct: false, correct_index: 2, reveal_url: 'r.mp4' }, error: null })
    expect(await submitAnswer('s', 1, null)).toEqual({ isCorrect: false, correctIndex: 2, revealUrl: 'r.mp4' })

    rpc.mockResolvedValueOnce({ data: { removed: [0, 3] }, error: null })
    expect(await useJoker('s', 1, 'fifty')).toEqual({ removed: [0, 3] })

    rpc.mockResolvedValueOnce({
      data: { score: 7, total_ms: 41000, certificate_no: 42, rank: 3, full_name: 'Deniz Kaya', role: 'Delege', remaining: 1 },
      error: null,
    })
    expect(await finishGame('s')).toEqual({
      score: 7, totalMs: 41000, certificateNo: 42, rank: 3, fullName: 'Deniz Kaya', role: 'Delege', remaining: 1,
    })
  })
})
