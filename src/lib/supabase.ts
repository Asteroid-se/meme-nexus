import { createClient, processLock } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !key) {
  throw new Error(
    'Supabase ayarları eksik: VITE_SUPABASE_URL ve VITE_SUPABASE_PUBLISHABLE_KEY ortam değişkenlerini .env dosyasına yaz (.env.example dosyasına bak).',
  )
}

// Sekmeler arası navigator.locks kilidi Firefox'ta sekmeye dönünce asılı kalabiliyor
// (admin paneli "Yetki kontrol ediliyor…"da takılıyordu). Sekme içi kilit yeterli.
export const supabase = createClient(url, key, { auth: { lock: processLock } })
