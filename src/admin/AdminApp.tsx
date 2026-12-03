import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Login } from './Login'
import { Memes } from './Memes'
import { Players } from './Players'

type Auth = { kind: 'loading' } | { kind: 'out' } | { kind: 'in'; session: Session; admin: boolean | null }

export default function AdminApp() {
  const [auth, setAuth] = useState<Auth>({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    const apply = (session: Session | null) => {
      if (!alive) return
      if (!session) {
        setAuth({ kind: 'out' })
        return
      }
      setAuth({ kind: 'in', session, admin: null })
      supabase
        .rpc('is_admin')
        .then(({ data, error }) => {
          if (alive) setAuth({ kind: 'in', session, admin: error ? false : data === true })
        })
    }
    void supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setTimeout(() => apply(session), 0)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const logout = () => void supabase.auth.signOut()

  if (auth.kind === 'loading') return <div className="admin">Yükleniyor…</div>
  if (auth.kind === 'out') return <Login />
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
