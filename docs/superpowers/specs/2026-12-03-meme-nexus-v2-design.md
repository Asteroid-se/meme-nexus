# Meme Nexus v2 — Tasarım Dokümanı

**Tarih:** 2026-12-03 · **Sahibi:** Mustafa (Nova Edge) · **İlk etkinlik:** ERAL MUN 2026 (Eral College)

Bu doküman, mevcut `ErosMUN-meme-nexus` reposunun (Vite + React 19 + TypeScript, ~800 satır) yeni nesil sürümünü tarif eder. "(Claude kararı)" etiketli maddeler konuşmada Mustafa'nın söylemediği, Claude'un önerdiği ve itiraz edilmediği için kabul edilen kararlardır; Mustafa okurken bunları özellikle kontrol etmeli.

---

## 1. Amaç ve neden

- **Ne:** MUN konferanslarında aralarda oynanan, telefondan açılan, 10 soruluk "bu meme'in adı ne?" yarışması.
- **Neden:** Yorgun delegeler aralarda reels kaydırmak yerine bunu oynasın. Eğlence + konferansa özel bir hatıra (sertifika, skor tablosu).
- **Neden yeniden mimari:** Mustafa bu projeyi tek bir MUN'a değil, **birçok farklı MUN'a** götürüyor. Her yeni MUN için kod değiştirmeden sadece **isim, tema (logo/renk) ve sertifika** değişmeli. Bunun için her şey "etkinlik" kaydına bağlanır ve bir yönetim panelinden doldurulur.
- **Türk memeleri:** Mevcut sürüm tüm memeleri `api.imgflip.com/get_memes`'ten çekiyor (yaklaşık 100 İngilizce şablon); README'de yazan Türk memeleri, jokerler ve combo kodda hiç yok. v2'nin ana içeriği Türk memeleri olacak.

### Başarı ölçüsü
- ERAL MUN 2026'da delegeler aralarda telefondan açıp oynuyor, sonuç/sertifikalarını Instagram'da paylaşıyor.
- Bir sonraki MUN için Mustafa sadece panelden yeni etkinlik açıyor; kod değişikliği ve yeniden deploy gerekmiyor.

## 2. Hedefler, hedef olmayanlar, anti-hedefler

**Hedefler**
1. README'de vaat edilen her şeyin gerçekten çalışması: Türk + global memeler, 4 şık, 10 sn, combo + alev animasyonu, 2 joker, 10/10 GIGACHAD, 0/10 WASTED + Rickroll.
2. Veritabanı + yönetim paneli (Supabase).
3. Çoklu etkinlik: her MUN kendi adresi, logosu, renkleri, rolleri, sunucusu, sponsoru ile.
4. Zorluk: tur içinde kolaydan zora; zorluk zamanla gerçek cevap verisiyle kendini düzeltir.
5. Instagram hikayesi tarzı açılış, rol + isim girişi, skor tablosu, oynama sınırı.
6. Sonuçta "Doktorun tavsiyesi" reçetesi (hamam böceği doktor meme'i) + kişiye özel sertifika (hikaye + belge formatı).

**Hedef olmayanlar (v1'de yok)**
- Oyuncu hesabı/şifre ile giriş.
- Reddit veya başka platformlardan otomatik meme çekme (bkz. §6).
- Çoklu dil (arayüz Türkçe).
- Organizatörlere ayrı hesap / çok kiracılı yetki sistemi (panel sadece Mustafa + sunucu).

**Anti-hedefler (çalışsa bile başarısızlık sayılır)**
- Açılması yavaş, ilk soruya gelmesi uzun süren bir oyun ("reels'ten hızlı olmalı").
- Liseli bir kitleye uygun olmayan içerik: müstehcen, nefret, siyasetçi/siyasi memeler.
- Tam ad-soyadların herkese açık listelenmesi.
- Kolayca hile yapılabilen skor tablosu (doğru cevaplar tarayıcıya önceden gönderilmez).

## 3. Kısıtlar

- Oyuncular reşit olmayan liseli delegeler; içerik ve kişisel veri buna göre.
- Telefon tarayıcısı, tek elle kullanım, konferans salonunda zayıf internet ihtimali (görseller küçük ve önceden yüklenmeli).
- Barındırma: Vercel (mevcut). Backend: Supabase (Mustafa'nın hesabında Supabase bağlı).
- Mevcut stack korunur: Vite + React + TypeScript.
- Reddit Data API 2026 itibarıyla önceden onay gerektiriyor; ayrıca Reddit gönderileri isimli şablon değil. Kaynak olarak kullanılmaz.

## 4. Yaklaşımlar (değerlendirilen)

| | Yaklaşım | Artı | Eksi |
|---|---|---|---|
| A | Memeler repoda JSON, zorluk elle | Sunucusuz, basit | Her değişiklik kod demek; her MUN için yeniden düzenleme |
| **B (seçilen)** | **Supabase veritabanı + yönetim paneli, zorluk veriyle ayarlanır** | Her MUN için sadece panel; havuz ortak, veri biriktikçe zorluk isabetli; skor tablosu ve oynama sınırı mümkün | Daha çok iş, bakım |
| C | A + küçük bir istatistik sayacı | Orta yol | Çoklu etkinlik ihtiyacını çözmüyor |

**Mustafa B'yi seçti**, çünkü projeyi birçok MUN'a götürüyor ve her seferinde sadece isim/tema/sertifika değişmeli.

## 5. Kullanıcı deneyimi

### 5.1 Adres
- Tek site, her etkinlik kendi yolunda: `site/eral` gibi (Claude kararı). `site/admin` panel.
- Kök adres (`site/`) aktif etkinliğe yönlendirir ya da etkinlik listesi gösterir (Claude kararı: aktif tek etkinlik varsa ona yönlendir).

### 5.2 Açılış: Instagram hikayesi tarzı
Üstte ilerleme çubukları; ekrana dokununca sonraki sayfa (sol yarı = geri, sağ yarı = ileri), sayfalar birkaç saniyede kendiliğinden de ilerler (Claude kararı: ~5 sn).
1. **Karşılama (animasyonlu):** "{Sunucu}'nun Meme Yarışmasına Hoş Geldin!" — ERAL için "Çağrı'nın Meme Yarışmasına Hoş Geldin!". Türkçe iyelik eki sunucu adına göre doğru üretilmeli (Çağrı'nın, Ayşe'nin, Mert'in, Umut'un) — panelde ekli hali elle de yazılabilir (Claude kararı: panelde "sunucu adı (ekli)" alanı, otomatik öneriyle).
2. **Kurallar:** çok basit kelimelerle: 10 soru · her soru 10 saniye · 2 joker · en fazla 3 oynama hakkı · gerçek adını yaz.
3. **Örnek oyun:** otomatik oynayan bir demo sahnesi: 1 doğru cevap (turuncu yanar), 1 yanlış cevap (gri + üstü çizili, doğru olan turuncu gösterilir).
- 2. ve 3. oynayışta "Atla" butonu görünür (Claude kararı).

### 5.3 Giriş: rol → isim
1. **"Rolün ne?"** listesi. İki tür rol var:
   - **Önemli roller** (etkinliğe özel, isimleriyle): seçilince o role ait isimler listelenir, kişi kendini seçer. ERAL listesi: `docs/assets/eral-mun-2026-roller.txt` (President, Head of Organization, Conference Advisor, Academic Advisor, Organization Advisor, Operational Supporter, Head of Crisis, Head of Public Relations, Co-Head of Public Relations, Head of Staff, Head of Press, Head of Entertainment, Head of Security, Head of Social Media, Head of I.T., Head of Logistics).
   - İsim listesi herkese açık sayfada **kısaltılmış** gösterilir ("Elif İlke S."); tam isimler sunucuda kalır ve sadece seçimden sonra RPC ile sertifika/reçeteye gelir. Liste RPC ile, rol seçildikten sonra çekilir (Claude kararı — "tam isimler herkese açık listelenmez" anti-hedefiyle tutarlılık için). İstisna: sponsor adı tam yazılır.
   - **Normal roller:** Delege, Entertainment, Staff, Security, Press, PR, Chair, Under Secretary General → seçilince "Ad Soyad" alanı açılır.
2. **Uyarı:** isim alanında "Gerçek adını ve soyadını yaz — sertifikana ve skor tablosuna bu yazılacak." Boş/tek kelime kabul edilmez (Claude kararı: en az 2 kelime, en az 2'şer harf).
3. **Sponsor:** Sponsor kişi (ERAL'da **Deniz Tek**, Head of Entertainment) isim listesinde **parlayan altın harflerle** görünür. Oyunun her ekranında bir köşede "Sponsor: Deniz Tek" yazar. Sponsor etkinlik kaydında tanımlıdır.
4. Sonra oyun başlar.

### 5.4 Oyun ekranı
- 10 soru, her soruda meme görseli + 4 şık, 10 sn sayaç çubuğu.
- **Zorluk akışı:** soru 1–4 kolay, 5–7 orta, 8–10 zor (Kim Milyoner tarzı). Bir zorluk bandında yeterli meme yoksa komşu banttan tamamlanır.
- **Renkler:** seçilen doğru cevap **turuncu**; yanlış seçilen şık **gri + üstü çizili**, doğru şık turuncu gösterilir (kırmızı ERAL temasının ana rengi olduğu için yanlış için kullanılmaz).
- **Combo:** üst üste doğru → combo sayacı + alev animasyonu (3'ten itibaren). Combo skoru değiştirmez, görsel ödül (Claude kararı).
- **Jokerler** (her biri tur başına 1 kez):
  - **Doge'un Yardımı:** 2 yanlış şıkkı kaldırır (50:50).
  - **Reddit Halkı:** "seyirci oylaması" — o meme için gerçek geçmiş cevap dağılımını yüzde olarak gösterir; yeterli veri yoksa doğruya ağırlık veren uydurma bir dağılım gösterir (Claude kararı).
- **Ses:** doğru = ding, yanlış/süre doldu = vine boom. Dosyalar artık repoda yerel tutulur (şu an myinstants'tan hotlink).
- Köşelerde: "Sponsor: …" ve Nova Edge asteroid imzası.

### 5.5 Sonuç ekranı
1. **Skor** (x/10) ve uç durumlar:
   - 10/10: konfeti + GIGACHAD.
   - 0/10: WASTED efekti + Rickroll.
2. **Doktorun Tavsiyesi reçetesi:** hamam böceği doktor görseli (`docs/assets/hamambocegi-doktor.png`) üzerinde reçete kağıdı: "Doktorun tavsiyesi: **{10 − doğru sayısı} saat** sosyal medya". 10/10 → 0 saat, 0/10 → 10 saat. Reçetede hasta adı ve tarih yazar (Claude kararı).
3. **Sertifika** (bkz. §5.6).
4. **Skor tablosuna yazıldın** bilgisi + tablo linki; kalan oynama hakkı ("2 hakkın kaldı"). Hak bittiyse "Tekrar oyna" yerine teşekkür mesajı.
5. Eski sürümdeki "QR kodlu elemanı bul — ödül/acı sos cezası" metni etkinlik ayarı olarak isteğe bağlı gösterilir (Claude kararı).

### 5.6 Sertifika
- **Herkes alır; unvan ve görsel skora göre değişir** (Claude kararı — Mustafa soruyu cevaplamadı). Önerilen bantlar (panelden düzenlenebilir): 10 → "Meme Kültür Bakanı" (Gigachad), 7–9 → "Kıdemli Memeci", 4–6 → "Stajyer Memeci", 1–3 → "Meme Çırağı", 0 → "WASTED".
- **İki format, oyuncu seçer:** "Hikayede paylaş" (9:16 dikey, 1080×1920) ve "Belge olarak indir" (yatay A4 oranı). Taslaklar Mustafa tarafından onaylandı.
- İçerik: etkinlik logosu, "Resmi meme sertifikası", unvan, meme görseli, ad-soyad (turuncu alt çizgili), rol, skor, tarih, sertifika numarası (No. 0042), imza alanı ("{Sunucu} – Meme Komitesi"), sağ altta Nova Edge imzası.
- **Arka plan beyaz ağırlıklı**; kırmızı (etkinlik rengi) çerçeve/başlık, turuncu vurgular. (Mustafa: "tema beyaz yoğunlukta, arka planın beyaz olmasına özen gösterelim".)
- Telefonda canvas ile anında çizilir; sunucuya gerek yok. Hikaye formatında önemli bilgiler, Instagram'ın üst/alt arayüzüne kalmayacak şekilde ortada.
- Sertifika numarası sunucuda üretilir ve panelden aranabilir (ödül doğrulama için).

### 5.7 Skor tablosu
- Etkinliğe özel. Sıralama: doğru sayısı ↓, sonra toplam cevap süresi ↑.
- Herkese açık tabloda isim kısaltılır: "Deniz T." (Mustafa onayladı). Tam ad sadece panelde.
- Her oyuncunun tablodaki yeri en iyi turudur (Claude kararı).

### 5.8 Oynama sınırı: en fazla 3
- Kusursuz değil, sıradan oyuncu için yeterli (Mustafa onayladı):
  - Önemli rollerden seçilen isimler sunucuda sayılır → kişi başına 3.
  - Elle yazılan isimler: cihaz kimliği (localStorage'da rastgele UUID) + normalize edilmiş isim üzerinden sayılır; ayrıca aynı normalize isim etkinlik içinde 3'ü geçemez.
- Sınır etkinlik ayarıdır (varsayılan 3).

## 6. Meme veritabanı ve zorluk

### 6.1 Kaynak
- Memeler **panelden elle** eklenir (görsel yükleme + ad + kategori + zorluk). Reddit/Twitter/Instagram fikir kaynağıdır, veri kaynağı değil.
- İlk tohum: Claude 50–60 aday Türk meme'i + bir miktar global meme listesi hazırlar (ad, kaynak dizi/film/olay, önerilen zorluk); Mustafa onaylar/düzeltir, görselleri panelden yüklenir. Siyasetçi/siyasi ve okula uygun olmayan içerik baştan elenir.
- Mevcut imgflip memeleri global havuz için tek seferlik içe aktarılabilir (Claude kararı; görseller Supabase Storage'a kopyalanır, hotlink yok).
- **Faz 2:** oyuncular oyun içinden meme önerir → panelde onay kuyruğu.

### 6.2 Meme kaydı
**Karışık mod (Mustafa kararı, 2026-12-03):** her meme ya resim ya video. Video memeler iki klip: kurulum (replikten hemen önce biter) + cevap (replik). Soru "Sırada ne geliyor?", şıklar replikler; cevaptan sonra cevap klibi oynar. Ayrıntı: `docs/superpowers/plans/2026-12-03-meme-nexus-v2-video-ek.md`.

`ad` (doğru cevap), `görsel`, `kategori` (dizi/film, internet, ünlü, global…), `başlangıç zorluğu` (1/2/3), `karıştırıcılar` (isteğe bağlı: bu meme'le özellikle karışan diğer meme adları), `aktif mi`, `eklenme tarihi`.

### 6.3 Yanlış şıklar
Önce meme'in elle seçilmiş karıştırıcıları, eksikse aynı kategoriden, o da yetmezse aynı zorluktan rastgele. Zorluğu asıl şıkların benzerliği belirler.

### 6.4 Zorluk kendini düzeltir
- Her cevap kaydedilir (doğru/yanlış, süre, seçilen şık).
- Bir meme en az 20 cevaba ulaşınca etkin zorluk doğru oranından hesaplanır: >%75 kolay, %40–75 orta, <%40 zor (eşikler ayarlanabilir). Altındaysa başlangıç zorluğu kullanılır.
- Veri tüm etkinliklerden birikir; her MUN'dan sonra havuz daha isabetli olur.
- Panelde her meme için doğru oranı ve etkin zorluk görünür; elle sabitlenebilir.

## 7. Yönetim paneli (`/admin`)
- Giriş: Supabase Auth, e-posta + şifre. Hesaplar: Mustafa ve oyunu oynatan sunucu (ör. Çağrı). İkisi de tam yetkili (v1'de rol ayrımı yok).
- **Etkinlikler:** ad, adres (slug), aktif mi, logo, ana renk (ERAL: kırmızı), sunucu adı (ekli hali), sponsor (ad + rol), önemli roller ve isimleri (toplu yapıştırma: "Rol : İsim1, İsim2" satır formatı — Mustafa'nın gönderdiği formatla aynı), normal roller listesi, oynama sınırı, sertifika unvan bantları, QR/ödül metni, tarih.
- **Memeler:** ekle/düzenle/pasifleştir, görsel yükle, karıştırıcılar, istatistik.
- **Oyuncular & skorlar:** etkinlik bazında liste, tam isimler, sertifika numarası arama, kalan hak sıfırlama.
- **Veri silme:** etkinliğin oyuncu kişisel verisini tek tuşla sil (cevap istatistikleri isimsiz olarak kalır).

## 8. Teknik mimari (Claude kararı, Mustafa "nasıl"ı bıraktı)

- **Frontend:** mevcut Vite + React + TS; React Router (`/:eventSlug`, `/:eventSlug/skorlar`, `/admin/*`). Bileşenler ekran ekran ayrılır (Story, RoleSelect, NameEntry, Quiz, Result, Certificate, Prescription, Leaderboard).
- **Backend:** Supabase — Postgres, Storage (meme görselleri, etkinlik logoları), Auth (panel).
- **Hile koruması:** doğru cevaplar tarayıcıya önceden gönderilmez. Oyun akışı Postgres RPC fonksiyonlarıyla:
  - `start_game(event_slug, player_info, device_id)` → hak kontrolü, oturum oluşturur, 10 soruyu (görsel + 4 şık, cevapsız) döner.
  - `submit_answer(session_id, question_no, choice | null)` → doğruluk + doğru şık döner, sunucu zamanına göre süreyi kaydeder (10 sn + tolerans aşımı = yanlış).
  - `use_joker(session_id, question_no, joker)` → 50:50 için kaldırılacak şıklar / seyirci dağılımı.
  - `finish_game(session_id)` → skor, sertifika no, tablo sırası.
- **RLS:** anonim kullanıcı tablolara doğrudan yazamaz/okuyamaz; sadece RPC'ler ve herkese açık görünümler (aktif etkinlik bilgisi, kısaltılmış skor tablosu). Panel işlemleri giriş yapmış yöneticilerle sınırlı.
- **Görseller:** yüklemede küçültülür (~720px genişlik, WebP); oyun başında 10 sorunun görselleri önceden yüklenir.
- **Tema:** etkinlik ana rengi CSS değişkeni olarak uygulanır; arka plan beyaz; turuncu = doğru + Nova Edge vurgusu; gri = yanlış. Nova Edge asteroid logosu sabit imza (her etkinlikte).
- **Sertifika & reçete:** canvas ile istemcide çizilir, PNG olarak indirilir/paylaşılır (Web Share API destekliyse doğrudan Instagram'a).

### Veri modeli (taslak)
- `events` (id, slug, name, host_name_possessive, logo_url, primary_color, sponsor_name, sponsor_role, play_limit, cert_bands jsonb, reward_text, starts_at, ends_at, is_active)
- `event_roles` (event_id, role_name, is_important, sort)
- `event_role_people` (event_role_id, full_name, is_sponsor)
- `memes` (id, name, image_path, category, base_difficulty, is_active)
- `meme_confusers` (meme_id, confuser_meme_id)
- `players` (id, event_id, full_name, short_name, role_name, person_id null, device_id, normalized_name)
- `game_sessions` (id, event_id, player_id, started_at, finished_at, score, total_ms, certificate_no, jokers_used)
- `session_questions` (session_id, no, meme_id, options jsonb, answered_choice, is_correct, answer_ms)
- Görünüm `meme_stats` (meme_id, answers, correct_rate, effective_difficulty)

## 9. Mevcut koddan neler değişir
- `App.tsx`'deki imgflip çağrısı ve istemci tarafı soru üretimi kaldırılır → RPC.
- Pembe ErosMUN teması → etkinlikten gelen tema + beyaz zemin.
- `public/sertifika.png` (sabit ErosMUN sertifikası) → dinamik sertifika. Eski görsel arşivlenir.
- README güncellenir (çoklu etkinlik, panel, kurulum).
- `ErosMUN` sabit metinleri etkinlik adıyla değiştirilir.

## 10. Varlıklar
- ERAL MUN 2026 logosu: `docs/assets/eral-mun-2026-logo.jpg`
- ERAL roller ve isimler: `docs/assets/eral-mun-2026-roller.txt`
- Hamam böceği doktor: `docs/assets/hamambocegi-doktor.png`
- Nova Edge asteroid logosu: `docs/assets/nova-edge-asteroid.svg`

## 10.1 Takvim ve kesme çizgisi
**ERAL MUN 2026: 2 gün sonra (≈ 5 Aralık 2026).** Mevcut ErosMUN sitesi korunmaz; v2 aynı Vercel projesinin yerine geçer, `/` → `/eral` (Mustafa: "at gitsin").

**Etkinlikten önce (zorunlu):**
- Supabase şeması + RPC'ler (start/answer/joker/finish), RLS.
- ERAL etkinliği, rolleri ve isimleri SQL ile tohumlanır (panelde etkinlik editörü yok).
- Açılış hikayesi, rol → isim, sponsor altın isim + köşe yazısı, oynama sınırı.
- Oyun: zorluk bantları (sadece başlangıç zorluğuyla), turuncu/gri, combo, 2 joker (Reddit Halkı uydurma dağılımla), yerel sesler.
- Sonuç: reçete, sertifika (iki format), GIGACHAD / WASTED + Rickroll, skor tablosu.
- Minimal panel: giriş + meme ekle/düzenle/görsel yükle + oyuncu listesi ve sertifika no arama.
- Meme içeriği: Claude'un tohum listesi → Mustafa onay + görseller; global memeler imgflip listesinden (görsel URL'leri kayıtta) tamamlanır.

**Etkinlikten sonra:**
- Etkin zorluğun cevap verisinden hesaplanması (veri etkinlikte zaten toplanır), Reddit Halkı'nın gerçek dağılımı, panelde etkinlik editörü, veri silme butonu, meme öneri kuyruğu, görsellerin Storage'a taşınması.

## 11. Kurucuya bırakılanlar
- Animasyonların ayrıntısı, yazı tipi seçimi (beyaz zeminde ERAL logosuyla uyumlu, Türkçe karakter destekli).
- Bileşen/klasör yapısı, test stratejisi, migration düzeni.
- Panelin görsel tasarımı (işlevsel ve sade yeterli).
