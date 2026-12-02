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
const REVEAL_VIDEO_MAX_MS = 8_000

type Props = { game: StartedGame; event: EventInfo; onFinish: (r: FinishResult) => void }
type Joker = 'fifty' | 'crowd'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** play() tarayıcı izin vermezse false döner (jsdom'da da sessizce geçer). */
function tryPlay(v: HTMLVideoElement | null, onBlocked: () => void) {
  if (!v) return
  try {
    const p = v.play() as Promise<void> | undefined
    p?.catch((e: unknown) => {
      if (e instanceof Error && e.name === 'NotAllowedError') onBlocked()
    })
  } catch {
    /* oynatılamıyorsa error olayı zaten düşer */
  }
}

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
  const [videoFailed, setVideoFailed] = useState(false)
  const [needTap, setNeedTap] = useState(false)

  // Senkron kilitler: çift dokunma / zamanlayıcı yarışında yalnız ilk gönderim geçer
  const idxRef = useRef(0)
  const lockRef = useRef(false)
  const shownRef = useRef<number | null>(null)
  const startRef = useRef<number | null>(null)
  const jokerBusy = useRef(false)
  const finishRef = useRef(false)
  const advancedRef = useRef(-1)
  const nextRef = useRef<() => void>(() => {})
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const revealRef = useRef<HTMLVideoElement | null>(null)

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

  // Tüm görselleri baştan yükle; ilk 3 sorunun videolarını da
  useEffect(() => {
    game.questions.forEach((qq, i) => {
      const im = new Image()
      im.src = qq.imageUrl
      if (i < 3) preloadVideo(qq.videoUrl)
    })
  }, [game])

  // Sırası gelen sonraki videoyu önden yükle
  useEffect(() => {
    preloadVideo(game.questions[idx + 1]?.videoUrl ?? null)
  }, [game, idx])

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
    setVideoFailed(false)
    setNeedTap(false)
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
      const r: AnswerResult = res ?? { isCorrect: false, correctIndex: -1, revealUrl: null }
      // Bu soru için tek seferlik "sonrakine geç" (zamanlayıcı, klip sonu ya da dokunma)
      const forIdx = idxRef.current
      const next = () => {
        if (idxRef.current !== forIdx || advancedRef.current === forIdx) return
        advancedRef.current = forIdx
        goNext()
      }
      nextRef.current = next
      setReveal(r)
      play(r.isCorrect ? sounds?.ding : sounds?.boom)
      setStreak((s) => (r.isCorrect ? s + 1 : 0))
      setTimeout(next, r.revealUrl ? REVEAL_VIDEO_MAX_MS : REVEAL_MS)
    },
    [game, goNext, play, sounds],
  )

  // Görsel yüklendiğinde / kurulum klibi bittiğinde (ya da yüklenemediğinde)
  // sunucuya bildir, sonra süreyi başlat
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
  const isVideo = q.mediaType === 'video' && !!q.videoUrl && !videoFailed
  const prompt = q.prompt ?? (q.mediaType === 'video' ? 'Sırada ne geliyor?' : "Bu meme'in adı ne?")
  const revealUrl = reveal?.revealUrl ?? null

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

      <p className="quiz-prompt">{prompt}</p>

      <div className="meme-slot">
        {revealUrl ? (
          <video
            key={`r${q.no}`}
            data-testid="reveal-video"
            ref={(v) => {
              if (v && revealRef.current !== v) {
                revealRef.current = v
                tryPlay(v, () => {})
              }
            }}
            src={revealUrl}
            poster={q.imageUrl}
            playsInline
            preload="auto"
            onEnded={() => nextRef.current()}
            onError={() => nextRef.current()}
            onClick={() => nextRef.current()}
          />
        ) : isVideo ? (
          <>
            <video
              key={`v${q.no}`}
              data-testid="question-video"
              ref={(v) => {
                if (v && videoRef.current !== v) {
                  videoRef.current = v
                  tryPlay(v, () => setNeedTap(true))
                }
              }}
              src={q.videoUrl ?? undefined}
              poster={q.imageUrl}
              playsInline
              preload="auto"
              onPlaying={() => setNeedTap(false)}
              onEnded={() => onImage(true)}
              onError={() => {
                setVideoFailed(true)
                onImage(true)
              }}
            />
            {needTap ? (
              <button className="btn btn-primary video-tap" onClick={() => tryPlay(videoRef.current, () => {})}>
                ▶ Oynat
              </button>
            ) : null}
            {startAt !== null && !locked ? (
              <button className="btn btn-ghost video-replay" onClick={() => {
                const v = videoRef.current
                if (!v) return
                v.currentTime = 0
                tryPlay(v, () => {})
              }}>
                ↻ Tekrar izle
              </button>
            ) : null}
          </>
        ) : (
          <>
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
          </>
        )}
      </div>

      <div className={startAt === null && !locked ? 'options options-wait' : 'options'}>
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

const preloaded = new Set<string>()
function preloadVideo(url: string | null) {
  if (!url || preloaded.has(url) || typeof document === 'undefined') return
  preloaded.add(url)
  const l = document.createElement('link')
  l.rel = 'preload'
  l.as = 'video'
  l.href = url
  document.head.appendChild(l)
}
