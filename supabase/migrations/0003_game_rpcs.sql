-- ═════════════════════════════════════════════════════════════
--  Meme Nexus v2 — oyun RPC'leri
--  Hepsi security definer; tarayıcı doğru cevabı ancak cevapladıktan
--  sonra (submit_answer dönüşünde) görür.
--  Hata kodları exception mesajında: UNKNOWN_EVENT, UNKNOWN_PERSON,
--  INVALID_NAME, LIMIT_REACHED (+ dahili: NOT_ENOUGH_MEMES, JOKER_USED,
--  ALREADY_ANSWERED, SESSION_FINISHED, UNKNOWN_SESSION, UNKNOWN_JOKER).
-- ═════════════════════════════════════════════════════════════

-- ─── İsim yardımcıları (src/lib/text.ts ile aynı kurallar) ───
create or replace function public.normalize_name(s text)
returns text
language sql
immutable
set search_path = public
as $$
  select lower(replace(replace(
           regexp_replace(regexp_replace(coalesce(s, ''), '\s+', ' ', 'g'), '^ | $', '', 'g'),
         'I', 'ı'), 'İ', 'i'));
$$;

create or replace function public.title_case_tr(s text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(string_agg(
           (select string_agg(upper(replace(replace(left(p, 1), 'i', 'İ'), 'ı', 'I')) || substr(p, 2), '-' order by po)
              from unnest(string_to_array(w, '-')) with ordinality as t(p, po)),
           ' ' order by wo), '')
  from unnest(string_to_array(public.normalize_name(s), ' ')) with ordinality as u(w, wo)
  where w <> '';
$$;

create or replace function public.short_name(s text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  w text[] := string_to_array(public.title_case_tr(s), ' ');
  n int := coalesce(array_length(w, 1), 0);
begin
  if n < 2 then
    return array_to_string(w, ' ');
  end if;
  return array_to_string(w[1:n - 1], ' ') || ' ' || left(w[n], 1) || '.';
end;
$$;

create or replace function public.is_valid_full_name(s text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(length(c) <= 60
         and c ~ '^[[:alpha:]][[:alpha:]-]*[[:alpha:]]( [[:alpha:]][[:alpha:]-]*[[:alpha:]])+$', false)
  from (select regexp_replace(regexp_replace(coalesce(s, ''), '\s+', ' ', 'g'), '^ | $', '', 'g') as c) x;
$$;

-- ─── Dahili: bir etkinlikte oyuncu başına en iyi oyun + sıra ─
create or replace function public._event_ranking(p_event uuid)
returns table (player_id uuid, rank int, score int, total_ms int, role text, finished_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with best as (
    select distinct on (gs.player_id) gs.player_id, gs.score, gs.total_ms, gs.role, gs.finished_at
    from game_sessions gs
    where gs.event_id = p_event and gs.finished_at is not null
    order by gs.player_id, gs.score desc, gs.total_ms asc, gs.finished_at asc
  )
  select b.player_id,
         (rank() over (order by b.score desc, b.total_ms asc))::int,
         b.score, b.total_ms, b.role, b.finished_at
  from best b;
$$;

-- Dahili: oyuncunun kalan hakkı
create or replace function public._remaining_for(p_event events, p_norm text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select greatest(0, p_event.play_limit - coalesce((
    select count(*)::int
    from game_sessions gs join players p on p.id = gs.player_id
    where p.event_id = p_event.id and p.normalized_name = p_norm), 0));
$$;

-- ─── get_event ───────────────────────────────────────────────
create or replace function public.get_event(p_slug text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e events;
begin
  select * into e from events where slug = p_slug and is_active;
  if not found then
    raise exception 'UNKNOWN_EVENT';
  end if;
  return json_build_object(
    'id', e.id, 'slug', e.slug, 'name', e.name, 'logo_url', e.logo_url,
    'primary_color', e.primary_color, 'host_name_possessive', e.host_name_possessive,
    'sponsor_name', e.sponsor_name, 'reward_text', e.reward_text,
    'play_limit', e.play_limit, 'cert_bands', e.cert_bands,
    'roles', (select coalesce(json_agg(json_build_object('name', r.name, 'is_important', r.is_important)
                                       order by r.is_important desc, r.sort_order, r.name), '[]'::json)
              from event_roles r where r.event_id = e.id));
end;
$$;

-- ─── get_role_people ─────────────────────────────────────────
create or replace function public.get_role_people(p_slug text, p_role text)
returns table (person_id uuid, display_name text, is_sponsor boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.id,
         case when p.is_sponsor then p.full_name else public.short_name(p.full_name) end,
         p.is_sponsor
  from event_role_people p
  join event_roles r on r.id = p.role_id
  join events e on e.id = r.event_id
  where e.slug = p_slug and e.is_active and r.name = p_role
  order by p.sort_order, p.full_name;
$$;

-- ─── get_remaining_plays ─────────────────────────────────────
create or replace function public.get_remaining_plays(p_slug text, p_device_id text, p_person_id uuid, p_full_name text)
returns int
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e events;
  v_norm text;
begin
  select * into e from events where slug = p_slug and is_active;
  if not found then
    raise exception 'UNKNOWN_EVENT';
  end if;
  if p_person_id is not null then
    select normalized_name into v_norm from event_role_people where id = p_person_id and event_id = e.id;
    if v_norm is null then
      raise exception 'UNKNOWN_PERSON';
    end if;
  else
    v_norm := public.normalize_name(p_full_name);
  end if;
  return public._remaining_for(e, v_norm);
end;
$$;

-- ─── start_game ──────────────────────────────────────────────
create or replace function public.start_game(p_slug text, p_role text, p_person_id uuid, p_full_name text, p_device_id text)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e        events;
  r        event_roles;
  pr       event_role_people;
  pl       players;
  v_norm   text;
  v_full   text;
  v_person uuid;
  v_spon   boolean := false;
  v_left   int;
  sid      uuid;
  v_no     int;
  v_band   int;
  m        memes;
  opts     text[];
begin
  select * into e from events where slug = p_slug and is_active;
  if not found then
    raise exception 'UNKNOWN_EVENT';
  end if;

  select * into r from event_roles where event_id = e.id and name = p_role;
  if not found then
    raise exception 'UNKNOWN_PERSON';
  end if;

  if p_person_id is not null then
    select * into pr from event_role_people where id = p_person_id and event_id = e.id and role_id = r.id;
    if not found then
      raise exception 'UNKNOWN_PERSON';
    end if;
    v_norm := pr.normalized_name;
    v_full := pr.full_name;
    v_person := pr.id;
    v_spon := pr.is_sponsor;
  else
    if r.is_important then
      raise exception 'UNKNOWN_PERSON';
    end if;
    if not public.is_valid_full_name(p_full_name) then
      raise exception 'INVALID_NAME';
    end if;
    v_norm := public.normalize_name(p_full_name);
    v_full := public.title_case_tr(p_full_name);
    if exists (select 1 from event_role_people where event_id = e.id and normalized_name = v_norm) then
      raise exception 'UNKNOWN_PERSON';
    end if;
  end if;

  -- Oyuncuyu bul/oluştur. on conflict … do update satırı kilitler:
  -- aynı isimle eşzamanlı iki başlatma sırayla işlenir.
  insert into players (event_id, full_name, normalized_name, person_id, is_sponsor, last_device_id)
  values (e.id, v_full, v_norm, v_person, v_spon, left(p_device_id, 100))
  on conflict (event_id, normalized_name) do update
    set last_device_id = excluded.last_device_id,
        person_id      = coalesce(excluded.person_id, players.person_id),
        is_sponsor     = players.is_sponsor or excluded.is_sponsor,
        full_name      = case when excluded.person_id is not null then excluded.full_name else players.full_name end
  returning * into pl;

  v_left := public._remaining_for(e, v_norm);
  if v_left <= 0 then
    raise exception 'LIMIT_REACHED';
  end if;

  insert into game_sessions (event_id, player_id, role, device_id)
  values (e.id, pl.id, r.name, left(p_device_id, 100))
  returning id into sid;

  for v_no in 1..10 loop
    v_band := case when v_no <= 4 then 1 when v_no <= 7 then 2 else 3 end;

    -- Öncelik: bu oyunda çıkmamış → banda en yakın → oyuncunun görmediği → rastgele
    select mm.* into m
    from memes mm
    where mm.is_active
    order by
      exists (select 1 from session_questions sq where sq.session_id = sid and sq.meme_id = mm.id),
      abs(mm.base_difficulty - v_band),
      exists (select 1 from session_questions sq join game_sessions gs on gs.id = sq.session_id
              where gs.player_id = pl.id and gs.id <> sid and sq.meme_id = mm.id),
      random()
    limit 1;
    if not found then
      raise exception 'NOT_ENOUGH_MEMES';
    end if;

    -- Şıklar: karıştırıcılar → aynı kategori → herhangi biri; isimler benzersiz
    select array_agg(nm) into opts
    from (
      select nm
      from (
        select distinct on (c.nm) c.nm, c.pri
        from (
          select c2.name as nm, 1 as pri
            from meme_confusers mc join memes c2 on c2.id = mc.confuser_id
            where mc.meme_id = m.id
          union all
          select name, 2 from memes where category = m.category and id <> m.id and is_active
          union all
          select name, 3 from memes where id <> m.id
        ) c
        where public.normalize_name(c.nm) <> public.normalize_name(m.name)
        order by c.nm, c.pri
      ) d
      order by pri, random()
      limit 3
    ) x;

    if coalesce(array_length(opts, 1), 0) < 3 then
      raise exception 'NOT_ENOUGH_MEMES';
    end if;

    select array_agg(o order by random()) into opts from unnest(opts || m.name) o;

    insert into session_questions (session_id, no, meme_id, options, correct_index)
    values (sid, v_no, m.id, opts, array_position(opts, m.name) - 1);
  end loop;

  return json_build_object(
    'session_id', sid,
    'remaining_after', v_left - 1,
    'questions', (
      select json_agg(json_build_object('no', sq.no, 'image_url', mm.image_url, 'options', sq.options) order by sq.no)
      from session_questions sq join memes mm on mm.id = sq.meme_id
      where sq.session_id = sid));
end;
$$;

-- ─── mark_shown ──────────────────────────────────────────────
create or replace function public.mark_shown(p_session uuid, p_no int)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update session_questions sq
     set shown_at = now()
    from game_sessions gs
   where gs.id = sq.session_id
     and sq.session_id = p_session and sq.no = p_no
     and sq.shown_at is null and sq.is_correct is null
     and gs.finished_at is null;
$$;

-- ─── submit_answer ───────────────────────────────────────────
create or replace function public.submit_answer(p_session uuid, p_no int, p_choice int)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  q       session_questions;
  v_el    numeric;
  v_ok    boolean;
  v_ms    int;
  v_pick  int := case when p_choice between 0 and 3 then p_choice end;
begin
  select * into q from session_questions where session_id = p_session and no = p_no for update;
  if not found then
    raise exception 'UNKNOWN_SESSION';
  end if;

  -- İkinci gönderim: kayıtlı sonucu döndür
  if q.is_correct is not null then
    return json_build_object('is_correct', q.is_correct, 'correct_index', q.correct_index);
  end if;

  if q.shown_at is not null then
    v_el := extract(epoch from (now() - q.shown_at)) * 1000;
  end if;

  v_ok := v_pick is not null and v_pick = q.correct_index and v_el is not null and v_el <= 11500;
  v_ms := case when v_pick is null or v_el is null then 10000 else least(greatest(v_el, 0), 10000)::int end;

  update session_questions
     set answered_index = v_pick, is_correct = v_ok, answer_ms = v_ms
   where session_id = p_session and no = p_no;

  return json_build_object('is_correct', v_ok, 'correct_index', q.correct_index);
end;
$$;

-- ─── use_joker ───────────────────────────────────────────────
create or replace function public.use_joker(p_session uuid, p_no int, p_joker text)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s        game_sessions;
  q        session_questions;
  v_rm     smallint[];
  v_wrong  int[];
  v_pcts   int[] := array[0, 0, 0, 0];
  v_corr   int;
  v_rest   int;
  v_w      numeric[];
  v_sum    numeric;
  v_give   int;
  i        int;
begin
  if p_joker not in ('fifty', 'crowd') then
    raise exception 'UNKNOWN_JOKER';
  end if;

  select * into s from game_sessions where id = p_session for update;
  if not found then
    raise exception 'UNKNOWN_SESSION';
  end if;
  if s.finished_at is not null then
    raise exception 'SESSION_FINISHED';
  end if;
  if p_joker = any (s.jokers_used) then
    raise exception 'JOKER_USED';
  end if;

  select * into q from session_questions where session_id = p_session and no = p_no for update;
  if not found then
    raise exception 'UNKNOWN_SESSION';
  end if;
  if q.is_correct is not null then
    raise exception 'ALREADY_ANSWERED';
  end if;

  update game_sessions set jokers_used = array_append(jokers_used, p_joker) where id = p_session;

  if p_joker = 'fifty' then
    select array_agg(x) into v_rm
    from (select x::smallint as x from generate_series(0, 3) x
          where x <> q.correct_index and not (x = any (q.removed_indexes))
          order by random() limit 2) t;
    v_rm := coalesce(v_rm, '{}');
    update session_questions set removed_indexes = removed_indexes || v_rm
     where session_id = p_session and no = p_no;
    return json_build_object('removed', (select json_agg(x order by x) from unnest(v_rm) x));
  end if;

  -- crowd: doğru şık 45–70, kalan elenmemiş yanlışlara rastgele paylaştırılır
  select array_agg(x) into v_wrong
  from generate_series(0, 3) x
  where x <> q.correct_index and not (x = any (q.removed_indexes));

  if v_wrong is null then
    v_corr := 100;
  else
    v_corr := 45 + floor(random() * 26)::int;
  end if;
  v_pcts[q.correct_index + 1] := v_corr;
  v_rest := 100 - v_corr;

  if v_wrong is not null then
    select array_agg(random() + 0.05) into v_w from generate_series(1, array_length(v_wrong, 1));
    select sum(x) into v_sum from unnest(v_w) x;
    for i in 1..array_length(v_wrong, 1) loop
      if i = array_length(v_wrong, 1) then
        v_give := v_rest;
      else
        v_give := floor(v_w[i] / v_sum * (100 - v_corr))::int;
      end if;
      v_pcts[v_wrong[i] + 1] := v_give;
      v_rest := v_rest - v_give;
    end loop;
  end if;

  return json_build_object('percents', to_json(v_pcts));
end;
$$;

-- ─── finish_game ─────────────────────────────────────────────
create or replace function public.finish_game(p_session uuid)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s       game_sessions;
  e       events;
  pl      players;
  v_score int;
  v_ms    int;
  v_cmax  int := 0;
  v_cur   int := 0;
  v_ok    boolean;
  v_cert  int;
  v_rank  int;
begin
  select * into s from game_sessions where id = p_session for update;
  if not found then
    raise exception 'UNKNOWN_SESSION';
  end if;

  if s.finished_at is null then
    -- Cevaplanmamış sorular süre aşımı sayılır
    update session_questions set is_correct = false, answer_ms = 10000
     where session_id = s.id and is_correct is null;

    select count(*) filter (where is_correct), coalesce(sum(answer_ms), 0)
      into v_score, v_ms
      from session_questions where session_id = s.id;

    for v_ok in select is_correct from session_questions where session_id = s.id order by no loop
      if v_ok then v_cur := v_cur + 1; else v_cur := 0; end if;
      v_cmax := greatest(v_cmax, v_cur);
    end loop;

    insert into event_cert_counters (event_id, last_no) values (s.event_id, 1)
    on conflict (event_id) do update set last_no = event_cert_counters.last_no + 1
    returning last_no into v_cert;

    update game_sessions
       set finished_at = now(), score = v_score, total_ms = v_ms, certificate_no = v_cert, combo_max = v_cmax
     where id = s.id
     returning * into s;
  end if;

  select * into e from events where id = s.event_id;
  select * into pl from players where id = s.player_id;
  select rk.rank into v_rank from public._event_ranking(s.event_id) rk where rk.player_id = s.player_id;

  return json_build_object(
    'score', s.score, 'total_ms', s.total_ms, 'certificate_no', s.certificate_no,
    'rank', v_rank, 'full_name', pl.full_name, 'role', s.role,
    'remaining', public._remaining_for(e, pl.normalized_name));
end;
$$;

-- ─── get_leaderboard ─────────────────────────────────────────
create or replace function public.get_leaderboard(p_slug text, p_limit int default 50)
returns table (rank int, display_name text, role text, score int, total_ms int)
language sql
stable
security definer
set search_path = public
as $$
  select rk.rank,
         case when p.is_sponsor then p.full_name else public.short_name(p.full_name) end,
         rk.role, rk.score, rk.total_ms
  from events e
  cross join lateral public._event_ranking(e.id) rk
  join players p on p.id = rk.player_id
  where e.slug = p_slug and e.is_active
  order by rk.rank, rk.finished_at
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- ─── Yetkiler ────────────────────────────────────────────────
revoke all on function public._event_ranking(uuid) from public, anon, authenticated;
revoke all on function public._remaining_for(events, text) from public, anon, authenticated;

revoke all on function public.get_event(text) from public;
revoke all on function public.get_role_people(text, text) from public;
revoke all on function public.get_remaining_plays(text, text, uuid, text) from public;
revoke all on function public.start_game(text, text, uuid, text, text) from public;
revoke all on function public.mark_shown(uuid, int) from public;
revoke all on function public.submit_answer(uuid, int, int) from public;
revoke all on function public.use_joker(uuid, int, text) from public;
revoke all on function public.finish_game(uuid) from public;
revoke all on function public.get_leaderboard(text, int) from public;

grant execute on function public.get_event(text) to anon, authenticated;
grant execute on function public.get_role_people(text, text) to anon, authenticated;
grant execute on function public.get_remaining_plays(text, text, uuid, text) to anon, authenticated;
grant execute on function public.start_game(text, text, uuid, text, text) to anon, authenticated;
grant execute on function public.mark_shown(uuid, int) to anon, authenticated;
grant execute on function public.submit_answer(uuid, int, int) to anon, authenticated;
grant execute on function public.use_joker(uuid, int, text) to anon, authenticated;
grant execute on function public.finish_game(uuid) to anon, authenticated;
grant execute on function public.get_leaderboard(text, int) to anon, authenticated;
