-- ═════════════════════════════════════════════════════════════
--  Medya hattı — docs/superpowers/plans/…-medya-hatti-ek.md
--  needs_review: hat emin olamadı, panelde "İncele" kuyruğunda bekler.
--  pipeline_note: seçilen kaynak URL, saniye, eşleşme skoru, yöntem.
-- ═════════════════════════════════════════════════════════════
alter table public.memes
  add column needs_review  boolean not null default false,
  add column pipeline_note text;
