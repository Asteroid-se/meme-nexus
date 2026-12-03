import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GameError, getEvent, getLeaderboard, type EventInfo, type LeaderboardRow } from '../lib/api'
import { EventTheme } from '../theme/EventTheme'
import { Signature } from '../components/Signature'

const REFRESH_MS = 15_000

export function Leaderboard() {
  const { slug = '' } = useParams()
  const [event, setEvent] = useState<EventInfo | null>(null)
  const [missing, setMissing] = useState(false)
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null)
  const [stale, setStale] = useState(false)

  useEffect(() => {
    let alive = true
    getEvent(slug)
      .then((e) => alive && setEvent(e))
      .catch((e) => alive && e instanceof GameError && e.code === 'UNKNOWN_EVENT' && setMissing(true))
    return () => {
      alive = false
    }
  }, [slug])

  useEffect(() => {
    let alive = true
    const load = () =>
      getLeaderboard(slug, 50)
        .then((r) => {
          if (!alive) return
          setRows(r)
          setStale(false)
        })
        .catch(() => alive && setStale(true))
    void load()
    const id = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [slug])

  if (missing)
    return (
      <div className="screen center">
        <h1 className="title">Böyle bir etkinlik yok.</h1>
      </div>
    )

  return (
    <EventTheme primaryColor={event?.primaryColor}>
      <div className="screen">
        <h1 className="title">Skor Tablosu</h1>
        {event ? <p className="muted" style={{ margin: 0 }}>{event.name}</p> : null}
        {stale ? <p className="warn-text">Bağlantı sorunu — liste güncellenemedi.</p> : null}
        {rows === null ? (
          <p className="muted">Yükleniyor…</p>
        ) : rows.length === 0 ? (
          <p className="muted">Henüz kimse oynamadı. İlk sen ol!</p>
        ) : (
          <ol className="lb">
            {rows.map((r, i) => (
              <li key={`${r.rank}-${r.displayName}-${i}`} className={r.rank <= 3 ? 'top' : undefined}>
                <span className="rank">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span>
                <span>
                  <span className={event?.sponsorName === r.displayName ? 'gold-shine' : undefined} style={{ fontWeight: 800 }}>
                    {r.displayName}
                  </span>
                  <br />
                  <span className="role">{r.role}</span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <span className="score">{r.score}/10</span>
                  <br />
                  <span className="role">{(r.totalMs / 1000).toFixed(1)} sn</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        <Link className="btn btn-primary" to={`/${slug}`}>
          Oyna
        </Link>
        <Signature sponsorName={event?.sponsorName} />
      </div>
    </EventTheme>
  )
}
