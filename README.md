# Meme Nexus

MUN konferansları için meme bilgi yarışması. Oyuncu rolünü ve adını seçer,
10 meme'yi 10'ar saniyede tanımaya çalışır; sonunda paylaşılabilir bir
sertifika, "hamamböceği doktor" reçetesi ve skor tablosunda bir yer alır.
İlk sürüm ErosMUN için yazıldı; v2 çok etkinlikli ve ilk olarak
**ERAL MUN 2026** için kullanılıyor.

- Oyun: `/<etkinlik-slug>` (örn. `/eral`); `/` → `/eral`
- Skor tablosu: `/<slug>/skorlar` (15 sn'de bir yenilenir)
- Yönetim paneli: `/admin`

## Nasıl çalışır?

- **Ön yüz:** Vite + React 19 + TypeScript, Vercel'de tek sayfa uygulama.
- **Arka uç:** Supabase (Postgres + Auth + Storage).
- Cevapla ilgili her kural veritabanındaki `security definer` fonksiyonlarda
  (RPC) çalışır. Tarayıcı doğru cevabı ancak cevap verdikten sonra öğrenir.
  Tablolarda RLS açıktır ve anon kullanıcıya hiçbir tablo izni yoktur;
  oyuncular yalnızca RPC çağırır. Panel, Supabase Auth ile giriş yapmış ve
  `admins` tablosunda kaydı olan kullanıcılara açıktır.
- Süre: soru görseli yüklendikten sonra başlar (`mark_shown`). Sunucu
  10 sn + 1,5 sn tolerans uygular.
- Oynama hakkı: etkinliğin `play_limit` değeri + oyuncunun `bonus_plays`
  değeri. Başlatılan her oyun bir hak sayılır; sayfa yenilenirse oyun kaybolur.
  Kimlik normalize edilmiş ad soyaddır (Türkçe İ/ı kuralları geçerli).
- Sertifika (hikaye 1080×1920, belge 2480×1754) ve reçete (1080×1350)
  tarayıcıda `<canvas>` ile çizilir; telefonda paylaşım menüsü açılır,
  masaüstünde PNG olarak iner.

## Kurulum

```bash
npm install
cp .env.example .env   # Supabase URL + publishable key
npm run dev
```

Ortam değişkenleri (Vercel'de de tanımlanmalı):

| Değişken | Açıklama |
|---|---|
| `VITE_SUPABASE_URL` | `https://<proje-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (tarayıcıda görünmesi sorun değil) |

> Service-role anahtarı **asla** bu repoya ya da Vercel'e girmez.

## Veritabanı

Migration'ları sırayla Supabase SQL Editor'da çalıştır (ya da Supabase MCP
`apply_migration` ile uygula):

1. `supabase/migrations/0001_schema.sql`: tablolar, RLS, `admins`, storage kovaları
2. `supabase/migrations/0003_game_rpcs.sql`: oyun RPC'leri ve isim fonksiyonları
3. `supabase/migrations/0002_seed_eral.sql`: ERAL MUN 2026 etkinliği, roller, kişiler
   (`normalize_name` fonksiyonunu kullandığı için 0003'ten **sonra** çalışmalı)
4. `supabase/migrations/0004_bonus_plays.sql`: "+1 hak ver" ve panel istatistikleri
5. `supabase/migrations/0005_video_memes.sql`: video memeler (kurulum + cevap klibi)
6. `supabase/migrations/0006_needs_review.sql`: medya hattının "incele" işaretleri
7. `supabase/migrations/0007_storage_no_listing.sql`: kovalar yalnız admin'e listelenir
   (cevap klipleri tahmin edilemesin)

Testler: `supabase/tests/game_rpcs_test.sql` dosyasının tamamını SQL Editor'da
çalıştır. Her şey bir transaction içinde geri alınır; sonuçta `ALL PASS`
notice'i görünmelidir.

### Admin hesabı

1. Supabase paneli → Authentication → Users → **Add user** (e-posta + şifre).
2. SQL Editor:
   ```sql
   insert into admins (user_id)
   select id from auth.users where email in ('birinci@ornek.com', 'ikinci@ornek.com');
   ```
3. `/admin` adresinden giriş yap. Yetkisi olmayan hesaplar "Yetkin yok." görür.

### Meme ekleme

Panel → Memeler:
- **imgflip'ten içe aktar**: popüler ~100 global şablonu ekler. Siyasi ve
  uygunsuz şablonlar otomatik atlanır; ikinci tıklamada yalnız yeni olanlar eklenir.
- **+ Yeni meme**: görsel yükle (720 px WebP'ye küçültülür) ya da URL gir.
  Zorluk 1/2/3 ve karıştırıcıları seç. Türk meme adayları için:
  `docs/meme-seed-tr.md`.
- Oyunun başlayabilmesi için her zorluk bandında **en az 4 aktif meme** olmalı.
- **Video meme**: Tür → Video. İki mp4 klip (H.264, her biri ≤ 8 sn ve ≤ 2 MB):
  *kurulum* replikten hemen önce biter, *cevap* repliğin kendisi. Poster boş
  bırakılırsa kurulum klibinin ilk karesi kullanılır. **Test et** iki klibi
  oyuncunun göreceği sırayla oynatır.
- **İncele (n)**: medya hattının emin olamadığı memeler. Klibi test et;
  doğruysa **Onayla** (aktif olur), yanlışsa hattı düzelt (aşağıda).

### Medya hattı (yalnız yerel bilgisayarda)

`scripts/media-pipeline/manifest.json` içindeki memeler için YouTube'da videoyu
bulur, repliğin saniyesini altyazıdan ya da Whisper'dan çıkarır, klipleri ve
posteri üretip Supabase'e yükler. Emin olmadıklarını pasif + "incele" olarak
işaretler. Plan: `docs/superpowers/plans/2026-12-03-meme-nexus-v2-medya-hatti-ek.md`.

```bash
cd scripts/media-pipeline
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # bir kez
echo 'SUPABASE_SERVICE_ROLE_KEY=...' > .env.local                       # asla commit etme
python pipeline.py run                     # tümü (önbellek: cache/)
python pipeline.py run --only id1,id2      # seçilenler
python pipeline.py run --dry-run           # yüklemeden, dosyalar out/ altında
python pipeline.py report                  # out/report.md'yi yeniden yaz
```

Düzeltme: `overrides.json` → `{"<id>": {"url": "https://youtu.be/…", "t": 12.4}}`
(`t` verilirse saniye doğrulanmış sayılır), `{"<id>": {"skip": true}}` atlar.
Sonra `run --only <id>`. Testler: `.venv/bin/python -m pytest tests`.

### Yeni etkinlik ekleme (şimdilik SQL ile)

`0002_seed_eral.sql` dosyasını şablon olarak kopyala ve şunları değiştir:
`slug`, `name`, `primary_color`, `host_name_possessive` (örn. `Ayşe'nin`),
`sponsor_name`, `play_limit`, `reward_text`, `cert_bands`, önemli roller ve
kişiler, normal roller. Logo için dosyayı `public/brand/` altına koyup
`'/brand/<dosya>'` yolunu kullanabilir ya da `event-assets` kovasına yükleyip:

```sql
update events
set logo_url = 'https://<ref>.supabase.co/storage/v1/object/public/event-assets/logo.jpg'
where slug = '<slug>';
```

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm test` | Vitest birim/bileşen testleri |
| `npm run lint` | ESLint |
| `npm run build` | Tip kontrolü + üretim derlemesi |

## Emeği geçenler

Tasarım ve geliştirme: **Nova Edge**.
