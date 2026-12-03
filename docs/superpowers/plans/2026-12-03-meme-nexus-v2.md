# Meme Nexus v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the ErosMUN meme quiz as a multi-event, Supabase-backed game, shipped for ERAL MUN 2026 (≈ 5 Dec 2026), with story intro, role/name entry, server-validated quiz, prescription, dynamic certificate, leaderboard, play limit and a minimal admin panel.

**Architecture:** Vite + React 19 + TS SPA on Vercel. All game logic that touches answers runs in Postgres `security definer` RPCs in Supabase; the browser never receives correct answers before answering. Tables have RLS on with no anon policies; anon only calls RPCs. Admin panel uses Supabase Auth + an `admins` table. Certificate and prescription are drawn client-side on `<canvas>`.

**Tech Stack:** React 19, TypeScript 6, Vite 8, react-router-dom 7, @supabase/supabase-js 2, canvas-confetti, lucide-react, Vitest (unit tests for `src/lib`), SQL test scripts run via Supabase SQL (for RPCs).

**Spec:** `docs/superpowers/specs/2026-12-03-meme-nexus-v2-design.md` — read it first. Section numbers below (§) refer to it. Scope is **only §10.1 "Etkinlikten önce"**; everything under "Etkinlikten sonra" is out of scope.

**Supabase project:** `meme-nexus`, ref `dezuvadwzseteosxuvwl`, URL `https://dezuvadwzseteosxuvwl.supabase.co`, publishable key `sb_publishable_PbW6VVwbZSyqwl06Jw8YZg_N_liTcSv` (safe for the browser). Apply migrations with the Supabase MCP `apply_migration` tool or paste into the dashboard SQL editor. Never commit a service-role key.

## Global Constraints

- All UI copy in Turkish. Event-specific strings (event name, host, sponsor, roles) come from the DB, never hard-coded.
- Background white-dominant. Event primary color (ERAL: `#C8102E`) for frame/titles only. Orange `#E8590C` (Nova Edge orange, from `docs/assets/nova-edge-asteroid.svg`) = correct answer + signature. Wrong selected answer = gray `#9A9A9A` + `text-decoration: line-through`. Never red for "wrong".
- Nova Edge asteroid logo (`public/brand/nova-edge-asteroid.svg`) visible on every screen as a small corner signature.
- "Sponsor: {sponsor_name}" visible in a corner of every player screen when the event has a sponsor.
- Mobile-first: designed at 390×844, one-handed, tap targets ≥ 48px.
- 10 questions per game; 10 s per question; server tolerance 1.5 s (answer accepted if `now() - shown_at <= 11.5s`).
- Difficulty bands by question number: 1–4 → 1 (kolay), 5–7 → 2 (orta), 8–10 → 3 (zor).
- Play limit per event: `events.play_limit` (ERAL: 3). A started game counts.
- Prescription hours = `10 − score`.
- Public lists show short names: first given names + initial of last word + "." ("Elif İlke Sulan" → "Elif İlke S."). Sponsor name always full.
- Content rule: no politicians/political memes, nothing unsuitable for high-school students.

## Review Focus

1. Player double-taps an option or answers after the timer fired → only the first submission counts; a second `submit_answer` for the same question returns the stored result, not a new one. (Task 4 test `submit_answer_is_idempotent`.)
2. Player reloads mid-game → game is lost but still counts toward the limit; start screen shows remaining plays correctly. (Task 4 test `start_game_counts_abandoned_sessions`.)
3. Fewer than 4 memes in a difficulty band or fewer than 4 distinct names for options → band backfilled from neighbours; options always 4 unique names. (Task 4 test `start_game_backfills_bands`.)
4. Turkish names with dotted/dotless I and odd spacing ("  elif  İLKE sulan ") → same normalized name for the play limit, correct short name. (Task 3 tests.)
5. Image fails to load / slow network → question timer starts only after the image loads (client sends `mark_shown` when `onLoad` fires; server timer counts from then), and a broken image shows the meme slot with a "görsel yüklenemedi" placeholder without crashing. (Task 9 test `timer_starts_after_image_load`.)

---

## File Structure

```
supabase/migrations/
  0001_schema.sql            tables, RLS, admins, storage bucket
  0002_seed_eral.sql         ERAL event, roles, people
  0003_game_rpcs.sql         public RPCs (event, people, start/shown/answer/joker/finish, leaderboard)
supabase/tests/
  game_rpcs_test.sql         DO-block assertions, run via SQL editor/MCP; must print "ALL PASS"
src/
  main.tsx                   router
  App.tsx                    routes only
  lib/supabase.ts            client
  lib/api.ts                 typed RPC wrappers
  lib/text.ts                normalizeName, shortName, possessive
  lib/game.ts                prescriptionHours, certBand, comboLevel
  lib/device.ts              getDeviceId
  lib/*.test.ts              vitest
  theme/theme.css            tokens, white base, orange/gray states
  theme/EventTheme.tsx       sets --event-primary from event
  components/Signature.tsx   Nova Edge corner + Sponsor corner
  screens/StoryIntro.tsx     §5.2
  screens/DemoScene.tsx      auto-playing 1 correct + 1 wrong
  screens/Entry.tsx          §5.3 role → name
  screens/Quiz.tsx           §5.4
  screens/Result.tsx         §5.5
  screens/Leaderboard.tsx    §5.7
  canvas/certificate.ts      drawCertificate()
  canvas/prescription.ts     drawPrescription()
  admin/AdminApp.tsx, admin/Login.tsx, admin/Memes.tsx, admin/Players.tsx
public/
  brand/nova-edge-asteroid.svg, brand/eral-mun-2026-logo.jpg (also uploaded to storage)
  img/doktor-bocek.png, img/gigachad.png
  sfx/ding.ogg, sfx/vine-boom.mp3
vercel.json                  SPA rewrite
docs/meme-seed-tr.md         Turkish meme candidate list (Task 13)
```

Delete: `src/components/*`, `src/App.css`, `src/assets/*`, `public/sertifika.png` (move to `docs/archive/erosmun-sertifika.png`).

---

### Task 1: Project setup, theme, routing skeleton

**Files:**
- Modify: `package.json`, `src/main.tsx`, `src/App.tsx`, `src/index.css` (replace with import of `theme/theme.css`), `index.html` (title "Meme Nexus", lang="tr")
- Create: `vercel.json`, `.env.example`, `src/lib/supabase.ts`, `src/theme/theme.css`, `src/theme/EventTheme.tsx`, `src/components/Signature.tsx`, `public/brand/*`, `public/img/doktor-bocek.png` (from `docs/assets/hamambocegi-doktor.png`), `public/img/gigachad.png` (crop the Gigachad figure, left ~40%, from old `public/sertifika.png`)
- Test: `src/lib/smoke.test.ts`

**Interfaces:**
- Produces: `supabase` (SupabaseClient) from `src/lib/supabase.ts`; routes `/:slug`, `/:slug/skorlar`, `/admin/*`, `/` → `<Navigate to="/eral">`; `<EventTheme primaryColor={string}>`; `<Signature sponsorName?: string>`.

- [ ] **Step 1:** `npm i react-router-dom @supabase/supabase-js && npm i -D vitest jsdom @testing-library/react`; add script `"test": "vitest run"`.
- [ ] **Step 2:** `.env.example` and local `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (values above). `src/lib/supabase.ts` throws a readable error if either is missing.
- [ ] **Step 3:** `vercel.json`: `{"rewrites":[{"source":"/(.*)","destination":"/"}]}`.
- [ ] **Step 4:** `theme.css` tokens: `--bg:#FFFFFF`, `--ink:#141210`, `--muted:#6B6B6B`, `--orange:#E8590C`, `--wrong:#9A9A9A`, `--gold:#C9A227`, `--event-primary` (default `#C8102E`). Classes `.opt-correct` (orange bg, white text), `.opt-wrong` (wrong gray border/text + line-through), `.gold-shine` (animated gold text gradient). Font: one Google font with full Turkish support (builder's choice).
- [ ] **Step 5:** Smoke test: `import { supabase } from './supabase'; expect(supabase).toBeDefined()` with env stubbed. Run `npm test` → PASS. `npm run build` → success.
- [ ] **Step 6:** Commit `feat: v2 iskeleti, tema, router`.

### Task 2: Database schema + RLS

**Files:** Create `supabase/migrations/0001_schema.sql`

**Interfaces:** Produces tables exactly as spec §8 "Veri modeli", plus:
- `events.primary_color text`, `events.host_name_possessive text` (ERAL: `Çağrı'nın`), `events.sponsor_name text`, `events.reward_text text null`, `events.cert_bands jsonb` (array of `{min:int,max:int,title:text,image:text}`).
- `memes.image_url text` (either storage public URL or external URL).
- `players.person_id uuid null references event_role_people`, `players.normalized_name text not null`.
- `game_sessions.certificate_no int`, `game_sessions.jokers_used text[] default '{}'`, `game_sessions.combo_max int default 0`.
- `session_questions(session_id, no smallint, meme_id, options text[4], correct_index smallint, shown_at timestamptz null, answered_index smallint null, is_correct bool null, answer_ms int null, removed_indexes smallint[] default '{}')`, PK `(session_id,no)`.
- `admins(user_id uuid primary key references auth.users)`; `is_admin() returns bool` (security definer, `exists(select 1 from admins where user_id = auth.uid())`).
- Sequence per event for certificate numbers: `event_cert_counters(event_id pk, last_no int)`.

- [ ] **Step 1:** Write migration: tables, FKs, indexes on `players(event_id, normalized_name)`, `players(event_id, person_id)`, `game_sessions(event_id, score desc, total_ms)`. `alter table … enable row level security` on every table. Policies: admin-only `for all using (is_admin())` on every table; no anon policies.
- [ ] **Step 2:** Storage: create public bucket `memes` and `event-assets`; insert/update/delete policies `is_admin()`, select public.
- [ ] **Step 3:** Apply migration. Verify: `select relname, relrowsecurity from pg_class where relname in (...)` → all true. As anon (`set role anon; select * from memes;`) → 0 rows/permission error.
- [ ] **Step 4:** Commit `feat(db): şema ve RLS`.

### Task 3: Text and game helpers (pure, TDD)

**Files:** Create `src/lib/text.ts`, `src/lib/game.ts`, `src/lib/device.ts`; Test `src/lib/text.test.ts`, `src/lib/game.test.ts`

**Interfaces (Produces):**
- `normalizeName(s: string): string` — trim, collapse spaces, Turkish lowercase (`toLocaleLowerCase('tr')`), strip diacritics-insensitive? **No**: keep Turkish letters, only case + spaces.
- `shortName(full: string): string`
- `isValidFullName(s: string): boolean` — ≥2 words, each ≥2 letters, letters/space/'-' only.
- `possessive(name: string): string` — Turkish genitive with apostrophe.
- `prescriptionHours(score: number): number`
- `certBand(score: number, bands: CertBand[]): CertBand`; `type CertBand = {min:number;max:number;title:string;image:string}`
- `comboLevel(streak: number): 0|1|2|3` — 0 for <3, 1 for 3–4, 2 for 5–6, 3 for ≥7.
- `getDeviceId(): string` — UUID in `localStorage['mn_device']`, created once.
- The same `normalizeName` / `shortName` rules must be mirrored in SQL (Task 4) — SQL versions are the source of truth for stored values; TS versions are for display/validation.

- [ ] **Step 1: Failing tests**
```ts
expect(normalizeName('  elif  İLKE sulan ')).toBe('elif ilke sulan')
expect(normalizeName('IŞIK')).toBe('ışık')
expect(shortName('Elif İlke SULAN')).toBe('Elif İlke S.')
expect(shortName('deniz tek')).toBe('Deniz T.')
expect(isValidFullName('Deniz')).toBe(false)
expect(isValidFullName('Deniz Tek')).toBe(true)
expect(possessive('Çağrı')).toBe("Çağrı'nın")
expect(possessive('Ayşe')).toBe("Ayşe'nin")
expect(possessive('Mert')).toBe("Mert'in")
expect(possessive('Umut')).toBe("Umut'un")
expect(possessive('Göktürk')).toBe("Göktürk'ün")
expect(possessive('Arda')).toBe("Arda'nın")
expect(prescriptionHours(10)).toBe(0); expect(prescriptionHours(0)).toBe(10)
expect(certBand(10, DEFAULT_BANDS).title).toBe('Meme Kültür Bakanı')
expect(certBand(0, DEFAULT_BANDS).title).toBe('WASTED')
expect(comboLevel(2)).toBe(0); expect(comboLevel(3)).toBe(1); expect(comboLevel(7)).toBe(3)
```
`shortName` title-cases words with Turkish locale (`'i'` → `'İ'`).
`DEFAULT_BANDS` exported from `game.ts`: 10 "Meme Kültür Bakanı"/gigachad, 7–9 "Kıdemli Memeci", 4–6 "Stajyer Memeci", 1–3 "Meme Çırağı", 0 "WASTED".
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. `possessive`: last vowel decides harmony (a/ı → ın, e/i → in, o/u → un, ö/ü → ün); if name ends with a vowel insert `n`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(lib): isim, iyelik, skor yardımcıları`.

### Task 4: Game RPCs

**Files:** Create `supabase/migrations/0003_game_rpcs.sql`, `supabase/tests/game_rpcs_test.sql`

**Interfaces (Produces, all `security definer`, `set search_path = public`, `grant execute … to anon, authenticated`):**
- `get_event(p_slug text) returns json` → `{id,slug,name,logo_url,primary_color,host_name_possessive,sponsor_name,reward_text,play_limit,cert_bands,roles:[{name,is_important}]}`; only `is_active` events.
- `get_role_people(p_slug text, p_role text) returns table(person_id uuid, display_name text, is_sponsor bool)` — `display_name` = full name if sponsor else short name.
- `get_remaining_plays(p_slug text, p_device_id text, p_person_id uuid, p_full_name text) returns int`.
- `start_game(p_slug text, p_role text, p_person_id uuid, p_full_name text, p_device_id text) returns json` → `{session_id, remaining_after, questions:[{no, image_url, options:text[4]}]}`. Errors (`raise exception` with these exact codes in message): `LIMIT_REACHED`, `INVALID_NAME`, `UNKNOWN_EVENT`, `UNKNOWN_PERSON`.
- `mark_shown(p_session uuid, p_no int) returns void` — sets `shown_at = now()` once.
- `submit_answer(p_session uuid, p_no int, p_choice int /* null = timeout */) returns json` → `{is_correct, correct_index}`.
- `use_joker(p_session uuid, p_no int, p_joker text /* 'fifty' | 'crowd' */) returns json` → fifty: `{removed:[i,j]}`; crowd: `{percents:[a,b,c,d]}` (sum 100, removed options 0).
- `finish_game(p_session uuid) returns json` → `{score, total_ms, certificate_no, rank, full_name, role}`.
- `get_leaderboard(p_slug text, p_limit int default 50) returns table(rank int, display_name text, role text, score int, total_ms int)` — best session per player; order score desc, total_ms asc.

Rules (from spec):
- Identity for limit: if `p_person_id` → count sessions of players with that `person_id`; else count sessions where `normalized_name` matches **or** (`device_id` matches and `normalized_name` matches). Limit `events.play_limit`. Also: free-typed name equal (normalized) to an important person's name → `UNKNOWN_PERSON` (must pick from list).
- Question pick: per band (1–4 → base_difficulty 1, 5–7 → 2, 8–10 → 3), random active memes, preferring memes this player hasn't seen; backfill from nearest band.
- Options: correct name + 3 distractors from `meme_confusers` → same `category` → any; all 4 distinct; shuffled; `correct_index` stored server-side only.
- Answer: correct only if `answered_index = correct_index` and `shown_at` not null and `now()-shown_at <= 11.5s`; `answer_ms` = elapsed (timeouts = 10000). Second call returns stored result.
- Jokers: each once per session (`jokers_used`). Crowd: correct gets random 45–70, rest split randomly among remaining non-removed options.
- `finish_game`: score = count correct, `total_ms` = sum answer_ms; assigns next certificate_no from `event_cert_counters`; idempotent.
- SQL `normalize_name(text)` and `short_name(text)` functions mirroring Task 3 (use `lower()` after replacing `'I'→'ı'`, `'İ'→'i'`).

- [ ] **Step 1:** Write `game_rpcs_test.sql` as one `DO $$ … $$` block inside a transaction that is rolled back, seeding a test event (`slug 'test'`, play_limit 3) and 12 memes (4 per band, 2 categories), asserting with `if … then raise exception 'FAIL: <name>'`:
  - `start_game_returns_10_questions_with_4_unique_options`
  - `start_game_hides_answers` (json has no `correct_index`)
  - `start_game_backfills_bands` (delete all band-3 memes → still 10 questions)
  - `limit_by_person` (4th start with same person_id → LIMIT_REACHED)
  - `limit_by_name_across_devices` (same normalized name, different device → 4th fails)
  - `start_game_counts_abandoned_sessions`
  - `free_name_matching_important_person_rejected`
  - `submit_answer_correct_and_wrong`
  - `submit_answer_late_is_wrong` (set shown_at = now() - 12s)
  - `submit_answer_is_idempotent`
  - `joker_once_only`, `crowd_percents_sum_100`
  - `finish_game_assigns_increasing_cert_no`
  - `leaderboard_best_session_short_names`
  Ends with `raise notice 'ALL PASS'`.
- [ ] **Step 2:** Run test (needs migration) → fails (functions missing).
- [ ] **Step 3:** Write and apply `0003_game_rpcs.sql`.
- [ ] **Step 4:** Run test → `ALL PASS`.
- [ ] **Step 5:** Commit `feat(db): oyun RPC'leri ve testleri`.

### Task 5: ERAL seed

**Files:** Create `supabase/migrations/0002_seed_eral.sql` (apply after 0001; may be applied after 0003)

- [ ] **Step 1:** Insert event: slug `eral`, name `ERAL MUN 2026`, primary_color `#C8102E`, host_name_possessive `Çağrı'nın`, sponsor_name `Deniz Tek`, play_limit 3, cert_bands = DEFAULT_BANDS (Task 3) as JSON, reward_text null, is_active true, logo_url = storage URL of `event-assets/eral-mun-2026-logo.jpg` (upload the file from `docs/assets/`).
- [ ] **Step 2:** Important roles + people from `docs/assets/eral-mun-2026-roller.txt`, exact role labels and names as written there, one row per person per role (people appearing under two roles get two rows). `is_sponsor = true` only for Deniz TEK under Head of Entertainment. Store names in title case with Turkish locale ("Deniz Tek", "Elif İlke Sulan").
- [ ] **Step 3:** Normal roles in this order: Delege, Entertainment, Staff, Security, Press, PR, Chair, Under Secretary General. Important roles listed first in the file's order.
- [ ] **Step 4:** Verify: `select get_event('eral')` returns 16 important + 8 normal roles; `select * from get_role_people('eral','Head of Entertainment')` → 4 rows, Deniz Tek full + sponsor, others short.
- [ ] **Step 5:** Commit `feat(db): ERAL MUN 2026 tohum verisi`.

### Task 6: API layer

**Files:** Create `src/lib/api.ts`; Test `src/lib/api.test.ts` (mock `supabase.rpc`)

**Interfaces (Produces):** typed wrappers 1:1 with Task 4: `getEvent(slug): Promise<EventInfo>`, `getRolePeople`, `getRemainingPlays`, `startGame(args): Promise<StartedGame>`, `markShown`, `submitAnswer`, `useJoker`, `finishGame`, `getLeaderboard`. Types `EventInfo`, `Person {personId; displayName; isSponsor}`, `Question {no; imageUrl; options: string[]}`, `StartedGame {sessionId; remainingAfter; questions}`, `AnswerResult {isCorrect; correctIndex}`, `FinishResult {score; totalMs; certificateNo; rank; fullName; role}`. RPC error codes mapped to `class GameError extends Error { code: 'LIMIT_REACHED'|'INVALID_NAME'|'UNKNOWN_EVENT'|'UNKNOWN_PERSON'|'NETWORK' }`.

- [ ] **Step 1:** Tests: snake_case → camelCase mapping for `startGame`; `LIMIT_REACHED` message maps to `GameError` code; network failure → `NETWORK`.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat: tipli API katmanı`.

### Task 7: Story intro + demo scene

**Files:** Create `src/screens/StoryIntro.tsx`, `src/screens/DemoScene.tsx`; Test `src/screens/StoryIntro.test.tsx`

**Interfaces:** `<StoryIntro event={EventInfo} canSkip={boolean} onDone={() => void}>`. `canSkip` = `localStorage['mn_seen_intro_'+slug] === '1'`; set to `'1'` when `onDone` fires.

Pages (exact copy):
1. `{event.host_name_possessive} Meme Yarışmasına Hoş Geldin!` — animated entrance (builder's choice), event logo above.
2. Rules list: `10 soru`, `Her soru 10 saniye`, `2 joker: Doge'un Yardımı ve Reddit Halkı`, `En fazla {play_limit} kere oynayabilirsin`, `Gerçek adını yaz, sertifikana o yazılacak`.
3. `DemoScene`: one fake question auto-answered correctly (orange), then one wrong (gray strike-through, correct turns orange). Uses two bundled images (`public/img/demo-1.png`, `demo-2.png` — any two global meme templates already in the DB; builder copies them).
- Progress bars at top, each page auto-advances after 5 s (demo after it finishes), tap right half = next, left half = back. "Atla" button only if `canSkip`.

- [ ] **Step 1:** Tests: renders `Çağrı'nın Meme Yarışmasına Hoş Geldin!` for a fixture event; tap right advances to rules; "Atla" absent when `canSkip=false`, present and calls `onDone` when true.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat: hikaye tarzı açılış`.

### Task 8: Entry — role → name, play limit

**Files:** Create `src/screens/Entry.tsx`; Test `src/screens/Entry.test.tsx`

**Interfaces:** `<Entry event={EventInfo} onStart={(g: StartedGame, player: {fullNameDisplay: string; role: string}) => void}>`. Consumes `getRolePeople`, `getRemainingPlays`, `startGame`, `getDeviceId`, `isValidFullName`.

- Step A: "Rolün ne?" — important roles first, then normal roles, as big tappable rows.
- Step B (important): list of `displayName`; sponsor row uses `.gold-shine`. Step B (normal): input "Ad Soyad" + warning text `Gerçek adını ve soyadını yaz — sertifikana ve skor tablosuna bu yazılacak.`; button disabled-looking but enabled, shows inline error `Adını ve soyadını yaz` if `!isValidFullName`.
- Before start, show `Kalan hakkın: N`. On `LIMIT_REACHED`: screen `Hakların bitti! Skor tablosuna göz at.` with link to `/:slug/skorlar`. On `UNKNOWN_PERSON`: `Bu isim listede var — rolünü seçip listeden kendini bul.`
- [ ] **Step 1:** Tests: important role shows people list with sponsor having class `gold-shine`; normal role shows input + warning; invalid name shows error and does not call `startGame`; `LIMIT_REACHED` renders limit screen.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat: rol ve isim girişi`.

### Task 9: Quiz screen

**Files:** Create `src/screens/Quiz.tsx`, `public/sfx/ding.ogg`, `public/sfx/vine-boom.mp3` (download once locally from the URLs in the old `QuizScreen.tsx` and commit); Test `src/screens/Quiz.test.tsx`

**Interfaces:** `<Quiz game={StartedGame} event={EventInfo} onFinish={(r: FinishResult) => void}>`. Consumes `markShown`, `submitAnswer`, `useJoker`, `finishGame`, `comboLevel`.

- Preload all 10 images on mount. Per question: call `markShown` on image `onLoad` (or `onError`, showing placeholder `görsel yüklenemedi`), then start the 10 s bar. Timer end → `submitAnswer(…, null)`.
- On tap: lock options immediately, call `submitAnswer`; chosen correct → `.opt-correct`; chosen wrong → `.opt-wrong` and `correct_index` gets `.opt-correct`. Play sound. Advance after 1 s.
- Combo counter from streak; `comboLevel ≥ 1` shows flame animation (size by level).
- Jokers: two buttons "Doge'un Yardımı" (fifty → hide removed options) and "Reddit Halkı" (crowd → show percent bars on options); disabled-looking after use; server is the authority.
- Header: `Soru n / 10`, seconds left; footer: `<Signature sponsorName>`.
- [ ] **Step 1:** Tests (fake timers, mocked api): `timer_starts_after_image_load` (no countdown before `onLoad`); double tap calls `submitAnswer` once; wrong answer → chosen option has `opt-wrong`, correct has `opt-correct`; timeout calls `submitAnswer` with `null`; fifty joker hides 2 options and button can't be used again; after question 10 `finishGame` is called once.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat: oyun ekranı`.

### Task 10: Result, prescription and certificate

**Files:** Create `src/screens/Result.tsx`, `src/canvas/prescription.ts`, `src/canvas/certificate.ts`; Test `src/canvas/canvas.test.ts`, `src/screens/Result.test.tsx`

**Interfaces:**
- `drawPrescription(ctx: CanvasRenderingContext2D, d: {fullName: string; hours: number; date: string; bug: HTMLImageElement}): void` — 1080×1350. White bg; cockroach doctor image top; prescription card below: `Hasta: {fullName}`, big `Doktorun tavsiyesi: {hours} saat sosyal medya`, date, Nova Edge mark.
- `drawCertificate(ctx, d: {format: 'story'|'document'; event: EventInfo; logo: HTMLImageElement; nova: HTMLImageElement; bandImage: HTMLImageElement; title: string; fullName: string; role: string; score: number; certificateNo: number; date: string}): void` — story 1080×1920 (keep key content between y=250 and y=1650), document 2480×1754. Layout per approved mockups (spec §5.6): white bg, event-primary frame and title, orange underline under name, orange score, `No. 0042` (4-digit pad), signature line `{host first name} – Meme Komitesi` (document only), Nova Edge bottom-right.
- `exportCanvas(canvas, filename): Promise<void>` — Web Share API with file if `navigator.canShare({files})`, else download.

Result screen: score `x/10`; 10/10 → confetti in event-primary + orange and gigachad; 0/10 → `wasted-effect` body class + Rickroll (`https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1` iframe); prescription preview; buttons `Hikayede paylaş`, `Belge olarak indir`, `Reçeteyi paylaş`; `Skor tablosunda {rank}. sıradasın` + link; `Kalan hakkın: N` or `Hakların bitti, teşekkürler!`; `reward_text` if set.
- [ ] **Step 1:** Tests: canvas functions called with a mock ctx draw the full name and `No. 0042` (spy on `fillText`); story format keeps all `fillText` y within 250–1650; Result shows `Doktorun tavsiyesi: 3 saat` for score 7; WASTED class added for 0.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Manual: on a phone-sized viewport, download both certificate PNGs and the prescription; check visually against the spec mockups.
- [ ] **Step 6:** Commit `feat: sonuç, reçete ve sertifika`.

### Task 11: Leaderboard + game route wiring

**Files:** Create `src/screens/Leaderboard.tsx`, `src/screens/GameRoute.tsx`; Modify `src/App.tsx`

**Interfaces:** `GameRoute` loads `getEvent(slug)` → `StoryIntro` → `Entry` → `Quiz` → `Result`; wraps with `EventTheme`. `Leaderboard` at `/:slug/skorlar`, refreshes every 15 s, top 50, highlights rank 1–3.
- [ ] **Step 1:** Test: unknown slug shows `Böyle bir etkinlik yok.`; full flow with mocked api reaches Result.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat: skor tablosu ve akış`.

### Task 12: Minimal admin panel

**Files:** Create `src/admin/AdminApp.tsx`, `Login.tsx`, `Memes.tsx`, `Players.tsx`

**Interfaces:** Direct table access via supabase-js as authenticated admin (RLS `is_admin()`).
- Login: email + password (`signInWithPassword`); non-admin sees `Yetkin yok.`
- Memes: list (image thumb, name, category, base_difficulty, active, answer count + correct % from `session_questions`), add/edit form, image upload to bucket `memes` (resize client-side to max 720px wide, WebP via canvas), confusers multi-select, button `imgflip'ten içe aktar` (fetch `https://api.imgflip.com/get_memes`, insert those not already present by name, category `global`, base_difficulty 2, `image_url` = imgflip URL).
- Players: per event table (full name, role, sessions, best score, cert numbers), search by certificate number, `+1 hak ver` button that increments `players.bonus_plays int default 0`; the limit in Task 4 becomes `play_limit + bonus_plays` (new migration `0004_bonus_plays.sql` updates `get_remaining_plays` and `start_game`).
- Admin accounts: Mustafa creates two users in Supabase dashboard (Auth → Users) and runs `insert into admins(user_id) select id from auth.users where email in ('…','…');`.
- [ ] **Step 1:** Add `0004_bonus_plays.sql` + test `bonus_plays_extend_limit` → fail → implement → `ALL PASS`.
- [ ] **Step 2:** Implement panel screens; manual check: non-admin blocked, upload shows in game, imgflip import adds ~100 memes once (second click adds 0).
- [ ] **Step 3:** Commit `feat(admin): minimal panel`.

### Task 13: Turkish meme seed list (content)

**Files:** Create `docs/meme-seed-tr.md`

- [ ] **Step 1:** 50–60 Turkish meme candidates in a table: `ad (doğru cevap)`, `kaynak (dizi/film/olay)`, `kategori`, `önerilen zorluk 1/2/3`, `karıştırıcı adaylar`. Roughly 20 kolay / 20 orta / 15 zor. Exclude politicians, political events, sexual or hateful content.
- [ ] **Step 2:** Mustafa reviews, then uploads images through the panel. Game needs ≥ 4 memes per band (12 total) to run; target ≥ 60 incl. global.
- [ ] **Step 3:** Commit `docs: Türk meme tohum listesi`.

### Task 14: README, deploy, final check

**Files:** Modify `README.md`

- [ ] **Step 1:** README: what it is, how to add a new event (SQL template for now), env vars, migrations order, admin account setup, credits "Nova Edge".
- [ ] **Step 2:** Vercel project: set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; deploy; `/` redirects to `/eral`.
- [ ] **Step 3:** Run `npm test`, `npm run build`, `npm run lint`, and `supabase/tests/game_rpcs_test.sql` → all pass.
- [ ] **Step 4:** On a real phone: full flow 3 times with the same name → 4th blocked; sponsor gold name visible; both certificates share to Instagram; leaderboard shows short names.
- [ ] **Step 5:** Commit `docs: README v2`.
