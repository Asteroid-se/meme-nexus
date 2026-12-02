-- ═════════════════════════════════════════════════════════════
--  Oyun RPC testleri. SQL Editor'da (veya MCP execute_sql) tamamını çalıştır.
--  Her şey bir transaction içinde ve sonunda geri alınır (rollback).
--  Başarılıysa "ALL PASS" notice'i görünür; bir test kırılırsa
--  'FAIL: <test adı>' hatasıyla durur.
-- ═════════════════════════════════════════════════════════════
begin;

do $$
declare
  ev uuid;
  r_imp uuid;
  r_norm uuid;
  person uuid;
  sponsor uuid;
  g json;
  q json;
  s uuid;
  s2 uuid;
  res json;
  ci int;
  n int;
  i int;
  ok boolean;
  c1 int;
  c2 int;
  msg text;
begin
  -- ── Kurulum ──────────────────────────────────────────────
  insert into events (slug, name, host_name_possessive, play_limit, cert_bands)
  values ('test', 'Test Etkinliği', 'Testin', 3, '[]') returning id into ev;

  insert into event_roles (event_id, name, is_important, sort_order)
  values (ev, 'Başkan', true, 1) returning id into r_imp;
  insert into event_roles (event_id, name, is_important, sort_order)
  values (ev, 'Delege', false, 100) returning id into r_norm;

  insert into event_role_people (event_id, role_id, full_name, normalized_name, is_sponsor)
  values (ev, r_imp, 'Ayşe Yıldız', normalize_name('Ayşe Yıldız'), false) returning id into person;
  insert into event_role_people (event_id, role_id, full_name, normalized_name, is_sponsor)
  values (ev, r_imp, 'Deniz Tek', normalize_name('Deniz Tek'), true) returning id into sponsor;

  -- 12 meme: her bantta 4, iki kategori
  for i in 1..12 loop
    insert into memes (name, category, base_difficulty, image_url)
    values ('__test meme ' || i, case when i % 2 = 0 then '__c1' else '__c2' end,
            ((i - 1) / 4) + 1, 'https://example.com/' || i || '.png');
  end loop;
  -- Diğer (gerçek) memeler testleri etkilemesin
  update memes set is_active = false where name not like '\_\_test meme %';

  -- ── normalize / short name ───────────────────────────────
  if normalize_name('  elif  İLKE sulan ') <> 'elif ilke sulan' then raise exception 'FAIL: normalize_name'; end if;
  if normalize_name('IŞIK') <> 'ışık' then raise exception 'FAIL: normalize_name_dotless'; end if;
  if short_name('Elif İlke SULAN') <> 'Elif İlke S.' then raise exception 'FAIL: short_name'; end if;
  if short_name('deniz tek') <> 'Deniz T.' then raise exception 'FAIL: short_name_lower'; end if;
  if title_case_tr('toygar ege IŞIKCILAR') <> 'Toygar Ege Işıkcılar' then raise exception 'FAIL: title_case_tr'; end if;

  -- ── start_game_returns_10_questions_with_4_unique_options ─
  g := start_game('test', 'Delege', null, 'Test Oyuncu', 'dev-1');
  if json_array_length(g -> 'questions') <> 10 then raise exception 'FAIL: start_game_returns_10_questions_with_4_unique_options (count)'; end if;
  for q in select * from json_array_elements(g -> 'questions') loop
    select count(distinct x) into n from json_array_elements_text(q -> 'options') x;
    if n <> 4 or json_array_length(q -> 'options') <> 4 then
      raise exception 'FAIL: start_game_returns_10_questions_with_4_unique_options (options %)', q -> 'options';
    end if;
  end loop;
  select count(distinct value ->> 'image_url') into n from json_array_elements(g -> 'questions');
  if n <> 10 then raise exception 'FAIL: start_game_returns_10_questions_with_4_unique_options (repeat memes: %)', n; end if;
  -- bantlar: 1-4 kolay, 5-7 orta, 8-10 zor
  select count(*) into n
  from session_questions sq join memes m on m.id = sq.meme_id
  where sq.session_id = (g ->> 'session_id')::uuid
    and m.base_difficulty <> case when sq.no <= 4 then 1 when sq.no <= 7 then 2 else 3 end;
  if n <> 0 then raise exception 'FAIL: start_game_bands (% off-band)', n; end if;
  if (g ->> 'remaining_after')::int <> 2 then raise exception 'FAIL: start_game_remaining_after'; end if;

  -- ── start_game_hides_answers ─────────────────────────────
  if g::text ilike '%correct%' or g::text ilike '%meme_id%' then raise exception 'FAIL: start_game_hides_answers'; end if;

  -- ── start_game_counts_abandoned_sessions ─────────────────
  -- (yukarıdaki oyun hiç bitirilmedi)
  if get_remaining_plays('test', 'dev-other', null, '  test   OYUNCU ') <> 2 then
    raise exception 'FAIL: start_game_counts_abandoned_sessions';
  end if;

  -- ── limit_by_person ──────────────────────────────────────
  for i in 1..3 loop
    perform start_game('test', 'Başkan', person, null, 'dev-p' || i);
  end loop;
  begin
    perform start_game('test', 'Başkan', person, null, 'dev-p4');
    raise exception 'FAIL: limit_by_person';
  exception when others then
    if sqlerrm not like '%LIMIT_REACHED%' then raise exception 'FAIL: limit_by_person (%)', sqlerrm; end if;
  end;
  if get_remaining_plays('test', 'x', person, null) <> 0 then raise exception 'FAIL: limit_by_person (remaining)'; end if;

  -- ── limit_by_name_across_devices ─────────────────────────
  perform start_game('test', 'Delege', null, 'Can Demir', 'dev-a');
  perform start_game('test', 'Delege', null, '  CAN   demir', 'dev-b');
  perform start_game('test', 'Delege', null, 'can DEMİR', 'dev-c');
  begin
    perform start_game('test', 'Delege', null, 'Can Demir', 'dev-d');
    raise exception 'FAIL: limit_by_name_across_devices';
  exception when others then
    if sqlerrm not like '%LIMIT_REACHED%' then raise exception 'FAIL: limit_by_name_across_devices (%)', sqlerrm; end if;
  end;

  -- ── bonus_plays_extend_limit (0004) ──────────────────────
  update players set bonus_plays = 1 where event_id = ev and normalized_name = 'can demir';
  if get_remaining_plays('test', 'dev-d', null, 'Can Demir') <> 1 then raise exception 'FAIL: bonus_plays_extend_limit (remaining)'; end if;
  perform start_game('test', 'Delege', null, 'Can Demir', 'dev-d');
  begin
    perform start_game('test', 'Delege', null, 'Can Demir', 'dev-e');
    raise exception 'FAIL: bonus_plays_extend_limit';
  exception when others then
    if sqlerrm not like '%LIMIT_REACHED%' then raise exception 'FAIL: bonus_plays_extend_limit (%)', sqlerrm; end if;
  end;

  -- ── free_name_matching_important_person_rejected ─────────
  begin
    perform start_game('test', 'Delege', null, 'ayşe   YILDIZ', 'dev-x');
    raise exception 'FAIL: free_name_matching_important_person_rejected';
  exception when others then
    if sqlerrm not like '%UNKNOWN_PERSON%' then raise exception 'FAIL: free_name_matching_important_person_rejected (%)', sqlerrm; end if;
  end;
  -- önemli rol + serbest isim de reddedilir
  begin
    perform start_game('test', 'Başkan', null, 'Bambaşka Biri', 'dev-x');
    raise exception 'FAIL: important_role_requires_person';
  exception when others then
    if sqlerrm not like '%UNKNOWN_PERSON%' then raise exception 'FAIL: important_role_requires_person (%)', sqlerrm; end if;
  end;

  -- ── invalid name / unknown event ─────────────────────────
  begin
    perform start_game('test', 'Delege', null, 'Deniz', 'dev-x');
    raise exception 'FAIL: invalid_name';
  exception when others then
    if sqlerrm not like '%INVALID_NAME%' then raise exception 'FAIL: invalid_name (%)', sqlerrm; end if;
  end;
  begin
    perform start_game('yok-boyle-bir-sey', 'Delege', null, 'Deniz Kaya', 'dev-x');
    raise exception 'FAIL: unknown_event';
  exception when others then
    if sqlerrm not like '%UNKNOWN_EVENT%' then raise exception 'FAIL: unknown_event (%)', sqlerrm; end if;
  end;

  -- ── submit_answer_correct_and_wrong ──────────────────────
  g := start_game('test', 'Delege', null, 'Mert Kaya', 'dev-m');
  s := (g ->> 'session_id')::uuid;

  perform mark_shown(s, 1);
  select correct_index into ci from session_questions where session_id = s and no = 1;
  res := submit_answer(s, 1, ci);
  if (res ->> 'is_correct')::boolean is not true or (res ->> 'correct_index')::int <> ci then
    raise exception 'FAIL: submit_answer_correct_and_wrong (correct) %', res;
  end if;

  perform mark_shown(s, 2);
  select correct_index into ci from session_questions where session_id = s and no = 2;
  res := submit_answer(s, 2, (ci + 1) % 4);
  if (res ->> 'is_correct')::boolean is not false or (res ->> 'correct_index')::int <> ci then
    raise exception 'FAIL: submit_answer_correct_and_wrong (wrong) %', res;
  end if;

  -- ── submit_answer_is_idempotent ──────────────────────────
  select correct_index into ci from session_questions where session_id = s and no = 1;
  res := submit_answer(s, 1, (ci + 1) % 4);
  if (res ->> 'is_correct')::boolean is not true then raise exception 'FAIL: submit_answer_is_idempotent'; end if;
  select answered_index into n from session_questions where session_id = s and no = 1;
  if n <> ci then raise exception 'FAIL: submit_answer_is_idempotent (stored changed)'; end if;

  -- ── submit_answer_late_is_wrong ──────────────────────────
  perform mark_shown(s, 3);
  update session_questions set shown_at = now() - interval '12 seconds' where session_id = s and no = 3;
  select correct_index into ci from session_questions where session_id = s and no = 3;
  res := submit_answer(s, 3, ci);
  if (res ->> 'is_correct')::boolean is not false then raise exception 'FAIL: submit_answer_late_is_wrong'; end if;

  -- cevap mark_shown olmadan gelirse yanlış sayılır
  select correct_index into ci from session_questions where session_id = s and no = 10;
  -- (soru 10'u en sona saklıyoruz; burada sadece 9'u kontrol et)
  select correct_index into ci from session_questions where session_id = s and no = 9;
  res := submit_answer(s, 9, ci);
  if (res ->> 'is_correct')::boolean is not false then raise exception 'FAIL: submit_answer_without_shown_is_wrong'; end if;

  -- mark_shown yalnızca bir kez ayarlar
  perform mark_shown(s, 4);
  update session_questions set shown_at = now() - interval '3 seconds' where session_id = s and no = 4;
  perform mark_shown(s, 4);
  select count(*) into n from session_questions where session_id = s and no = 4 and shown_at < now() - interval '2 seconds';
  if n <> 1 then raise exception 'FAIL: mark_shown_once'; end if;

  -- ── joker_once_only + crowd_percents_sum_100 ─────────────
  res := use_joker(s, 4, 'fifty');
  select correct_index into ci from session_questions where session_id = s and no = 4;
  if json_array_length(res -> 'removed') <> 2 then raise exception 'FAIL: joker_fifty_removes_two'; end if;
  if exists (select 1 from json_array_elements_text(res -> 'removed') x where x::int = ci) then
    raise exception 'FAIL: joker_fifty_keeps_correct';
  end if;
  begin
    perform use_joker(s, 5, 'fifty');
    raise exception 'FAIL: joker_once_only';
  exception when others then
    if sqlerrm not like '%JOKER_USED%' then raise exception 'FAIL: joker_once_only (%)', sqlerrm; end if;
  end;

  res := use_joker(s, 4, 'crowd');
  select sum(x::int) into n from json_array_elements_text(res -> 'percents') x;
  if n <> 100 or json_array_length(res -> 'percents') <> 4 then raise exception 'FAIL: crowd_percents_sum_100 (%)', res; end if;
  -- elenen şıklar 0
  select count(*) into n
  from session_questions sq, unnest(sq.removed_indexes) r
  where sq.session_id = s and sq.no = 4 and (res -> 'percents' ->> r::int)::int <> 0;
  if n <> 0 then raise exception 'FAIL: crowd_removed_are_zero (%)', res; end if;
  if ((res -> 'percents' ->> ci)::int) not between 45 and 70 then raise exception 'FAIL: crowd_correct_range (%)', res; end if;
  begin
    perform use_joker(s, 6, 'crowd');
    raise exception 'FAIL: joker_once_only (crowd)';
  exception when others then
    if sqlerrm not like '%JOKER_USED%' then raise exception 'FAIL: joker_once_only crowd (%)', sqlerrm; end if;
  end;

  -- ── finish_game_assigns_increasing_cert_no ───────────────
  res := finish_game(s);
  c1 := (res ->> 'certificate_no')::int;
  if (res ->> 'score')::int <> 1 then raise exception 'FAIL: finish_game_score (%)', res; end if;
  if (res ->> 'full_name') <> 'Mert Kaya' or (res ->> 'role') <> 'Delege' then raise exception 'FAIL: finish_game_identity (%)', res; end if;
  if (res ->> 'total_ms')::int < 60000 then raise exception 'FAIL: finish_game_total_ms_counts_unanswered (%)', res; end if;
  if (finish_game(s) ->> 'certificate_no')::int <> c1 then raise exception 'FAIL: finish_game_idempotent'; end if;

  s2 := (g ->> 'session_id')::uuid;
  g := start_game('test', 'Delege', null, 'Zeynep Ak', 'dev-z');
  s2 := (g ->> 'session_id')::uuid;
  for i in 1..10 loop
    perform mark_shown(s2, i);
    select correct_index into ci from session_questions where session_id = s2 and no = i;
    perform submit_answer(s2, i, ci);
  end loop;
  res := finish_game(s2);
  c2 := (res ->> 'certificate_no')::int;
  if c2 <= c1 then raise exception 'FAIL: finish_game_assigns_increasing_cert_no (% <= %)', c2, c1; end if;
  if (res ->> 'score')::int <> 10 or (res ->> 'rank')::int <> 1 then raise exception 'FAIL: finish_game_perfect_rank (%)', res; end if;
  if (select combo_max from game_sessions where id = s2) <> 10 then raise exception 'FAIL: combo_max'; end if;

  -- cevap bittikten sonra joker kullanılamaz
  begin
    perform use_joker(s2, 1, 'fifty');
    raise exception 'FAIL: joker_after_finish';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- ── leaderboard_best_session_short_names ─────────────────
  -- Mert ikinci oyununda daha iyi skor alsın → tablo en iyiyi göstermeli
  g := start_game('test', 'Delege', null, 'mert kaya', 'dev-m');
  s := (g ->> 'session_id')::uuid;
  for i in 1..5 loop
    perform mark_shown(s, i);
    select correct_index into ci from session_questions where session_id = s and no = i;
    perform submit_answer(s, i, ci);
  end loop;
  perform finish_game(s);
  -- sponsor da oynasın
  g := start_game('test', 'Başkan', sponsor, null, 'dev-s');
  perform finish_game((g ->> 'session_id')::uuid);

  select count(*) into n from get_leaderboard('test') where display_name = 'Mert K.';
  if n <> 1 then raise exception 'FAIL: leaderboard_best_session_short_names (mert rows %)', n; end if;
  if not exists (select 1 from get_leaderboard('test') where display_name = 'Mert K.' and score = 5) then
    raise exception 'FAIL: leaderboard_best_session_short_names (best)';
  end if;
  if exists (select 1 from get_leaderboard('test') where display_name like '%Kaya%' or display_name like '%Zeynep Ak%') then
    raise exception 'FAIL: leaderboard_best_session_short_names (full name leaked)';
  end if;
  if not exists (select 1 from get_leaderboard('test') where display_name = 'Deniz Tek') then
    raise exception 'FAIL: leaderboard_sponsor_full_name';
  end if;
  if (select display_name from get_leaderboard('test') where rank = 1) <> 'Zeynep A.' then
    raise exception 'FAIL: leaderboard_order';
  end if;
  -- bitirilmemiş oyunlar tabloda yok
  if exists (select 1 from get_leaderboard('test') where display_name = 'Test O.') then
    raise exception 'FAIL: leaderboard_only_finished';
  end if;

  -- ── get_role_people ──────────────────────────────────────
  if (select display_name from get_role_people('test', 'Başkan') where is_sponsor) <> 'Deniz Tek' then
    raise exception 'FAIL: role_people_sponsor_full';
  end if;
  if (select display_name from get_role_people('test', 'Başkan') where not is_sponsor) <> 'Ayşe Y.' then
    raise exception 'FAIL: role_people_short';
  end if;

  -- ── get_event ────────────────────────────────────────────
  res := get_event('test');
  if json_array_length(res -> 'roles') <> 2 or (res -> 'roles' -> 0 ->> 'name') <> 'Başkan' then
    raise exception 'FAIL: get_event_roles (%)', res -> 'roles';
  end if;

  -- ── video memeler (0005) ─────────────────────────────────
  -- video_meme_requires_both_clips
  begin
    insert into memes (name, category, base_difficulty, image_url, media_type, video_url)
    values ('__test video eksik', '__c1', 1, 'https://example.com/p.webp', 'video', 'https://example.com/s.mp4');
    raise exception 'FAIL: video_meme_requires_both_clips';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- tüm test memelerini video yap → her soru video olur
  update memes set media_type = 'video',
                   video_url  = 'https://example.com/setup-' || name || '.mp4',
                   reveal_url = 'https://example.com/reveal-' || name || '.mp4',
                   prompt     = case when base_difficulty = 1 then 'Özel soru?' end
   where name like '\_\_test meme %';
  g := start_game('test', 'Delege', null, 'Video Oyuncu', 'dev-v');
  s := (g ->> 'session_id')::uuid;

  -- start_game_hides_reveal_url
  if g::text ilike '%reveal%' then raise exception 'FAIL: start_game_hides_reveal_url'; end if;
  if (g -> 'questions' -> 0 ->> 'media_type') <> 'video' or (g -> 'questions' -> 0 ->> 'video_url') not like '%setup-%' then
    raise exception 'FAIL: start_game_returns_video_fields (%)', g -> 'questions' -> 0;
  end if;
  if (g -> 'questions' -> 0 ->> 'prompt') <> 'Özel soru?' then raise exception 'FAIL: start_game_returns_prompt'; end if;

  -- submit_answer_returns_reveal_url
  perform mark_shown(s, 1);
  select correct_index into ci from session_questions where session_id = s and no = 1;
  res := submit_answer(s, 1, ci);
  if (res ->> 'reveal_url') not like '%reveal-%' then raise exception 'FAIL: submit_answer_returns_reveal_url (%)', res; end if;
  -- tekrar gönderimde de döner
  if (submit_answer(s, 1, ci) ->> 'reveal_url') not like '%reveal-%' then raise exception 'FAIL: submit_answer_returns_reveal_url_idempotent'; end if;
  update memes set media_type = 'image', video_url = null, reveal_url = null, prompt = null where name like '\_\_test meme %';

  -- ── start_game_backfills_bands ───────────────────────────
  delete from memes where name like '\_\_test meme %' and base_difficulty = 3;
  g := start_game('test', 'Delege', null, 'Ece Bant', 'dev-e');
  if json_array_length(g -> 'questions') <> 10 then raise exception 'FAIL: start_game_backfills_bands (count)'; end if;
  for q in select * from json_array_elements(g -> 'questions') loop
    select count(distinct x) into n from json_array_elements_text(q -> 'options') x;
    if n <> 4 then raise exception 'FAIL: start_game_backfills_bands (options %)', q -> 'options'; end if;
  end loop;

  raise notice 'ALL PASS';
end $$;

rollback;
