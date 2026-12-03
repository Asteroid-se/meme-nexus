import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { GameRoute } from './screens/GameRoute'
import { Leaderboard } from './screens/Leaderboard'

const AdminApp = lazy(() => import('./admin/AdminApp'))

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/eral" replace />} />
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<div className="screen">Yükleniyor…</div>}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route path="/:slug" element={<GameRoute />} />
      <Route path="/:slug/skorlar" element={<Leaderboard />} />
    </Routes>
  )
}
