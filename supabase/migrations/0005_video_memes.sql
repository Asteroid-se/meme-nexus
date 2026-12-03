-- ═════════════════════════════════════════════════════════════
--  Video memeler (karışık mod) — docs/superpowers/plans/…-video-ek.md
--  Video meme = kurulum klibi (video_url) + cevap klibi (reveal_url);
--  image_url video memelerde poster. reveal_url start_game'de DÖNMEZ,
--  yalnızca submit_answer cevaptan sonra döndürür.
-- ═════════════════════════════════════════════════════════════
alter table public.memes
  add column media_type text not null default 'image' check (media_type in ('image', 'video')),
  add column video_url  text,
  add column reveal_url text,
  add column prompt     text,
  add constraint memes_video_has_clips check (media_type <> 'video' or (video_url is not null and reveal_url is not null));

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
          -- video sorusunda şıklar replik olmalı: önce aynı türden memeler
          select name, 3 from memes where media_type = m.media_type and id <> m.id and is_active
          union all
          select name, 4 from memes where id <> m.id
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
      select json_agg(json_build_object(
               'no', sq.no, 'image_url', mm.image_url, 'options', sq.options,
               'media_type', mm.media_type, 'video_url', mm.video_url, 'prompt', mm.prompt) order by sq.no)
      from session_questions sq join memes mm on mm.id = sq.meme_id
      where sq.session_id = sid));
end;
$$;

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
  v_rev   text;
begin
  select * into q from session_questions where session_id = p_session and no = p_no for update;
  if not found then
    raise exception 'UNKNOWN_SESSION';
  end if;

  select case when m.media_type = 'video' then m.reveal_url end into v_rev from memes m where m.id = q.meme_id;

  -- İkinci gönderim: kayıtlı sonucu döndür
  if q.is_correct is not null then
    return json_build_object('is_correct', q.is_correct, 'correct_index', q.correct_index, 'reveal_url', v_rev);
  end if;

  if q.shown_at is not null then
    v_el := extract(epoch from (now() - q.shown_at)) * 1000;
  end if;

  v_ok := v_pick is not null and v_pick = q.correct_index and v_el is not null and v_el <= 11500;
  v_ms := case when v_pick is null or v_el is null then 10000 else least(greatest(v_el, 0), 10000)::int end;

  update session_questions
     set answered_index = v_pick, is_correct = v_ok, answer_ms = v_ms
   where session_id = p_session and no = p_no;

  return json_build_object('is_correct', v_ok, 'correct_index', q.correct_index, 'reveal_url', v_rev);
end;
$$;
