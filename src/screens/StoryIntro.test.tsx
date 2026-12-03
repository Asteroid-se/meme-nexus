import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoryIntro } from './StoryIntro'
import { EVENT } from '../test/fixtures'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('StoryIntro', () => {
  it('shows the welcome title with the host possessive', () => {
    render(<StoryIntro event={EVENT} canSkip={false} onDone={() => {}} />)
    expect(screen.getByText("Çağrı'nın Meme Yarışmasına Hoş Geldin!")).toBeTruthy()
  })

  it('tap right advances to rules, left goes back', () => {
    render(<StoryIntro event={EVENT} canSkip={false} onDone={() => {}} />)
    fireEvent.click(screen.getByLabelText('İleri'))
    expect(screen.getByText('10 soru')).toBeTruthy()
    expect(screen.getByText('En fazla 3 kere oynayabilirsin')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Geri'))
    expect(screen.getByText("Çağrı'nın Meme Yarışmasına Hoş Geldin!")).toBeTruthy()
  })

  it('auto-advances after 5 s', () => {
    render(<StoryIntro event={EVENT} canSkip={false} onDone={() => {}} />)
    act(() => { vi.advanceTimersByTime(5100) })
    expect(screen.getByText('Her soru 10 saniye')).toBeTruthy()
  })

  it('has no skip button when canSkip=false', () => {
    render(<StoryIntro event={EVENT} canSkip={false} onDone={() => {}} />)
    expect(screen.queryByText('Atla')).toBeNull()
  })

  it('skip calls onDone and remembers the intro', () => {
    const onDone = vi.fn()
    render(<StoryIntro event={EVENT} canSkip onDone={onDone} />)
    fireEvent.click(screen.getByText('Atla'))
    expect(onDone).toHaveBeenCalledOnce()
    expect(localStorage.getItem('mn_seen_intro_eral')).toBe('1')
  })

  it('finishes after the demo scene', () => {
    const onDone = vi.fn()
    render(<StoryIntro event={EVENT} canSkip={false} onDone={onDone} />)
    fireEvent.click(screen.getByLabelText('İleri'))
    fireEvent.click(screen.getByLabelText('İleri'))
    act(() => { vi.advanceTimersByTime(20000) })
    expect(onDone).toHaveBeenCalledOnce()
  })
})
