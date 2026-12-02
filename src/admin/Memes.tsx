import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clipDuration, clipProblem, firstFrameWebp } from '../lib/video'

type Meme = {
  id: string
  name: string
  category: string
  base_difficulty: number
  image_url: string
  is_active: boolean
  media_type: 'image' | 'video'
  video_url: string | null
  reveal_url: string | null
  prompt: string | null
  needs_review: boolean
  pipeline_note: string | null
}
type Stat = { answers: number; correct: number }
type Draft = {
  id: string | null
  name: string
  category: string
  base_difficulty: number
  image_url: string
  is_active: boolean
  confusers: string[]
  file: File | null
  media_type: 'image' | 'video'
  video_url: string
  reveal_url: string
  prompt: string
  setupFile: File | null
  revealFile: File | null
}

const EMPTY: Draft = {
  id: null, name: '', category: 'global', base_difficulty: 2, image_url: '', is_active: true, confusers: [], file: null,
  media_type: 'image', video_url: '', reveal_url: '', prompt: '', setupFile: null, revealFile: null,
}
const COLS = 'id,name,category,base_difficulty,image_url,is_active,media_type,video_url,reveal_url,prompt,needs_review,pipeline_note'

async function uploadTo(path: string, body: Blob, contentType: string) {
  const up = await supabase.storage.from('memes').upload(path, body, { contentType, upsert: true })
  if (up.error) throw up.error
  return supabase.storage.from('memes').getPublicUrl(path).data.publicUrl
}

async function checkClip(file: File, label: string) {
  const problem = clipProblem(file, await clipDuration(file).catch(() => NaN))
  if (problem) throw new Error(`${label}: ${problem}`)
}
const DIFF = ['', 'kolay', 'orta', 'zor']

// İçerik kuralı: politikacı / siyasi olay / lise öğrencisine uygun olmayan şablonlar içe aktarılmaz.
const BLOCKED = /trump|bernie|sanders|bush|biden|obama|putin|erdo|9\/11|plane has|communist|escobar|drown|school bus|bitch|nut button|hannibal|grim reaper|soldier/i
const isBlockedTemplate = (name: string) => BLOCKED.test(name)

/** Görseli en fazla 720px genişliğe indirip WebP'ye çevirir. */
async function resizeToWebp(file: File, maxW = 720): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, maxW / bmp.width)
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('canvas yok')
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('webp oluşturulamadı'))), 'image/webp', 0.85))
}

async function fetchMemes() {
  const [{ data: m, error }, { data: s }] = await Promise.all([
    supabase.from('memes').select(COLS).order('base_difficulty').order('name'),
    supabase.rpc('meme_stats'),
  ])
  const stats: Record<string, Stat> = {}
  for (const r of (s as { meme_id: string; answers: number; correct: number }[] | null) ?? []) stats[r.meme_id] = r
  return { memes: (m as Meme[]) ?? [], stats, error: error?.message ?? null }
}

export function Memes() {
  const [memes, setMemes] = useState<Meme[]>([])
  const [stats, setStats] = useState<Record<string, Stat>>({})
  const [draft, setDraft] = useState<Draft | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('')
  const [view, setView] = useState<'all' | 'review'>('all')
  const [preview, setPreview] = useState<Meme | null>(null)

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchMemes>>) => {
    if (r.error) setMsg('Memeler yüklenemedi: ' + r.error)
    setMemes(r.memes)
    setStats(r.stats)
  }, [])
  const load = useCallback(async () => apply(await fetchMemes()), [apply])

  useEffect(() => {
    let alive = true
    void fetchMemes().then((r) => alive && apply(r))
    return () => {
      alive = false
    }
  }, [apply])

  const categories = useMemo(() => [...new Set(memes.map((m) => m.category))].sort(), [memes])
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0]
    for (const m of memes) if (m.is_active) c[m.base_difficulty]++
    return c
  }, [memes])

  async function edit(m: Meme) {
    const { data } = await supabase.from('meme_confusers').select('confuser_id').eq('meme_id', m.id)
    setDraft({
      ...m,
      video_url: m.video_url ?? '',
      reveal_url: m.reveal_url ?? '',
      prompt: m.prompt ?? '',
      confusers: (data ?? []).map((r) => r.confuser_id as string),
      file: null,
      setupFile: null,
      revealFile: null,
    })
    setMsg(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    if (!draft.name.trim()) return setMsg('İsim gerekli.')
    const video = draft.media_type === 'video'
    if (video) {
      if (!draft.setupFile && !draft.video_url.trim()) return setMsg('Kurulum klibini yükle.')
      if (!draft.revealFile && !draft.reveal_url.trim()) return setMsg('Cevap klibini yükle.')
    } else if (!draft.file && !draft.image_url.trim()) return setMsg('Görsel yükle ya da URL gir.')
    setBusy(true)
    setMsg(null)
    try {
      if (draft.setupFile) await checkClip(draft.setupFile, 'Kurulum klibi')
      if (draft.revealFile) await checkClip(draft.revealFile, 'Cevap klibi')
      const folder = draft.id ?? crypto.randomUUID()
      const v = Date.now().toString(36) // önbellek kırıcı: aynı yola tekrar yüklenince eski klip görünmesin
      let image_url = draft.image_url.trim()
      let video_url = draft.video_url.trim() || null
      let reveal_url = draft.reveal_url.trim() || null
      if (draft.file) {
        image_url = await uploadTo(`${folder}/${video ? 'poster' : 'image'}-${v}.webp`, await resizeToWebp(draft.file), 'image/webp')
      } else if (video && draft.setupFile && !image_url) {
        image_url = await uploadTo(`${folder}/poster-${v}.webp`, await firstFrameWebp(draft.setupFile), 'image/webp')
      }
      if (video && draft.setupFile) video_url = await uploadTo(`${folder}/setup-${v}.mp4`, draft.setupFile, 'video/mp4')
      if (video && draft.revealFile) reveal_url = await uploadTo(`${folder}/reveal-${crypto.randomUUID()}.mp4`, draft.revealFile, 'video/mp4')
      if (!image_url) throw new Error('Poster yok — poster yükle ya da kurulum klibini yeniden seç.')
      const row = {
        name: draft.name.trim(),
        category: draft.category.trim() || 'global',
        base_difficulty: draft.base_difficulty,
        image_url,
        is_active: draft.is_active,
        media_type: draft.media_type,
        video_url: video ? video_url : null,
        reveal_url: video ? reveal_url : null,
        prompt: draft.prompt.trim() || null,
      }
      let id = draft.id
      if (id) {
        const { error } = await supabase.from('memes').update(row).eq('id', id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('memes').insert(row).select('id').single()
        if (error) throw error
        id = data.id as string
      }
      const del = await supabase.from('meme_confusers').delete().eq('meme_id', id)
      if (del.error) throw del.error
      const conf = draft.confusers.filter((c) => c !== id).map((c) => ({ meme_id: id, confuser_id: c }))
      if (conf.length) {
        const ins = await supabase.from('meme_confusers').insert(conf)
        if (ins.error) throw ins.error
      }
      setDraft(null)
      setMsg('Kaydedildi.')
      await load()
    } catch (err) {
      setMsg('Kaydedilemedi: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  async function importImgflip() {
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('https://api.imgflip.com/get_memes')
      const json = (await res.json()) as { success: boolean; data: { memes: { name: string; url: string }[] } }
      if (!json.success) throw new Error('imgflip cevap vermedi')
      const have = new Set(memes.map((m) => m.name.toLocaleLowerCase('tr')))
      const rows = json.data.memes
        .filter((m) => !have.has(m.name.toLocaleLowerCase('tr')) && !isBlockedTemplate(m.name))
        .map((m) => ({ name: m.name, url: m.url }))
        .filter((m, i, a) => a.findIndex((x) => x.name === m.name) === i)
        .map((m) => ({ name: m.name, category: 'global', base_difficulty: 2, image_url: m.url, is_active: true }))
      if (rows.length) {
        const { error } = await supabase.from('memes').upsert(rows, { onConflict: 'name', ignoreDuplicates: true })
        if (error) throw error
      }
      setMsg(`imgflip: ${rows.length} meme eklendi.`)
      await load()
    } catch (err) {
      setMsg('İçe aktarılamadı: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(m: Meme) {
    await supabase.from('memes').update({ is_active: !m.is_active }).eq('id', m.id)
    await load()
  }

  async function approve(m: Meme) {
    const { error } = await supabase.from('memes').update({ needs_review: false, is_active: true }).eq('id', m.id)
    setMsg(error ? 'Onaylanamadı: ' + error.message : `Onaylandı: ${m.name}`)
    await load()
  }

  const reviewCount = memes.filter((m) => m.needs_review).length
  const shown = memes.filter(
    (m) =>
      (view === 'all' || m.needs_review) &&
      (!filter || m.name.toLocaleLowerCase('tr').includes(filter.toLocaleLowerCase('tr'))),
  )

  return (
    <section>
      <h2>Memeler ({memes.length})</h2>
      <p className="muted">
        Aktif: kolay {counts[1]} · orta {counts[2]} · zor {counts[3]} — oyun için her bantta en az 4 olmalı.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className="btn btn-primary" onClick={() => setDraft({ ...EMPTY })} disabled={busy}>
          + Yeni meme
        </button>
        <button className="btn" onClick={() => void importImgflip()} disabled={busy}>
          imgflip'ten içe aktar
        </button>
        <button className={'btn' + (view === 'review' ? ' btn-primary' : '')} onClick={() => setView(view === 'review' ? 'all' : 'review')}>
          İncele ({reviewCount})
        </button>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Ara…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      {msg ? <p className="error-text">{msg}</p> : null}
      {preview ? <ClipPreview meme={preview} onClose={() => setPreview(null)} /> : null}

      {draft ? (
        <form onSubmit={save} style={{ marginBottom: 24, padding: 16, border: '2px solid var(--line)', borderRadius: 16 }}>
          <h3 style={{ margin: 0 }}>{draft.id ? 'Memeyi düzenle' : 'Yeni meme'}</h3>
          <label>
            İsim (doğru cevap)
            <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label>
            Kategori
            <input
              className="input"
              list="cats"
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
            <datalist id="cats">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label>
            Zorluk
            <select
              className="input"
              value={draft.base_difficulty}
              onChange={(e) => setDraft({ ...draft, base_difficulty: Number(e.target.value) })}
            >
              <option value={1}>1 – kolay</option>
              <option value={2}>2 – orta</option>
              <option value={3}>3 – zor</option>
            </select>
          </label>
          <label>
            Tür
            <select
              className="input"
              value={draft.media_type}
              onChange={(e) => setDraft({ ...draft, media_type: e.target.value as Draft['media_type'] })}
            >
              <option value="image">Resim</option>
              <option value="video">Video</option>
            </select>
          </label>
          {draft.media_type === 'video' ? (
            <>
              <label>
                Kurulum klibi (replikten önce biter) — mp4, ≤ 8 sn, ≤ 2 MB {draft.video_url && !draft.setupFile ? '· yüklü ✓' : ''}
                <input type="file" accept="video/mp4" onChange={(e) => setDraft({ ...draft, setupFile: e.target.files?.[0] ?? null })} />
              </label>
              <label>
                Cevap klibi (replik) — mp4, ≤ 8 sn, ≤ 2 MB {draft.reveal_url && !draft.revealFile ? '· yüklü ✓' : ''}
                <input type="file" accept="video/mp4" onChange={(e) => setDraft({ ...draft, revealFile: e.target.files?.[0] ?? null })} />
              </label>
            </>
          ) : null}
          <label>
            Soru metni (boşsa: {draft.media_type === 'video' ? '“Sırada ne geliyor?”' : '“Bu meme\'in adı ne?”'})
            <input className="input" value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
          </label>
          <label>
            {draft.media_type === 'video' ? 'Poster (boşsa kurulum klibinin ilk karesi)' : "Görsel yükle (720px WebP'ye küçültülür)"}
            <input type="file" accept="image/*" onChange={(e) => setDraft({ ...draft, file: e.target.files?.[0] ?? null })} />
          </label>
          <label>
            …ya da görsel URL
            <input className="input" value={draft.image_url} onChange={(e) => setDraft({ ...draft, image_url: e.target.value })} />
          </label>
          {draft.image_url && !draft.file ? <img src={draft.image_url} alt="" style={{ maxWidth: 200 }} /> : null}
          <label>
            Karıştırıcılar (Ctrl/⌘ ile çoklu seç)
            <select
              multiple
              className="input"
              style={{ minHeight: 160 }}
              value={draft.confusers}
              onChange={(e) => setDraft({ ...draft, confusers: [...e.target.selectedOptions].map((o) => o.value) })}
            >
              {memes
                .filter((m) => m.id !== draft.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />
            Aktif
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>
              Vazgeç
            </button>
          </div>
        </form>
      ) : null}

      <table>
        <thead>
          <tr>
            <th />
            <th>İsim</th>
            <th>Kategori</th>
            <th>Zorluk</th>
            <th>Aktif</th>
            <th>Cevap</th>
            <th>Doğru %</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((m) => {
            const st = stats[m.id]
            return (
              <tr key={m.id} style={{ opacity: m.is_active || m.needs_review ? 1 : 0.45 }}>
                <td>
                  <img className="thumb" src={m.image_url} alt="" loading="lazy" />
                </td>
                <td>
                  {m.media_type === 'video' ? '🎬 ' : ''}
                  {m.name}
                  {m.needs_review ? <span className="review-badge">incele</span> : null}
                  {m.pipeline_note ? <div className="pipeline-note">{m.pipeline_note}</div> : null}
                </td>
                <td>{m.category}</td>
                <td>{DIFF[m.base_difficulty]}</td>
                <td>
                  <input type="checkbox" checked={m.is_active} onChange={() => void toggle(m)} />
                </td>
                <td>{st?.answers ?? 0}</td>
                <td>{st && st.answers ? Math.round((st.correct / st.answers) * 100) + '%' : '–'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {m.media_type === 'video' ? (
                    <button className="btn btn-ghost btn-sm" onClick={() => setPreview(m)}>
                      Test et
                    </button>
                  ) : null}
                  {m.needs_review ? (
                    <button className="btn btn-primary btn-sm" onClick={() => void approve(m)}>
                      Onayla
                    </button>
                  ) : null}
                  <button className="btn btn-ghost btn-sm" onClick={() => void edit(m)}>
                    Düzenle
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

/** Kurulum + cevap klibini arka arkaya oynatır: oyuncunun göreceği akış. */
function ClipPreview({ meme, onClose }: { meme: Meme; onClose: () => void }) {
  const [part, setPart] = useState<'setup' | 'reveal' | 'done'>('setup')
  const src = part === 'setup' ? meme.video_url : meme.reveal_url
  return (
    <div className="clip-preview">
      <strong>{meme.name}</strong>
      <span className="muted">{part === 'setup' ? 'Kurulum' : part === 'reveal' ? 'Cevap' : 'Bitti'}</span>
      {part !== 'done' && src ? (
        <video
          key={part}
          src={src}
          poster={meme.image_url}
          autoPlay
          controls
          playsInline
          onEnded={() => setPart(part === 'setup' ? 'reveal' : 'done')}
        />
      ) : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-sm" onClick={() => setPart('setup')}>
          Baştan
        </button>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          Kapat
        </button>
      </div>
    </div>
  )
}
