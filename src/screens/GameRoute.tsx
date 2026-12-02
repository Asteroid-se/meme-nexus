import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GameError, getEvent, type EventInfo, type FinishResult, type StartedGame } from '../lib/api'
import { hasSeenIntro } from '../lib/intro'
import { EventTheme } from '../theme/EventTheme'
import { Signature } from '../components/Signature'
import { StoryIntro } from './StoryIntro'
import { Entry } from './Entry'
import { Quiz } from './Quiz'
import { Result } from './Result'

type Load = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error' } | { kind: 'ok'; event: EventInfo }
type Phase =
  | { kind: 'intro' }
  | { kind: 'entry' }
  | { kind: 'quiz'; game: StartedGame }
  | { kind: 'result'; result: FinishResult }

export function GameRoute() {
  const { slug = '' } = useParams()
  return <GameForSlug key={slug} slug={slug} />
}

function GameForSlug({ slug }: { slug: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    getEvent(slug)
      .then((event) => alive && setLoad({ kind: 'ok', event }))
      .catch((e) => {
        if (!alive) return
        setLoad(e instanceof GameError && e.code === 'UNKNOWN_EVENT' ? { kind: 'missing' } : { kind: 'error' })
      })
    return () => {
      alive = false
    }
  }, [slug, attempt])

  const toEntry = useCallback(() => setPhase({ kind: 'entry' }), [])
  const onFinish = useCallback((result: FinishResult) => setPhase({ kind: 'result', result }), [])

  if (load.kind === 'loading') return <div className="screen center muted">Yükleniyor…</div>
  if (load.kind === 'missing')
    return (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <h1 className="title">Böyle bir etkinlik yok.</h1>
        <Signature />
      </div>
    )
  if (load.kind === 'error')
    return (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <p className="subtitle">Bağlantı sorunu — internetini kontrol et.</p>
        <button
          className="btn btn-primary"
          onClick={() => {
            setLoad({ kind: 'loading' })
            setAttempt((a) => a + 1)
          }}
        >
          Tekrar dene
        </button>
        <Signature />
      </div>
    )

  const event = load.event
  return (
    <EventTheme primaryColor={event.primaryColor}>
      {phase.kind === 'intro' && <StoryIntro event={event} canSkip={hasSeenIntro(event.slug)} onDone={toEntry} />}
      {phase.kind === 'entry' && (
        <>
          <Entry event={event} onStart={(game) => setPhase({ kind: 'quiz', game })} />
          <div className="center" style={{ paddingBottom: 80 }}>
            <Link to={`/${event.slug}/skorlar`}>Skor tablosu</Link>
          </div>
        </>
      )}
      {phase.kind === 'quiz' && <Quiz key={phase.game.sessionId} game={phase.game} event={event} onFinish={onFinish} />}
      {phase.kind === 'result' && <Result event={event} result={phase.result} onPlayAgain={toEntry} />}
    </EventTheme>
  )
}
