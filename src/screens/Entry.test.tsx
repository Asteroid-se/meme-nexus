import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EVENT } from '../test/fixtures'

const api = vi.hoisted(() => ({
  getRolePeople: vi.fn(),
  getRemainingPlays: vi.fn(),
  startGame: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

import { GameError } from '../lib/api'
import { Entry } from './Entry'

function setup() {
  const onStart = vi.fn()
  render(
    <MemoryRouter>
      <Entry event={EVENT} onStart={onStart} />
    </MemoryRouter>,
  )
  return { onStart }
}

beforeEach(() => {
  api.getRolePeople.mockReset()
  api.getRemainingPlays.mockReset()
  api.startGame.mockReset()
  api.getRemainingPlays.mockResolvedValue(2)
})

describe('Entry', () => {
  it('lists important roles first', () => {
    setup()
    const rows = screen.getAllByRole('button').map((b) => b.textContent)
    expect(rows.indexOf('Head of Entertainment')).toBeLessThan(rows.indexOf('Delege'))
  })

  it('important role shows people with sponsor in gold-shine', async () => {
    api.getRolePeople.mockResolvedValue([
      { personId: 'p1', displayName: 'İrem B.', isSponsor: false },
      { personId: 'p2', displayName: 'Deniz Tek', isSponsor: true },
    ])
    setup()
    fireEvent.click(screen.getByText('Head of Entertainment'))
    const sponsor = await screen.findByText('Deniz Tek')
    expect(sponsor.className).toContain('gold-shine')
    expect(screen.getByText('İrem B.').className).not.toContain('gold-shine')
  })

  it('picking a person shows remaining plays and starts with person id', async () => {
    api.getRolePeople.mockResolvedValue([{ personId: 'p1', displayName: 'İrem B.', isSponsor: false }])
    const game = { sessionId: 's', remainingAfter: 1, questions: [] }
    api.startGame.mockResolvedValue(game)
    const { onStart } = setup()
    fireEvent.click(screen.getByText('Head of Entertainment'))
    fireEvent.click(await screen.findByText('İrem B.'))
    expect(await screen.findByText('Kalan hakkın: 2')).toBeTruthy()
    fireEvent.click(screen.getByText('Başla'))
    await waitFor(() => expect(onStart).toHaveBeenCalledOnce())
    expect(api.startGame.mock.calls[0][0]).toMatchObject({ role: 'Head of Entertainment', personId: 'p1', fullName: null })
    expect(onStart.mock.calls[0][0]).toBe(game)
  })

  it('normal role shows name input and warning', () => {
    setup()
    fireEvent.click(screen.getByText('Delege'))
    expect(screen.getByPlaceholderText('Ad Soyad')).toBeTruthy()
    expect(
      screen.getByText('Gerçek adını ve soyadını yaz — sertifikana ve skor tablosuna bu yazılacak.'),
    ).toBeTruthy()
  })

  it('invalid name shows error and does not call startGame', () => {
    setup()
    fireEvent.click(screen.getByText('Delege'))
    fireEvent.change(screen.getByPlaceholderText('Ad Soyad'), { target: { value: 'Deniz' } })
    fireEvent.click(screen.getByText('Devam'))
    expect(screen.getByText('Adını ve soyadını yaz')).toBeTruthy()
    expect(api.startGame).not.toHaveBeenCalled()
    expect(api.getRemainingPlays).not.toHaveBeenCalled()
  })

  it('LIMIT_REACHED renders the limit screen', async () => {
    api.startGame.mockRejectedValue(new GameError('LIMIT_REACHED'))
    setup()
    fireEvent.click(screen.getByText('Delege'))
    fireEvent.change(screen.getByPlaceholderText('Ad Soyad'), { target: { value: 'Deniz Kaya' } })
    fireEvent.click(screen.getByText('Devam'))
    fireEvent.click(await screen.findByText('Başla'))
    expect(await screen.findByText('Hakların bitti! Skor tablosuna göz at.')).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe('/eral/skorlar')
  })

  it('zero remaining goes straight to the limit screen', async () => {
    api.getRemainingPlays.mockResolvedValue(0)
    setup()
    fireEvent.click(screen.getByText('Delege'))
    fireEvent.change(screen.getByPlaceholderText('Ad Soyad'), { target: { value: 'Deniz Kaya' } })
    fireEvent.click(screen.getByText('Devam'))
    expect(await screen.findByText('Hakların bitti! Skor tablosuna göz at.')).toBeTruthy()
  })

  it('UNKNOWN_PERSON shows the pick-from-list message', async () => {
    api.startGame.mockRejectedValue(new GameError('UNKNOWN_PERSON'))
    setup()
    fireEvent.click(screen.getByText('Delege'))
    fireEvent.change(screen.getByPlaceholderText('Ad Soyad'), { target: { value: 'İrem Bozdoğan' } })
    fireEvent.click(screen.getByText('Devam'))
    fireEvent.click(await screen.findByText('Başla'))
    expect(await screen.findByText('Bu isim listede var — rolünü seçip listeden kendini bul.')).toBeTruthy()
  })
})
