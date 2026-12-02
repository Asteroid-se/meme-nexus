import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  GameError,
  getRemainingPlays,
  getRolePeople,
  startGame,
  type EventInfo,
  type Person,
  type Role,
  type StartedGame,
} from '../lib/api'
import { getDeviceId } from '../lib/device'
import { isValidFullName, titleCaseTr } from '../lib/text'
import { Signature } from '../components/Signature'

type Identity = { personId: string | null; fullName: string | null; display: string; isSponsor: boolean }

type Step =
  | { kind: 'role' }
  | { kind: 'people'; role: Role; people: Person[] | null }
  | { kind: 'name'; role: Role }
  | { kind: 'confirm'; role: Role; who: Identity; remaining: number }
  | { kind: 'limit' }

type Props = {
  event: EventInfo
  onStart: (g: StartedGame, player: { fullNameDisplay: string; role: string }) => void
}

function errorText(e: unknown): string {
  if (e instanceof GameError) {
    switch (e.code) {
      case 'UNKNOWN_PERSON':
        return 'Bu isim listede var — rolünü seçip listeden kendini bul.'
      case 'INVALID_NAME':
        return 'Adını ve soyadını yaz'
      case 'NOT_ENOUGH_MEMES':
        return 'Oyun henüz hazır değil, birazdan tekrar dene.'
      case 'NETWORK':
        return 'Bağlantı sorunu — internetini kontrol edip tekrar dene.'
    }
  }
  return 'Bir şeyler ters gitti, tekrar dene.'
}

export function Entry({ event, onStart }: Props) {
  const [step, setStep] = useState<Step>({ kind: 'role' })
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const roles = [...event.roles.filter((r) => r.isImportant), ...event.roles.filter((r) => !r.isImportant)]

  async function pickRole(role: Role) {
    setError(null)
    if (!role.isImportant) {
      setStep({ kind: 'name', role })
      return
    }
    setStep({ kind: 'people', role, people: null })
    try {
      const people = await getRolePeople(event.slug, role.name)
      setStep({ kind: 'people', role, people })
    } catch (e) {
      setError(errorText(e))
    }
  }

  async function goConfirm(role: Role, who: Identity) {
    setError(null)
    setBusy(true)
    try {
      const remaining = await getRemainingPlays({
        slug: event.slug,
        deviceId: getDeviceId(),
        personId: who.personId,
        fullName: who.fullName,
      })
      setStep(remaining <= 0 ? { kind: 'limit' } : { kind: 'confirm', role, who, remaining })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  function submitName(role: Role) {
    if (!isValidFullName(name)) {
      setError('Adını ve soyadını yaz')
      return
    }
    void goConfirm(role, { personId: null, fullName: name.trim(), display: titleCaseTr(name), isSponsor: false })
  }

  async function start(role: Role, who: Identity) {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      const g = await startGame({
        slug: event.slug,
        role: role.name,
        personId: who.personId,
        fullName: who.fullName,
        deviceId: getDeviceId(),
      })
      onStart(g, { fullNameDisplay: who.display, role: role.name })
    } catch (e) {
      if (e instanceof GameError && e.code === 'LIMIT_REACHED') setStep({ kind: 'limit' })
      else setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const back = () => {
    setError(null)
    setStep({ kind: 'role' })
  }

  return (
    <div className="screen">
      {step.kind === 'role' && (
        <>
          <h1 className="title">Rolün ne?</h1>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {roles.map((r) => (
              <button
                key={r.name}
                className={'row' + (r.isImportant ? ' row-important' : '')}
                onClick={() => void pickRole(r)}
              >
                {r.name}
              </button>
            ))}
          </div>
        </>
      )}

      {step.kind === 'people' && (
        <>
          <button className="btn btn-ghost" onClick={back} style={{ alignSelf: 'flex-start' }}>
            ← Geri
          </button>
          <h1 className="title">{step.role.name}</h1>
          <p className="muted" style={{ margin: 0 }}>Listeden kendini seç.</p>
          {step.people === null && !error ? <p className="muted">Yükleniyor…</p> : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(step.people ?? []).map((p) => (
              <button
                key={p.personId}
                className="row"
                disabled={busy}
                onClick={() =>
                  void goConfirm(step.role, {
                    personId: p.personId,
                    fullName: null,
                    display: p.displayName,
                    isSponsor: p.isSponsor,
                  })
                }
              >
                <span className={p.isSponsor ? 'gold-shine' : undefined}>{p.displayName}</span>
                {p.isSponsor ? <span className="muted" style={{ fontSize: '.8rem' }}>Sponsor</span> : null}
              </button>
            ))}
          </div>
        </>
      )}

      {step.kind === 'name' && (
        <>
          <button className="btn btn-ghost" onClick={back} style={{ alignSelf: 'flex-start' }}>
            ← Geri
          </button>
          <h1 className="title">{step.role.name}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitName(step.role)
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <input
              className="input"
              placeholder="Ad Soyad"
              autoComplete="name"
              autoCapitalize="words"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
            />
            <p className="warn-text" style={{ margin: 0 }}>
              Gerçek adını ve soyadını yaz — sertifikana ve skor tablosuna bu yazılacak.
            </p>
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={busy}
              style={{ opacity: isValidFullName(name) ? 1 : 0.55 }}
            >
              Devam
            </button>
          </form>
        </>
      )}

      {step.kind === 'confirm' && (
        <>
          <button className="btn btn-ghost" onClick={back} style={{ alignSelf: 'flex-start' }}>
            ← Geri
          </button>
          <div className="center" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 24 }}>
            <p className="muted" style={{ margin: 0 }}>{step.role.name}</p>
            <h1 className={'title' + (step.who.isSponsor ? ' gold-shine' : '')} style={{ fontSize: '2rem' }}>
              {step.who.display}
            </h1>
            <p className="subtitle">Kalan hakkın: {step.remaining}</p>
            <p className="muted" style={{ margin: 0 }}>Başladığın oyun hakkından düşer — sayfayı yenileme!</p>
          </div>
          <button
            className="btn btn-primary btn-block"
            style={{ marginTop: 16, minHeight: 60, fontSize: '1.2rem' }}
            disabled={busy}
            onClick={() => void start(step.role, step.who)}
          >
            {busy ? 'Hazırlanıyor…' : 'Başla'}
          </button>
        </>
      )}

      {step.kind === 'limit' && (
        <div className="center" style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 48 }}>
          <h1 className="title">Hakların bitti! Skor tablosuna göz at.</h1>
          <Link className="btn btn-primary" to={`/${event.slug}/skorlar`}>
            Skor tablosu
          </Link>
        </div>
      )}

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <Signature sponsorName={event.sponsorName} />
    </div>
  )
}
