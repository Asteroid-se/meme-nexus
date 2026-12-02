import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EVENT } from '../test/fixtures'
import type { FinishResult } from '../lib/api'

vi.mock('canvas-confetti', () => ({ default: vi.fn() }))

import { Result } from './Result'

const R: FinishResult = { score: 7, totalMs: 41000, certificateNo: 42, rank: 3, fullName: 'Deniz Kaya', role: 'Delege', remaining: 2 }

function show(r: FinishResult, ev = EVENT) {
  return render(
    <MemoryRouter>
      <Result event={ev} result={r} onPlayAgain={() => {}} />
    </MemoryRouter>,
  )
}

afterEach(() => document.body.classList.remove('wasted-effect'))

describe('Result', () => {
  it('shows score, prescription hours, rank and remaining', () => {
    show(R)
    expect(screen.getByText('7/10')).toBeTruthy()
    expect(screen.getByText(/Doktorun tavsiyesi: 3 saat/)).toBeTruthy()
    expect(screen.getByText('Skor tablosunda 3. sıradasın')).toBeTruthy()
    expect(screen.getByText('Kalan hakkın: 2')).toBeTruthy()
    expect(screen.getByText('Hikayede paylaş')).toBeTruthy()
    expect(screen.getByText('Belge olarak indir')).toBeTruthy()
    expect(screen.getByText('Reçeteyi paylaş')).toBeTruthy()
  })

  it('adds the WASTED class and rickroll for 0', () => {
    const { container, unmount } = show({ ...R, score: 0 })
    expect(document.body.classList.contains('wasted-effect')).toBe(true)
    expect(container.querySelector('iframe')?.getAttribute('src')).toContain('dQw4w9WgXcQ')
    unmount()
    expect(document.body.classList.contains('wasted-effect')).toBe(false)
  })

  it('shows thanks when no plays left and the reward text when set', () => {
    show({ ...R, remaining: 0 }, { ...EVENT, rewardText: 'İlk 3 kişiye çikolata!' })
    expect(screen.getByText('Hakların bitti, teşekkürler!')).toBeTruthy()
    expect(screen.getByText('İlk 3 kişiye çikolata!')).toBeTruthy()
  })

  it('shows gigachad for 10/10', () => {
    show({ ...R, score: 10 })
    expect(screen.getByAltText('Gigachad')).toBeTruthy()
  })
})
