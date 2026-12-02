import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import confetti from 'canvas-confetti'
import type { EventInfo, FinishResult } from '../lib/api'
import { certBand, prescriptionHours } from '../lib/game'
import { DOCUMENT, drawCertificate, STORY } from '../canvas/certificate'
import { drawPrescription, PRESCRIPTION_H, PRESCRIPTION_W } from '../canvas/prescription'
import { formatDateTr, loadCanvasFonts, loadImage, padNo } from '../canvas/draw'
import { canvasToBlob, shareOrDownload } from '../canvas/export'
import { Signature } from '../components/Signature'

type Props = { event: EventInfo; result: FinishResult; onPlayAgain: () => void }

type Files = { story: File; doc: File; rx: File; rxUrl: string }

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, ctx: c.getContext('2d') }
}

async function toFile(c: HTMLCanvasElement, name: string) {
  return new File([await canvasToBlob(c)], name, { type: 'image/png' })
}

export function Result({ event, result, onPlayAgain }: Props) {
  const { score } = result
  const hours = prescriptionHours(score)
  const band = certBand(score, event.certBands)
  const [files, setFiles] = useState<Files | null>(null)
  const [renderError, setRenderError] = useState(false)

  // 10/10 → konfeti
  useEffect(() => {
    if (score !== 10) return
    const colors = [event.primaryColor, '#E8590C', '#C9A227']
    try {
      void confetti({ particleCount: 180, spread: 100, origin: { y: 0.6 }, colors })
      const t = setTimeout(() => void confetti({ particleCount: 120, spread: 120, origin: { y: 0.4 }, colors }), 700)
      return () => clearTimeout(t)
    } catch {
      return
    }
  }, [score, event.primaryColor])

  // 0/10 → WASTED
  useEffect(() => {
    if (score !== 0) return
    document.body.classList.add('wasted-effect')
    return () => document.body.classList.remove('wasted-effect')
  }, [score])

  // Sertifika ve reçete görsellerini önceden hazırla (paylaşım dokunuşta anında açılsın)
  useEffect(() => {
    let cancelled = false
    let url: string | null = null
    ;(async () => {
      await loadCanvasFonts()
      const [bug, nova, logo, bandImg] = await Promise.all([
        loadImage('/img/doktor-bocek.png'),
        loadImage('/brand/nova-edge-asteroid.svg').catch(() => null),
        event.logoUrl ? loadImage(event.logoUrl).catch(() => null) : Promise.resolve(null),
        loadImage(band.image).catch(() => null),
      ])
      const date = formatDateTr()
      const base = {
        event,
        logo,
        nova,
        bandImage: bandImg,
        title: band.title,
        fullName: result.fullName,
        role: result.role,
        score,
        certificateNo: result.certificateNo,
        date,
      }
      const story = makeCanvas(STORY.w, STORY.h)
      const doc = makeCanvas(DOCUMENT.w, DOCUMENT.h)
      const rx = makeCanvas(PRESCRIPTION_W, PRESCRIPTION_H)
      if (!story.ctx || !doc.ctx || !rx.ctx) throw new Error('canvas yok')
      drawCertificate(story.ctx, { ...base, format: 'story' })
      drawCertificate(doc.ctx, { ...base, format: 'document' })
      drawPrescription(rx.ctx, { fullName: result.fullName, hours, date, bug, nova })
      const no = padNo(result.certificateNo)
      const [fs, fd, fr] = await Promise.all([
        toFile(story.c, `meme-sertifika-hikaye-${no}.png`),
        toFile(doc.c, `meme-sertifika-${no}.png`),
        toFile(rx.c, `meme-recete-${no}.png`),
      ])
      url = URL.createObjectURL(fr)
      if (!cancelled) setFiles({ story: fs, doc: fd, rx: fr, rxUrl: url })
    })().catch(() => {
      if (!cancelled) setRenderError(true)
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [event, band.image, band.title, result.fullName, result.role, result.certificateNo, score, hours])

  const ready = files !== null
  const share = (f: File | undefined) => {
    if (f) void shareOrDownload(f)
  }

  return (
    <div className="screen center">
      {score === 0 ? <div className="wasted-banner">WASTED</div> : null}
      <p className="muted" style={{ margin: 0 }}>{result.fullName}</p>
      <div className="score-big">{score}/10</div>
      <p className={'subtitle' + (score === 10 ? ' gold-shine' : '')} style={{ color: score === 10 ? undefined : 'var(--event-primary)' }}>
        {band.title}
      </p>

      {score === 10 ? <img src="/img/gigachad.png" alt="Gigachad" style={{ maxWidth: 220, margin: '0 auto' }} /> : null}

      {score === 0 ? (
        <iframe
          title="Sürpriz"
          src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1"
          allow="autoplay; encrypted-media"
          style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: 16 }}
        />
      ) : null}

      <p className="subtitle">Doktorun tavsiyesi: {hours} saat sosyal medya</p>
      {files ? <img className="preview" src={files.rxUrl} alt="Reçete" /> : null}

      <div className="btn-stack">
        <button className="btn btn-primary btn-block" disabled={!ready} onClick={() => share(files?.story)}>
          Hikayede paylaş
        </button>
        <button className="btn btn-block" disabled={!ready} onClick={() => share(files?.doc)}>
          Belge olarak indir
        </button>
        <button className="btn btn-orange btn-block" disabled={!ready} onClick={() => share(files?.rx)}>
          Reçeteyi paylaş
        </button>
        {!ready && !renderError ? <p className="muted" style={{ margin: 0 }}>Sertifikan hazırlanıyor…</p> : null}
        {renderError ? <p className="error-text">Sertifika oluşturulamadı, sayfayı yenilemeden tekrar dene.</p> : null}
      </div>

      <p className="subtitle" style={{ marginTop: 8 }}>
        Skor tablosunda {result.rank}. sıradasın
      </p>
      <Link className="btn btn-ghost" to={`/${event.slug}/skorlar`}>
        Skor tablosunu gör
      </Link>

      {result.remaining > 0 ? (
        <>
          <p style={{ margin: 0 }}>Kalan hakkın: {result.remaining}</p>
          <button className="btn btn-ghost" onClick={onPlayAgain}>
            Tekrar oyna
          </button>
        </>
      ) : (
        <p style={{ margin: 0 }}>Hakların bitti, teşekkürler!</p>
      )}

      {event.rewardText ? <p className="subtitle" style={{ color: 'var(--orange)' }}>{event.rewardText}</p> : null}

      <Signature sponsorName={event.sponsorName} />
    </div>
  )
}
