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
    mediaType: 'image' as const,
    videoUrl: null,
    prompt: null,
  })),
}

const VIDEO_GAME: StartedGame = {
  ...GAME,
  questions: GAME.questions.map((q) => ({ ...q, mediaType: 'video' as const, videoUrl: `https://example.com/setup-${q.no}.mp4` })),
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

function loadImage() {
  fireEvent.load(screen.getByAltText('Meme'))
}

beforeEach(() => {
  vi.useFakeTimers()
  api.markShown.mockReset().mockResolvedValue(undefined)
  api.submitAnswer.mockReset().mockResolvedValue({ isCorrect: false, correctIndex: 2, revealUrl: null })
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
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0, revealUrl: null })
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
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0, revealUrl: null })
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

  it('shows the default prompt per media type', () => {
    render(<Quiz game={GAME} event={EVENT} onFinish={() => {}} />)
    expect(screen.getByText("Bu meme'in adı ne?")).toBeTruthy()
  })

  it('video_options_locked_until_ended', async () => {
    render(<Quiz game={VIDEO_GAME} event={EVENT} onFinish={() => {}} />)
    expect(screen.getByText('Sırada ne geliyor?')).toBeTruthy()
    const opt = screen.getByText('A1') as HTMLButtonElement
    expect(opt.disabled).toBe(true)
    await advance(15000)
    expect(api.markShown).not.toHaveBeenCalled()
    fireEvent.click(opt)
    await flush()
    expect(api.submitAnswer).not.toHaveBeenCalled()
    fireEvent.ended(screen.getByTestId('question-video'))
    await flush()
    expect(api.markShown).toHaveBeenCalledWith('s1', 1)
    expect((screen.getByText('A1') as HTMLButtonElement).disabled).toBe(false)
  })

  it('timer_starts_after_video_ended', async () => {
    render(<Quiz game={VIDEO_GAME} event={EVENT} onFinish={() => {}} />)
    fireEvent.ended(screen.getByTestId('question-video'))
    await flush()
    await advance(9000)
    expect(api.submitAnswer).not.toHaveBeenCalled()
    await advance(1200)
    expect(api.submitAnswer).toHaveBeenCalledWith('s1', 1, null)
  })

  it('reveal_plays_after_answer', async () => {
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0, revealUrl: 'https://example.com/reveal-1.mp4' })
    render(<Quiz game={VIDEO_GAME} event={EVENT} onFinish={() => {}} />)
    fireEvent.ended(screen.getByTestId('question-video'))
    await flush()
    fireEvent.click(screen.getByText('A1'))
    await flush()
    const reveal = screen.getByTestId('reveal-video') as HTMLVideoElement
    expect(reveal.getAttribute('src')).toBe('https://example.com/reveal-1.mp4')
    await advance(1500)
    expect(screen.getByText('Soru 1 / 10')).toBeTruthy()
    fireEvent.ended(reveal)
    await flush()
    expect(screen.getByText('Soru 2 / 10')).toBeTruthy()
  })

  it('reveal advances after at most 8 s even without ended', async () => {
    api.submitAnswer.mockResolvedValue({ isCorrect: true, correctIndex: 0, revealUrl: 'https://example.com/reveal-1.mp4' })
    render(<Quiz game={VIDEO_GAME} event={EVENT} onFinish={() => {}} />)
    fireEvent.ended(screen.getByTestId('question-video'))
    await flush()
    fireEvent.click(screen.getByText('A1'))
    await flush()
    await advance(8100)
    expect(screen.getByText('Soru 2 / 10')).toBeTruthy()
  })

  it('video_error_falls_back_to_poster', async () => {
    render(<Quiz game={VIDEO_GAME} event={EVENT} onFinish={() => {}} />)
    fireEvent.error(screen.getByTestId('question-video'))
    await flush()
    expect(screen.queryByTestId('question-video')).toBeNull()
    expect((screen.getByAltText('Meme') as HTMLImageElement).getAttribute('src')).toBe('https://example.com/1.png')
    expect(api.markShown).toHaveBeenCalledWith('s1', 1)
  })
})
