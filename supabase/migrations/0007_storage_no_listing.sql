-- ═════════════════════════════════════════════════════════════
--  Cevap klipleri (reveal-<rastgele>.mp4) tahmin edilemesin diye
--  bucket listelemesi yalnız admin'e açık. Public bucket dosyaları
--  /object/public/... adresinden politikasız okunmaya devam eder.
-- ═════════════════════════════════════════════════════════════
drop policy if exists "public read memes/event-assets" on storage.objects;
create policy "admin read memes/event-assets" on storage.objects
  for select to authenticated using (bucket_id in ('memes', 'event-assets') and public.is_admin());
