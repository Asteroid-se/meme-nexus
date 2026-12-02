import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  finishGame,
  markShown,
  submitAnswer,
  useJoker as requestJoker,
  type AnswerResult,
  type EventInfo,
  type FinishResult,
  type StartedGame,
} from '../lib/api'
import { comboLevel } from '../lib/game'
import { Signature } from '../components/Signature'

const QUESTION_MS = 10_000
const REVEAL_MS = 1_000

type Props = { game: StartedGame; event: EventInfo; onFinish: (r: FinishResult) => void }
type Joker = 'fifty' | 'crowd'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function Quiz({ game, event, onFinish }: Props) {
  const total = game.questions.length
  const [idx, setIdx] = useState(0)
  const [img, setImg] = useState<'loading' | 'ok' | 'fail'>('loading')
  const [startAt, setStartAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [picked, setPicked] = useState<number | null>(null)
  const [locked, setLocked] = useState(false)
  const [reveal, setReveal] = useState<AnswerResult | null>(null)
  const [removed, setRemoved] = useState<number[]>([])
  const [percents, setPercents] = useState<number[] | null>(null)
  const [used, setUsed] = useState<Record<Joker, boolean>>({ fifty: false, crowd: false })
  const [streak, setStreak] = useState(0)
  const [finishing, setFinishing] = useState<'no' | 'busy' | 'error'>('no')

  // Senkron kilitler: çift dokunma / zamanlayıcı yarışında yalnız ilk gönderim geçer
  const idxRef = useRef(0)
  const lockRef = useRef(false)
  const shownRef = useRef<number | null>(null)
  const startRef = useRef<number | null>(null)
  const jokerBusy = useRef(false)
  const finishRef = useRef(false)

  const q = game.questions[idx]

  const sounds = useMemo(() => {
    if (typeof Audio === 'undefined') return null
    return { ding: new Audio('/sfx/ding.ogg'), boom: new Audio('/sfx/vine-boom.mp3') }
  }, [])
  const play = useCallback((s: HTMLAudioElement | undefined) => {
    if (!s) return
    try {
      s.currentTime = 0
      void s.play()?.catch(() => {})
    } catch {
      /* ses yoksa sorun değil */
    }
  }, [])

  // Tüm görselleri baştan yükle
  useEffect(() => {
    for (const qq of game.questions) {
      const im = new Image()
      im.src = qq.imageUrl
    }
  }, [game])

  // Sayfa yenilenirse oyun kaybolur; kullanıcıyı uyar
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (!finishRef.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [])

  const finish = useCallback(async () => {
    if (finishRef.current) return
    finishRef.current = true
    setFinishing('busy')
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await finishGame(game.sessionId)
        onFinish(r)
        return
      } catch {
        await sleep(600)
      }
    }
    finishRef.current = false
    setFinishing('error')
  }, [game.sessionId, onFinish])

  const goNext = useCallback(() => {
    const i = idxRef.current
    if (i >= total - 1) {
      void finish()
      return
    }
    idxRef.current = i + 1
    lockRef.current = false
    startRef.current = null
    setIdx(i + 1)
    setImg('loading')
    setStartAt(null)
    setPicked(null)
    setLocked(false)
    setReveal(null)
    setRemoved([])
    setPercents(null)
  }, [finish, total])

  const answer = useCallback(
    async (choice: number | null) => {
      if (lockRef.current || startRef.current === null) return
      lockRef.current = true
      const no = game.questions[idxRef.current].no
      setPicked(choice)
      setLocked(true)

      let res: AnswerResult | null = null
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        try {
          res = await submitAnswer(game.sessionId, no, choice)
        } catch {
          await sleep(400)
        }
      }
      const r = res ?? { isCorrect: false, correctIndex: -1 }
      setReveal(r)
      play(r.isCorrect ? sounds?.ding : sounds?.boom)
      setStreak((s) => (r.isCorrect ? s + 1 : 0))
      setTimeout(goNext, REVEAL_MS)
    },
    [game, goNext, play, sounds],
  )

  // Görsel yüklendiğinde (ya da yüklenemediğinde) sunucuya bildir, sonra süreyi başlat
  const onImage = (ok: boolean) => {
    if (shownRef.current === q.no) return
    shownRef.current = q.no
    setImg(ok ? 'ok' : 'fail')
    const forIdx = idx
    void markShown(game.sessionId, q.no)
      .catch(() => {})
      .then(() => {
        if (idxRef.current !== forIdx) return
        const t = Date.now()
        startRef.current = t
        setStartAt(t)
        setNow(t)
      })
  }

  // Geri sayım
  useEffect(() => {
    if (startAt === null || locked) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t - startAt >= QUESTION_MS) void answer(null)
    }, 100)
    return () => clearInterval(id)
  }, [startAt, locked, answer])

  async function joker(kind: Joker) {
    if (used[kind] || jokerBusy.current || lockRef.current || startRef.current === null) return
    jokerBusy.current = true
    const no = q.no
    try {
      const r = await requestJoker(game.sessionId, no, kind)
      setUsed((u) => ({ ...u, [kind]: true }))
      if (idxRef.current !== idx) return
      if ('removed' in r) setRemoved((rm) => [...rm, ...r.removed])
      else setPercents(r.percents)
    } catch (e) {
      if (e instanceof Error && /JOKER_USED/.test(e.message)) setUsed((u) => ({ ...u, [kind]: true }))
    } finally {
      jokerBusy.current = false
    }
  }

  const remaining = startAt === null ? QUESTION_MS : Math.max(0, QUESTION_MS - (now - startAt))
  const level = comboLevel(streak)
  const canAct = startAt !== null && !locked

  if (finishing !== 'no') {
    return (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        {finishing === 'busy' ? (
          <p className="subtitle">Sonuçlar hesaplanıyor…</p>
        ) : (
          <>
            <p className="subtitle">Bağlantı sorunu — sonuç kaydedilemedi.</p>
            <button className="btn btn-primary" onClick={() => void finish()}>
              Tekrar dene
            </button>
          </>
        )}
        <Signature sponsorName={event.sponsorName} />
      </div>
    )
  }

  return (
    <div className="screen">
      <div className="quiz-head">
        <span>
          Soru {idx + 1} / {total}
        </span>
        <span data-testid="combo" className={`combo combo-${level}`}>
          {level >= 1 ? (
            <>
              <span className="combo-flame" aria-hidden>
                🔥
              </span>
              x{streak}
            </>
          ) : null}
        </span>
        <span style={{ color: remaining <= 3000 && startAt !== null ? 'var(--event-primary)' : undefined }}>
          {Math.ceil(remaining / 1000)} sn
        </span>
      </div>
      <div className="timer-track">
        <div className="timer-fill" style={{ width: `${(remaining / QUESTION_MS) * 100}%` }} />
      </div>

      <div className="meme-slot">
        {img === 'fail' ? <span className="meme-fail">görsel yüklenemedi</span> : null}
        <img
          key={q.no}
          src={q.imageUrl}
          alt="Meme"
          style={img === 'fail' ? { display: 'none' } : img === 'loading' ? { opacity: 0 } : undefined}
          onLoad={() => onImage(true)}
          onError={() => onImage(false)}
        />
        {img === 'loading' ? <span className="muted" style={{ position: 'absolute' }}>Yükleniyor…</span> : null}
      </div>

      <div className="options">
        {q.options.map((o, i) => {
          let cls = 'opt'
          if (removed.includes(i)) cls += ' opt-hidden'
          else if (reveal && i === reveal.correctIndex) cls += ' opt-correct'
          else if (reveal && i === picked) cls += ' opt-wrong'
          return (
            <button key={i} className={cls} disabled={!canAct || removed.includes(i)} onClick={() => void answer(i)}>
              {o}
              {percents && !removed.includes(i) ? (
                <>
                  <span className="opt-pct">%{percents[i]}</span>
                  <span className="opt-bar" style={{ width: `${percents[i]}%` }} />
                </>
              ) : null}
            </button>
          )
        })}
      </div>

      <div className="jokers">
        <button
          className={'btn joker' + (used.fifty ? ' used' : '')}
          aria-disabled={used.fifty || !canAct}
          onClick={() => void joker('fifty')}
        >
          Doge'un Yardımı
        </button>
        <button
          className={'btn joker' + (used.crowd ? ' used' : '')}
          aria-disabled={used.crowd || !canAct}
          onClick={() => void joker('crowd')}
        >
          Reddit Halkı
        </button>
      </div>

      <Signature sponsorName={event.sponsorName} />
    </div>
  )
}
