# Plan Eki: Video memeler (karışık mod)

> Bu ek `2026-12-03-meme-nexus-v2.md` planına bağlıdır ve onu değiştirir. Hangi görev bitmişse, aşağıdaki değişikliği o görevin üstüne küçük bir görev olarak uygula (yeni migration + test). Henüz başlanmamış görevlerde doğrudan bu kuralları kullan.

**Neden:** Türk internet memelerinin çoğu (Vine/TikTok/sokak röportajı) resimden değil sesten/andan tanınır. Mustafa karışık modu seçti: her meme ya **resim** ya **video**. Video memeler 2 parçadır: **kurulum klibi** (can alıcı replikten hemen önce biter) ve **cevap klibi** (replik). Soru: "Sırada ne geliyor?" — şıklar repliklerdir.

## Veri modeli
Yeni migration `0005_video_memes.sql`:
- `memes.media_type text not null default 'image' check (media_type in ('image','video'))`
- `memes.video_url text null` — kurulum klibi (mp4)
- `memes.reveal_url text null` — cevap klibi (mp4)
- `memes.image_url` kalır: resim memelerde görsel, video memelerde poster (ilk kare).
- Check: `media_type = 'video'` ise `video_url` ve `reveal_url` not null.
- `memes.prompt text null` — soru metni; null ise resimde `Bu meme'in adı ne?`, videoda `Sırada ne geliyor?`.

## RPC değişiklikleri
- `start_game` her soruda ek alanlar döner: `media_type`, `video_url`, `prompt`. **`reveal_url` dönmez** (cevabı ele verir).
- `submit_answer` dönüşüne `reveal_url` eklenir (video değilse null).
- Zaman kuralı aynı: süre `mark_shown`'dan başlar. Video memelerde istemci `mark_shown`'u **kurulum klibi bittiğinde** (`ended`) çağırır.
- SQL testleri (`game_rpcs_test.sql`'e ekle): `start_game_hides_reveal_url`, `submit_answer_returns_reveal_url`, `video_meme_requires_both_clips` (check constraint).

## Oyun ekranı (Görev 9'a ek)
- Video soru: `<video playsInline preload="auto" poster={image_url}>` sesli oynar (oyuncu oyuna dokunarak başladığı için tarayıcı izin verir). Klip bir kez oynar, son karede durur; küçük `Tekrar izle` butonu.
- **Klip bitene kadar şıklar kilitli** (görünür ama soluk), süre çubuğu bekler. `ended` → `markShown` → 10 sn başlar.
- Cevaptan sonra: video memede `reveal_url` sesli oynar, bitince (en fazla 8 sn) ya da ekrana dokununca sonraki soru. Resim memede eskisi gibi 1 sn.
- Video yüklenemezse (`error`): poster gösterilir, `markShown` çağrılır, soru resim gibi devam eder.
- Ön yükleme: ilk 3 sorunun videoları `preload="auto"`, diğerleri sırası gelince.
- Testler: `video_options_locked_until_ended`, `timer_starts_after_video_ended`, `reveal_plays_after_answer`, `video_error_falls_back_to_poster`.

## Panel (Görev 12'ye ek)
- Meme formunda `Tür: Resim / Video` seçimi. Video seçilince iki dosya alanı: `Kurulum klibi (replikten önce biter)` ve `Cevap klibi (replik)`, bir de `Poster` (boşsa kurulum klibinin ilk karesi canvas ile alınır).
- Yükleme kuralları: mp4 (H.264), her klip ≤ 2 MB ve ≤ 8 sn; aşarsa `Klip çok büyük — 8 saniyeyi ve 2 MB'ı geçmesin` hatası.
- Önizleme: iki klibi arka arkaya oynatan `Test et` butonu.

## Hikaye/demo
Değişmez (resimli demo yeterli).
