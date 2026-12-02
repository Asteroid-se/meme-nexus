import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

type Meme = {
  id: string
  name: string
  category: string
  base_difficulty: number
  image_url: string
  is_active: boolean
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
}

const EMPTY: Draft = { id: null, name: '', category: 'global', base_difficulty: 2, image_url: '', is_active: true, confusers: [], file: null }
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
    supabase.from('memes').select('id,name,category,base_difficulty,image_url,is_active').order('base_difficulty').order('name'),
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
    setDraft({ ...m, confusers: (data ?? []).map((r) => r.confuser_id as string), file: null })
    setMsg(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    if (!draft.name.trim()) return setMsg('İsim gerekli.')
    if (!draft.file && !draft.image_url.trim()) return setMsg('Görsel yükle ya da URL gir.')
    setBusy(true)
    setMsg(null)
    try {
      let image_url = draft.image_url.trim()
      if (draft.file) {
        const blob = await resizeToWebp(draft.file)
        const path = `${crypto.randomUUID()}.webp`
        const up = await supabase.storage.from('memes').upload(path, blob, { contentType: 'image/webp', upsert: false })
        if (up.error) throw up.error
        image_url = supabase.storage.from('memes').getPublicUrl(path).data.publicUrl
      }
      const row = {
        name: draft.name.trim(),
        category: draft.category.trim() || 'global',
        base_difficulty: draft.base_difficulty,
        image_url,
        is_active: draft.is_active,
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

  const shown = memes.filter((m) => !filter || m.name.toLocaleLowerCase('tr').includes(filter.toLocaleLowerCase('tr')))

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
        <input className="input" style={{ maxWidth: 260 }} placeholder="Ara…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      {msg ? <p className="error-text">{msg}</p> : null}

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
            Görsel yükle (720px WebP'ye küçültülür)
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
              <tr key={m.id} style={{ opacity: m.is_active ? 1 : 0.45 }}>
                <td>
                  <img className="thumb" src={m.image_url} alt="" loading="lazy" />
                </td>
                <td>{m.name}</td>
                <td>{m.category}</td>
                <td>{DIFF[m.base_difficulty]}</td>
                <td>
                  <input type="checkbox" checked={m.is_active} onChange={() => void toggle(m)} />
                </td>
                <td>{st?.answers ?? 0}</td>
                <td>{st && st.answers ? Math.round((st.correct / st.answers) * 100) + '%' : '–'}</td>
                <td>
                  <button className="btn btn-ghost" style={{ minHeight: 36, padding: '4px 10px' }} onClick={() => void edit(m)}>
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
