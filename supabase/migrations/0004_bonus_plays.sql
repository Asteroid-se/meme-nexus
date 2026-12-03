-- ═════════════════════════════════════════════════════════════
--  Admin "+1 hak ver": players.bonus_plays
--  Limit = events.play_limit + players.bonus_plays
--  start_game ve get_remaining_plays ikisi de _remaining_for'u
--  kullandığından ikisi de buradan güncellenir.
-- ═════════════════════════════════════════════════════════════
alter table public.players add column bonus_plays int not null default 0 check (bonus_plays between 0 and 100);

create or replace function public._remaining_for(p_event events, p_norm text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select greatest(0,
    p_event.play_limit
    + coalesce((select p.bonus_plays from players p where p.event_id = p_event.id and p.normalized_name = p_norm), 0)
    - coalesce((
        select count(*)::int
        from game_sessions gs join players p on p.id = gs.player_id
        where p.event_id = p_event.id and p.normalized_name = p_norm), 0));
$$;
revoke all on function public._remaining_for(events, text) from public, anon, authenticated;

-- Admin paneli: meme başına cevap sayısı ve doğru oranı (RLS: yalnız admin görür)
create or replace function public.meme_stats()
returns table (meme_id uuid, answers int, correct int)
language sql
stable
security invoker
set search_path = public
as $$
  select sq.meme_id, count(*)::int, count(*) filter (where sq.is_correct)::int
  from session_questions sq
  where sq.is_correct is not null
  group by sq.meme_id;
$$;
revoke all on function public.meme_stats() from public, anon;
grant execute on function public.meme_stats() to authenticated;
