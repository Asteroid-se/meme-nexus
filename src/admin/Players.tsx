import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

type Ev = { id: string; slug: string; name: string; play_limit: number }
type Session = { role: string; score: number | null; certificate_no: number | null; finished_at: string | null }
type Player = {
  id: string
  full_name: string
  bonus_plays: number
  game_sessions: Session[]
}

async function fetchPlayers(eventId: string) {
  const { data, error } = await supabase
    .from('players')
    .select('id,full_name,bonus_plays,game_sessions(role,score,certificate_no,finished_at)')
    .eq('event_id', eventId)
    .order('full_name')
  return { players: (data as Player[]) ?? [], error: error?.message ?? null }
}

export function Players() {
  const [events, setEvents] = useState<Ev[]>([])
  const [eventId, setEventId] = useState<string>('')
  const [players, setPlayers] = useState<Player[]>([])
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('events')
      .select('id,slug,name,play_limit')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        const list = (data as Ev[]) ?? []
        setEvents(list)
        if (list[0]) setEventId((cur) => cur || list[0].id)
      })
  }, [])

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchPlayers>>) => {
    if (r.error) setMsg('Oyuncular yüklenemedi: ' + r.error)
    setPlayers(r.players)
  }, [])
  const load = useCallback(async () => {
    if (eventId) apply(await fetchPlayers(eventId))
  }, [eventId, apply])

  useEffect(() => {
    if (!eventId) return
    let alive = true
    void fetchPlayers(eventId).then((r) => alive && apply(r))
    return () => {
      alive = false
    }
  }, [eventId, apply])

  const ev = events.find((e) => e.id === eventId)

  async function bonus(p: Player) {
    const { error } = await supabase.from('players').update({ bonus_plays: p.bonus_plays + 1 }).eq('id', p.id)
    setMsg(error ? 'Hak verilemedi: ' + error.message : `${p.full_name}: +1 hak verildi.`)
    await load()
  }

  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase('tr')
    if (!t) return players
    const asNo = Number(t.replace(/^no\.?\s*/, ''))
    return players.filter(
      (p) =>
        p.full_name.toLocaleLowerCase('tr').includes(t) ||
        (Number.isFinite(asNo) && p.game_sessions.some((s) => s.certificate_no === asNo)),
    )
  }, [players, q])

  return (
    <section>
      <h2>Oyuncular</h2>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <select className="input" style={{ maxWidth: 280 }} value={eventId} onChange={(e) => setEventId(e.target.value)}>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          placeholder="İsim ya da sertifika no ara…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="btn btn-ghost" onClick={() => void load()}>
          Yenile
        </button>
      </div>
      {msg ? <p className="error-text">{msg}</p> : null}
      <p className="muted">
        {players.length} oyuncu · {players.reduce((a, p) => a + p.game_sessions.length, 0)} oyun
      </p>
      <table>
        <thead>
          <tr>
            <th>Ad Soyad</th>
            <th>Rol(ler)</th>
            <th>Oyun</th>
            <th>En iyi</th>
            <th>Sertifika no</th>
            <th>Hak</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => {
            const fin = p.game_sessions.filter((s) => s.finished_at)
            const best = fin.length ? Math.max(...fin.map((s) => s.score ?? 0)) : null
            const limit = (ev?.play_limit ?? 0) + p.bonus_plays
            return (
              <tr key={p.id}>
                <td>{p.full_name}</td>
                <td>{[...new Set(p.game_sessions.map((s) => s.role))].join(', ')}</td>
                <td>
                  {p.game_sessions.length} ({fin.length} bitti)
                </td>
                <td>{best === null ? '–' : `${best}/10`}</td>
                <td>
                  {fin
                    .map((s) => s.certificate_no)
                    .filter((n): n is number => n !== null)
                    .sort((a, b) => a - b)
                    .map((n) => String(n).padStart(4, '0'))
                    .join(', ')}
                </td>
                <td>
                  {p.game_sessions.length}/{limit}
                  {p.bonus_plays ? ` (+${p.bonus_plays})` : ''}
                </td>
                <td>
                  <button className="btn btn-ghost" style={{ minHeight: 36, padding: '4px 10px' }} onClick={() => void bonus(p)}>
                    +1 hak ver
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
