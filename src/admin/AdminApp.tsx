import { useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Login } from './Login'
import { Memes } from './Memes'
import { Players } from './Players'

type Auth =
  | { kind: 'loading' }
  | { kind: 'out' }
  | { kind: 'stuck' }
  | { kind: 'in'; session: Session; admin: boolean | null }

const CHECK_TIMEOUT_MS = 10_000

/** Söz verilen sürede cevap gelmezse reddeder (asılı kalan auth kilidine karşı). */
function withTimeout<T>(p: PromiseLike<T>, ms = CHECK_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e: unknown) => {
        clearTimeout(t)
        reject(e instanceof Error ? e : new Error(String(e)))
      },
    )
  })
}

export default function AdminApp() {
  const [auth, setAuth] = useState<Auth>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // Yetkisi kontrol edilmiş kullanıcı: sekmeye dönünce gelen SIGNED_IN / TOKEN_REFRESHED
  // olayları aynı kullanıcı içinse paneli baştan yüklemez.
  const checkedUser = useRef<string | null>(null)

  useEffect(() => {
    let alive = true
    const check = (session: Session) => {
      checkedUser.current = session.user.id
      setAuth({ kind: 'in', session, admin: null })
      withTimeout(supabase.rpc('is_admin')).then(
        ({ data, error }) => {
          if (alive) setAuth({ kind: 'in', session, admin: error ? false : data === true })
        },
        () => {
          checkedUser.current = null
          if (alive) setAuth({ kind: 'stuck' })
        },
      )
    }
    const apply = (session: Session | null) => {
      if (!alive) return
      if (!session) {
        checkedUser.current = null
        setAuth({ kind: 'out' })
        return
      }
      if (checkedUser.current === session.user.id) {
        // aynı kullanıcı: yalnız oturumu güncelle, yetkiyi yeniden sorma
        setAuth((a) => (a.kind === 'in' ? { ...a, session } : a))
        return
      }
      check(session)
    }
    withTimeout(supabase.auth.getSession()).then(
      ({ data }) => apply(data.session),
      () => alive && setAuth({ kind: 'stuck' }),
    )
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setTimeout(() => apply(session), 0)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [attempt])

  const retry = () => {
    checkedUser.current = null
    setAuth({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  const logout = () => void supabase.auth.signOut()

  if (auth.kind === 'loading') return <div className="admin">Yükleniyor…</div>
  if (auth.kind === 'out') return <Login />
  if (auth.kind === 'stuck')
    return (
      <div className="admin">
        <p>Sunucudan cevap gelmedi.</p>
        <button className="btn btn-primary" onClick={retry}>
          Tekrar dene
        </button>
      </div>
    )
  if (auth.admin === null) return <div className="admin">Yetki kontrol ediliyor…</div>
  if (!auth.admin)
    return (
      <div className="admin">
        <h1 className="title">Yetkin yok.</h1>
        <p className="muted">{auth.session.user.email}</p>
        <button className="btn" onClick={logout}>
          Çıkış
        </button>
      </div>
    )

  return (
    <div className="admin">
      <nav>
        <strong style={{ color: 'var(--event-primary)' }}>Meme Nexus · Yönetim</strong>
        <NavLink to="/admin/memeler">Memeler</NavLink>
        <NavLink to="/admin/oyuncular">Oyuncular</NavLink>
        <span style={{ flex: 1 }} />
        <span className="muted">{auth.session.user.email}</span>
        <button className="btn btn-ghost" onClick={logout}>
          Çıkış
        </button>
      </nav>
      <Routes>
        <Route index element={<Navigate to="memeler" replace />} />
        <Route path="memeler" element={<Memes />} />
        <Route path="oyuncular" element={<Players />} />
        <Route path="*" element={<Navigate to="memeler" replace />} />
      </Routes>
    </div>
  )
}
