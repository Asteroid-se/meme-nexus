import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Cb = (event: string, session: unknown) => void
const h = vi.hoisted(() => ({
  listeners: [] as ((event: string, session: unknown) => void)[],
  rpc: vi.fn(),
  getSession: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: h.rpc,
    auth: {
      getSession: h.getSession,
      onAuthStateChange: (cb: Cb) => {
        h.listeners.push(cb)
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: vi.fn(),
    },
  },
}))
vi.mock('./Memes', () => ({ Memes: () => <p>MEMES</p> }))
vi.mock('./Players', () => ({ Players: () => <p>PLAYERS</p> }))
vi.mock('./Login', () => ({ Login: () => <p>LOGIN</p> }))

import AdminApp from './AdminApp'

const session = (id = 'u1') => ({ user: { id, email: `${id}@x.com` }, access_token: 't' })
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(1) })

describe('AdminApp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] })
    h.listeners.length = 0
    h.rpc.mockReset().mockResolvedValue({ data: true, error: null })
    h.getSession.mockReset().mockResolvedValue({ data: { session: session() } })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const renderApp = () =>
    render(
      <MemoryRouter initialEntries={['/admin/memeler']}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </MemoryRouter>,
    )

  it('shows the panel for an admin', async () => {
    renderApp()
    await flush()
    expect(screen.getByText('MEMES')).toBeTruthy()
    expect(h.rpc).toHaveBeenCalledTimes(1)
  })

  it('same-user auth events (tab refocus) do not re-check or unmount the panel', async () => {
    renderApp()
    await flush()
    h.listeners.forEach((cb) => cb('SIGNED_IN', session()))
    h.listeners.forEach((cb) => cb('TOKEN_REFRESHED', session()))
    await flush()
    expect(screen.getByText('MEMES')).toBeTruthy()
    expect(screen.queryByText(/Yetki kontrol/)).toBeNull()
    expect(h.rpc).toHaveBeenCalledTimes(1)
  })

  it('a different user is re-checked', async () => {
    renderApp()
    await flush()
    h.rpc.mockResolvedValue({ data: false, error: null })
    h.listeners.forEach((cb) => cb('SIGNED_IN', session('u2')))
    await flush()
    expect(h.rpc).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Yetkin yok.')).toBeTruthy()
  })

  it('signing out shows the login', async () => {
    renderApp()
    await flush()
    h.listeners.forEach((cb) => cb('SIGNED_OUT', null))
    await flush()
    expect(screen.getByText('LOGIN')).toBeTruthy()
  })

  it('a hung admin check times out with a retry button instead of spinning forever', async () => {
    h.rpc.mockReturnValueOnce(new Promise(() => {}))
    renderApp()
    await flush()
    expect(screen.getByText(/Yetki kontrol/)).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(10_500) })
    const retry = screen.getByText('Tekrar dene')
    await act(async () => { retry.click(); await vi.advanceTimersByTimeAsync(1) })
    expect(screen.getByText('MEMES')).toBeTruthy()
  })

  it('a hung getSession also times out', async () => {
    h.getSession.mockReturnValueOnce(new Promise(() => {}))
    renderApp()
    await act(async () => { await vi.advanceTimersByTimeAsync(10_500) })
    expect(screen.getByText('Tekrar dene')).toBeTruthy()
  })
})
