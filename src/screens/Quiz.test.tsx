import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EVENT } from '../test/fixtures'
import type { StartedGame } from '../lib/api'

const api = vi.hoisted(() => ({
  markShown: vi.fn(),
  submitAnswer: vi.fn(),
  useJoker: vi.fn(),
  finishGame: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

import { Quiz } from './Quiz'

const GAME: StartedGame = {
  sessionId: 's1',
  remainingAfter: 2,
  questions: Array.from({ length: 10 }, (_, i) => ({
    no: i + 1,
    imageUrl: `https://example.com/${i + 1}.png`,
    options: [`A${i + 1}`, `B${i + 1}`, `C${i + 1}`, `D${i + 1}`],
  })),
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

function loadImage() {
  fireEvent.load(screen.getByAltText('Meme'))
}

beforeEach(() => {
  vi.useFakeTimers()
  api.markShown.mockReset().mockResolvedValue(undefined)
  api.submitAnswer.mockReset().mockResolvedValue({ isCorrect: false, correctIndex: 2 })
  api.useJoker.mockReset()
  api.finishGame.mockReset().mockResolvedValue({
    score: 0, totalMs: 100000, certificateNo: 1, rank: 1, fullName: 'Deniz Kaya', role: 'Delege', remaining: 2,
  })
})
afterEach(() => { vi.useRealTimers() })

describe('Quiz', () => {
  it('timer_starts_after_image_load', async () => {
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    expect(screen.getByText('Soru 1 / 10')).toBeTruthy()
    await advance(15000)
    expect(api.markShown).not.toHaveBeenCalled()
    expect(api.submitAnswer).not.toHaveBeenCalled()
    loadImage()
    await flush()
    expect(api.markShown).toHaveBeenCalledWith('s1', 1)
    await advance(9000)
    expect(api.submitAnswer).not.toHaveBeenCalled()
    await advance(1200)
    expect(api.submitAnswer).toHaveBeenCalledWith('s1', 1, null)
  })

  it('broken image shows placeholder and still starts the timer', async () => {
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    fireEvent.error(screen.getByAltText('Meme'))
    await flush()
    expect(screen.getByText('görsel yüklenemedi')).toBeTruthy()
    expect(api.markShown).toHaveBeenCalledWith('s1', 1)
  })

  it('double tap calls submitAnswer once', async () => {
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    loadImage()
    await flush()
    fireEvent.click(screen.getByText('A1'))
    fireEvent.click(screen.getByText('A1'))
    fireEvent.click(screen.getByText('B1'))
    await flush()
    expect(api.submitAnswer).toHaveBeenCalledTimes(1)
    expect(api.submitAnswer).toHaveBeenCalledWith('s1', 1, 0)
  })

  it('wrong answer marks chosen opt-wrong and correct opt-correct', async () => {
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    loadImage()
    await flush()
    fireEvent.click(screen.getByText('A1'))
    await flush()
    expect(screen.getByText('A1').className).toContain('opt-wrong')
    expect(screen.getByText('C1').className).toContain('opt-correct')
    expect(screen.getByText('B1').className).not.toContain('opt-')
  })

  it('fifty joker hides 2 options and cannot be used again', async () => {
    api.useJoker.mockResolvedValue({ removed: [0, 1] })
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    loadImage()
    await flush()
    fireEvent.click(screen.getByText("Doge'un Yardımı"))
    await flush()
    expect(api.useJoker).toHaveBeenCalledWith('s1', 1, 'fifty')
    expect(screen.getByText('A1').className).toContain('opt-hidden')
    expect(screen.getByText('B1').className).toContain('opt-hidden')
    expect(screen.getByText('C1').className).not.toContain('opt-hidden')
    fireEvent.click(screen.getByText("Doge'un Yardımı"))
    await flush()
    expect(api.useJoker).toHaveBeenCalledTimes(1)
  })

  it('crowd joker shows percents', async () => {
    api.useJoker.mockResolvedValue({ percents: [10, 20, 60, 10] })
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    loadImage()
    await flush()
    fireEvent.click(screen.getByText('Reddit Halkı'))
    await flush()
    expect(screen.getByText('%60')).toBeTruthy()
  })

  it('after question 10 finishGame is called once', async () => {
    const onFinish = vi.fn()
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0 })
    render(<Quiz game={GAME} event={EVENT} onFinish={onFinish} />)
    for (let i = 1; i <= 10; i++) {
      expect(screen.getByText(`Soru ${i} / 10`)).toBeTruthy()
      loadImage()
      await flush()
      fireEvent.click(screen.getByText(`A${i}`))
      await flush()
      await advance(1100)
    }
    await flush()
    expect(api.finishGame).toHaveBeenCalledTimes(1)
    expect(api.finishGame).toHaveBeenCalledWith('s1')
    expect(onFinish).toHaveBeenCalledOnce()
  })

  it('shows combo flame from 3 in a row', async () => {
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0 })
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    for (let i = 1; i <= 3; i++) {
      loadImage()
      await flush()
      fireEvent.click(screen.getByText(`A${i}`))
      await flush()
      if (i < 3) await advance(1100)
    }
    expect(screen.getByTestId('combo').className).toContain('combo-1')
  })
})
