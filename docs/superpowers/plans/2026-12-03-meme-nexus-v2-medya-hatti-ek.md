# Plan Eki: Otomatik meme medya hattı

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Bu ek `2026-12-03-meme-nexus-v2.md` ve `…-video-ek.md`'ye bağlıdır; video ekindeki `media_type / video_url / reveal_url` alanları ve `memes` bucket'ı hazır olmalı. **Bu hat yalnızca Mustafa'nın bilgisayarında çalışır**, uygulamanın parçası değildir ve Vercel'e gitmez.

**Goal:** `scripts/media-pipeline/manifest.json`'daki 46 meme için videoyu bul, replik saniyesini bul, kurulum + cevap klibini ve posteri üret, Supabase'e yükle. Emin olunamayanları işaretle. Mustafa'ya sadece kontrol kalsın.

**Tech Stack:** Python 3.11+, `yt-dlp`, `ffmpeg` (sistemde), `faster-whisper` (model `small`, `language="tr"`, `word_timestamps=True`), `rapidfuzz`, `webvtt-py`, `supabase` (py), `pytest`.

## Global Constraints
- Sırlar: `SUPABASE_SERVICE_ROLE_KEY` sadece `scripts/media-pipeline/.env.local` içinde; `.gitignore`'a ekle. Hiçbir zaman commit edilmez, tarayıcıya gitmez.
- Klipler: mp4 H.264 + AAC, ≤ 720p, `-movflags +faststart`, her biri **≤ 2 MB ve ≤ 8 sn**. Poster: webp, ≤ 720px genişlik.
- Varsayılan kesme: kurulum `[t − setup_seconds, t]` (varsayılan 5 sn, en az 0), cevap `[t, t + reveal_seconds]` (varsayılan 4 sn, video sonuyla sınırlı). `t` = repliğin başladığı an (`cut_on: line_start`) ya da bittiği an (`line_end`).
- Storage yolları: `memes/{id}/setup.mp4`, `memes/{id}/reveal.mp4`, `memes/{id}/poster.webp`, resimler `memes/{id}/image.webp`.
- DB'ye yazma: `memes` tablosunda `name = answer` ile upsert; `category`, `base_difficulty = difficulty`, `media_type`, URL'ler. Karıştırıcılar en sonda, isimle eşlenerek `meme_confusers`'a.
- Komut idempotent: aynı id ikinci kez işlenirse önceki dosyaların üstüne yazar, satırı günceller.
- Önbellek: indirilenler `scripts/media-pipeline/cache/` (gitignore).

## Güven seviyesi ve aktiflik (en önemli kural)
Her meme için `confidence`:
- **high:** altyazı ya da Whisper'da `line` ile fuzzy eşleşme `partial_ratio ≥ 88` **ve** seçilen videonun başlığı/açıklaması sorgunun ≥ %60'ını içeriyor.
- **medium:** eşleşme 75–87, ya da başlık şartı tutmuyor.
- **low:** eşleşme < 75, `line` yok (`cut_on: visual`), resim memeler (video karesinden alınan), aday video bulunamadı.
- `high` → `is_active = true, needs_review = false`. `medium/low` → `is_active = false, needs_review = true`. `hold_inactive: true` → her durumda `is_active = false`. `needs_manual: true` → işlenmez, raporda "elle" listesine düşer.
- Yeni migration `0006_needs_review.sql`: `memes.needs_review boolean not null default false`, `memes.pipeline_note text null`.

## Dosyalar
```
scripts/media-pipeline/
  manifest.json        (hazır — Claude doldurdu, değiştirme; düzeltmeler overrides.json'a)
  overrides.json       {"<id>": {"url": "...", "t": 12.4, "skip": false}}  — Mustafa'nın düzeltmeleri
  pipeline.py          CLI
  lib/search.py        pick_candidate(query, results) -> Candidate | None
  lib/locate.py        find_line_in_vtt(vtt_text, line) -> (t_start, t_end, score) | None
                       find_line_in_words(words, line) -> (t_start, t_end, score) | None
  lib/cut.py           cut_ranges(t, duration, setup_s, reveal_s, cut_on) -> (setup:(a,b), reveal:(a,b))
                       encode(src, a, b, out) -> Path   (2 MB'ı aşarsa CRF +4 ile tekrar, en çok 3 kez)
  lib/text.py          norm_tr(s) -> str  (Türkçe küçük harf, noktalama/emoji sil, boşluk sadeleştir)
  lib/upload.py        upload_meme(item, files, confidence) -> None
  tests/               pytest
  out/report.md        her çalıştırmada yeniden yazılır
```

## CLI
- `python pipeline.py run` — tüm manifest. `--only id1,id2` — seçilenler. `--dry-run` — yükleme yok, dosyalar `out/` altında.
- `python pipeline.py report` — sadece raporu yeniden üretir.
- Mustafa'nın akışı: `run` → panelde "İncele" filtresi → yanlışsa Claude Code'a "taksi-calan-adam için şu link, 0:12" der → Claude Code `overrides.json`'a yazar → `run --only taksi-calan-adam`.

## Adımlar (her biri: önce test, sonra kod)

### 1. text + locate
Testler (`tests/test_locate.py`, fixture `tests/fixtures/sample.tr.vtt`):
```python
assert norm_tr("Çimenlere GİRME!!") == "çimenlere girme"
assert norm_tr("IŞIK") == "ışık"
r = find_line_in_vtt(SAMPLE_VTT, "öde yeğen"); assert r and abs(r[0] - 6.2) < 0.3 and r[2] >= 88
assert find_line_in_vtt(SAMPLE_VTT, "hiç geçmeyen cümle") is None
words = [("e",5.0,5.2),("e",5.2,5.4),("öde",6.2,6.5),("yeğen",6.5,6.9)]
assert abs(find_line_in_words(words, "öde yeğen")[0] - 6.2) < 0.01
```
`find_line_in_words`: kelime penceresi kaydırarak `rapidfuzz.fuzz.ratio`, pencere uzunluğu = line kelime sayısı ±1.

### 2. cut
```python
assert cut_ranges(10, 30, 5, 4, "line_start") == ((5,10),(10,14))
assert cut_ranges(2, 30, 5, 4, "line_start") == ((0,2),(2,6))
assert cut_ranges(28, 30, 5, 4, "line_start") == ((23,28),(28,30))
```
`line_end` için `t` = eşleşmenin bitişi. `visual` için `t` = `overrides[id].t` varsa o, yoksa video süresinin %50'si (ve confidence low).
`encode` testi: 10 sn'lik `ffmpeg -f lavfi testsrc` kaynağından 4 sn kes → dosya var, süre 4±0.2 sn (ffprobe), boyut ≤ 2 MB.

### 3. search
`yt-dlp "ytsearch8:{query}" --dump-json --flat-playlist` → adaylar. `pick_candidate`: süre ≤ 180 sn olanlar; başlık+kanal `norm_tr` ile sorguya `token_set_ratio` en yüksek olan. Override `url` varsa arama yapılmaz.
Test: sahte sonuç listesiyle (biri 45 dk'lık derleme, biri 20 sn'lik doğru başlık) doğru olan seçilir; hiç uygun yoksa `None`.

### 4. locate akışı (entegrasyon)
1. `yt-dlp --write-auto-subs --write-subs --sub-langs tr --skip-download` → vtt varsa `find_line_in_vtt`.
2. Yoksa ya da bulunamazsa: sesi indir (`-x --audio-format m4a`), faster-whisper → `find_line_in_words`.
3. `override.t` varsa 1–2 atlanır, confidence = high (Mustafa doğruladı).

### 5. image memeler
`media_type: image` → aday videodan (override url varsa o) `t` = override ya da süre %30'unda tek kare → `image.webp`. Her zaman `low` (needs_review). Panelde Mustafa beğenmezse kendi görselini yükler.

### 6. upload
Service role ile storage'a yükle (`upsert=True`), `memes` upsert, `needs_review`, `is_active`, `pipeline_note` (seçilen URL + t + skor + kaynak: vtt/whisper/override) yaz. Tüm memeler bitince karıştırıcılar: aynı `category` içinden, manifestteki `confusers` boşsa DB'deki varsayılan mantık yeter — ekstra yazma.

### 7. rapor
`out/report.md`: üç bölüm — ✅ high (sadece sayı + liste), ⚠️ incele (id, seçilen link, t, skor, neden), ✋ elle (needs_manual + aday bulunamayanlar). En üstte: "X/46 hazır, Y incelenecek, Z elle".

### 8. panel eklemesi (Görev 12 üstüne)
Memeler listesinde `İncele` filtresi (`needs_review = true`), satırda `Test et` (video ekindeki önizleme) ve `Onayla` butonu → `needs_review = false, is_active = true`. Satırda `pipeline_note` küçük gri yazı.

### 9. çalıştır
`python pipeline.py run` → rapor → commit (`manifest.json`, `overrides.json`, kod, testler; cache/out/.env.local hariç). Mustafa'ya raporun özetini göster.

## Review Focus
1. Aynı replik videoda iki kez geçiyor (ör. "çimenlere girme" ×3) → **ilk** geçiş seçilir.
2. Derleme videoları (10 dk'lık "en iyi Vine'lar") → süre filtresi; yine de seçilirse kesme doğru saniyeden olmalı, sorun yok — ama posteri kurulum başından al.
3. Altyazıda Türkçe karakter bozuk ("gÃ¶r") → `norm_tr` öncesi `ftfy` benzeri düzeltme ya da UTF-8 zorlaması; test: bozuk/temiz iki vtt aynı sonucu verir.
4. 8 sn'den uzun `setup_seconds` istenirse 8'e kırp ve raporda belirt.
5. Ağ hatası tek bir memede → o meme `low` + not, hat durmaz, diğerleri devam eder.
