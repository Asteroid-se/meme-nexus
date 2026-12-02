import { useCallback, useEffect, useRef, useState } from 'react'
import type { EventInfo } from '../lib/api'
import { DEMO_DURATION, DemoScene } from './DemoScene'
import { introSeenKey } from '../lib/intro'
import { Signature } from '../components/Signature'

const PAGE_MS = 5000
const PAGES = 3

type Props = { event: EventInfo; canSkip: boolean; onDone: () => void }

export function StoryIntro({ event, canSkip, onDone }: Props) {
  const [page, setPage] = useState(0)
  const done = useRef(false)

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    try { localStorage.setItem(introSeenKey(event.slug), '1') } catch { /* gizli sekme */ }
    onDone()
  }, [event.slug, onDone])

  const next = useCallback(() => {
    if (page >= PAGES - 1) finish()
    else setPage(page + 1)
  }, [page, finish])

  const back = () => setPage((p) => Math.max(0, p - 1))

  // Metin sayfaları 5 sn sonra kendiliğinden ilerler; demo kendi bitişinde ilerler
  useEffect(() => {
    if (page >= PAGES - 1) return
    const t = setTimeout(next, PAGE_MS)
    return () => clearTimeout(t)
  }, [page, next])

  const duration = page === PAGES - 1 ? DEMO_DURATION : PAGE_MS

  return (
    <div className="story">
      <div className="story-bars">
        {Array.from({ length: PAGES }, (_, i) => (
          <div className="story-bar" key={i}>
            <div
              key={`${i}-${page}`}
              style={
                i < page
                  ? { width: '100%' }
                  : i === page
                    ? { width: '100%', animation: `story-fill ${duration}ms linear both` }
                    : { width: 0 }
              }
            />
          </div>
        ))}
      </div>
      <style>{'@keyframes story-fill { from { width: 0 } to { width: 100% } }'}</style>

      {canSkip ? (
        <button className="btn btn-ghost story-skip" onClick={finish}>
          Atla
        </button>
      ) : null}

      <div className="story-body">
        <button className="story-tap left" aria-label="Geri" onClick={back} />
        <button className="story-tap right" aria-label="İleri" onClick={next} />

        {page === 0 && (
          <div key="p0" className="pop-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            {event.logoUrl ? <img className="story-logo" src={event.logoUrl} alt={event.name} /> : null}
            <h1 className="title" style={{ fontSize: '2rem' }}>
              {event.hostNamePossessive} Meme Yarışmasına Hoş Geldin!
            </h1>
            <p className="muted" style={{ margin: 0 }}>{event.name}</p>
          </div>
        )}

        {page === 1 && (
          <div key="p1" className="pop-in" style={{ width: '100%' }}>
            <h2 className="title" style={{ marginBottom: 16 }}>Kurallar</h2>
            <ul className="rules">
              <li>10 soru</li>
              <li>Her soru 10 saniye</li>
              <li>2 joker: Doge'un Yardımı ve Reddit Halkı</li>
              <li>En fazla {event.playLimit} kere oynayabilirsin</li>
              <li>Gerçek adını yaz, sertifikana o yazılacak</li>
            </ul>
          </div>
        )}

        {page === 2 && <DemoScene key="p2" onFinish={finish} />}
      </div>
      <Signature sponsorName={event.sponsorName} />
    </div>
  )
}
