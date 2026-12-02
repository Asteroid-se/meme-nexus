import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EVENT } from '../test/fixtures'

vi.mock('canvas-confetti', () => ({ default: vi.fn() }))
const api = vi.hoisted(() => ({
  getEvent: vi.fn(),
  getRolePeople: vi.fn(),
  getRemainingPlays: vi.fn(),
  startGame: vi.fn(),
  markShown: vi.fn(),
  submitAnswer: vi.fn(),
  useJoker: vi.fn(),
  finishGame: vi.fn(),
  getLeaderboard: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

import { GameError } from '../lib/api'
import { GameRoute } from './GameRoute'
import { Leaderboard } from './Leaderboard'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/:slug" element={<GameRoute />} />
        <Route path="/:slug/skorlar" element={<Leaderboard />} />
      </Routes>
    </MemoryRouter>,
  )
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(api).forEach((f) => f.mockReset())
})
afterEach(() => { vi.useRealTimers() })

describe('GameRoute', () => {
  it('unknown slug shows not-found text', async () => {
    api.getEvent.mockRejectedValue(new GameError('UNKNOWN_EVENT'))
    renderAt('/yok')
    await flush()
    expect(screen.getByText('Böyle bir etkinlik yok.')).toBeTruthy()
  })

  it('full flow reaches Result', async () => {
    localStorage.setItem('mn_seen_intro_eral', '1')
    api.getEvent.mockResolvedValue(EVENT)
    api.getRemainingPlays.mockResolvedValue(3)
    api.startGame.mockResolvedValue({
      sessionId: 's1',
      remainingAfter: 2,
      questions: [{ no: 1, imageUrl: 'https://example.com/1.png', options: ['A', 'B', 'C', 'D'], mediaType: 'image', videoUrl: null, prompt: null }],
    })
    api.markShown.mockResolvedValue(undefined)
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0, revealUrl: null })
    api.finishGame.mockResolvedValue({
      score: 7, totalMs: 40000, certificateNo: 42, rank: 3, fullName: 'Deniz Kaya', role: 'Delege', remaining: 2,
    })

    renderAt('/eral')
    await flush()
    expect(screen.getByText("Çağrı'nın Meme Yarışmasına Hoş Geldin!")).toBeTruthy()
    fireEvent.click(screen.getByText('Atla'))
    fireEvent.click(screen.getByText('Delege'))
    fireEvent.change(screen.getByPlaceholderText('Ad Soyad'), { target: { value: 'Deniz Kaya' } })
    fireEvent.click(screen.getByText('Devam'))
    await flush()
    fireEvent.click(screen.getByText('Başla'))
    await flush()
    fireEvent.load(screen.getByAltText('Meme'))
    await flush()
    fireEvent.click(screen.getByText('A'))
    await flush()
    await act(async () => { await vi.advanceTimersByTimeAsync(1100) })
    await flush()
    expect(screen.getByText('7/10')).toBeTruthy()
    expect(screen.getByText('Skor tablosunda 3. sıradasın')).toBeTruthy()
  })
})

describe('Leaderboard', () => {
  it('shows rows, highlights top 3 and refreshes every 15 s', async () => {
    api.getEvent.mockResolvedValue(EVENT)
    api.getLeaderboard.mockResolvedValue([
      { rank: 1, displayName: 'Zeynep A.', role: 'Delege', score: 10, totalMs: 30000 },
      { rank: 2, displayName: 'Deniz Tek', role: 'Head of Entertainment', score: 9, totalMs: 40000 },
      { rank: 3, displayName: 'Mert K.', role: 'Delege', score: 8, totalMs: 41000 },
      { rank: 4, displayName: 'Ece B.', role: 'Press', score: 5, totalMs: 60000 },
    ])
    renderAt('/eral/skorlar')
    await flush()
    expect(screen.getByText('Zeynep A.').closest('li')?.className).toContain('top')
    expect(screen.getByText('Ece B.').closest('li')?.className).not.toContain('top')
    expect(api.getLeaderboard).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(api.getLeaderboard).toHaveBeenCalledTimes(2)
  })
})
