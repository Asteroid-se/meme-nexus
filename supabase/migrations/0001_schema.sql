-- ═════════════════════════════════════════════════════════════
--  Meme Nexus v2 — şema, RLS, admin, storage
--  Tablolarda RLS açık; anon için politika YOK. Oyuncular yalnızca
--  0003_game_rpcs.sql içindeki security definer RPC'leri çağırır.
-- ═════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─── Etkinlikler ─────────────────────────────────────────────
create table public.events (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name                 text not null,
  logo_url             text,
  primary_color        text not null default '#C8102E' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  host_name_possessive text not null,
  sponsor_name         text,
  reward_text          text,
  play_limit           int  not null default 3 check (play_limit between 1 and 100),
  cert_bands           jsonb not null default '[]'::jsonb,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now()
);

create table public.event_roles (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events(id) on delete cascade,
  name         text not null,
  is_important boolean not null default false,
  sort_order   int not null default 0,
  unique (event_id, name)
);
create index on public.event_roles (event_id, is_important desc, sort_order);

-- Önemli rollerdeki kişiler (listeden seçilir)
create table public.event_role_people (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  role_id         uuid not null references public.event_roles(id) on delete cascade,
  full_name       text not null,
  normalized_name text not null,
  is_sponsor      boolean not null default false,
  sort_order      int not null default 0,
  unique (role_id, normalized_name)
);
create index on public.event_role_people (event_id, normalized_name);

-- ─── Memeler ─────────────────────────────────────────────────
create table public.memes (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  category        text not null default 'global',
  base_difficulty smallint not null default 2 check (base_difficulty between 1 and 3),
  image_url       text not null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);
create index on public.memes (is_active, base_difficulty);
create index on public.memes (category);

-- Bir meme için şık olarak kullanılacak "karıştırıcı" memeler
create table public.meme_confusers (
  meme_id     uuid not null references public.memes(id) on delete cascade,
  confuser_id uuid not null references public.memes(id) on delete cascade,
  primary key (meme_id, confuser_id),
  check (meme_id <> confuser_id)
);

-- ─── Oyuncular ve oyunlar ────────────────────────────────────
-- Bir etkinlikte normalize edilmiş isim başına tek oyuncu.
create table public.players (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  full_name       text not null,
  normalized_name text not null,
  person_id       uuid references public.event_role_people(id) on delete set null,
  is_sponsor      boolean not null default false,
  last_device_id  text,
  created_at      timestamptz not null default now(),
  unique (event_id, normalized_name)
);
create index on public.players (event_id, normalized_name);
create index on public.players (event_id, person_id);

create table public.game_sessions (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events(id) on delete cascade,
  player_id      uuid not null references public.players(id) on delete cascade,
  role           text not null,
  device_id      text,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  score          int,
  total_ms       int,
  certificate_no int,
  jokers_used    text[] not null default '{}',
  combo_max      int not null default 0
);
create index on public.game_sessions (event_id, score desc, total_ms);
create index on public.game_sessions (player_id);

create table public.session_questions (
  session_id      uuid not null references public.game_sessions(id) on delete cascade,
  no              smallint not null check (no between 1 and 10),
  meme_id         uuid not null references public.memes(id) on delete cascade,
  options         text[] not null check (cardinality(options) = 4),
  correct_index   smallint not null check (correct_index between 0 and 3),
  shown_at        timestamptz,
  answered_index  smallint check (answered_index between 0 and 3),
  is_correct      boolean,
  answer_ms       int,
  removed_indexes smallint[] not null default '{}',
  primary key (session_id, no)
);
create index on public.session_questions (meme_id);

create table public.event_cert_counters (
  event_id uuid primary key references public.events(id) on delete cascade,
  last_no  int not null default 0
);

-- ─── Adminler ────────────────────────────────────────────────
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ─── RLS: her tablo açık, yalnızca admin ─────────────────────
do $$
declare t text;
begin
  foreach t in array array['events','event_roles','event_role_people','memes','meme_confusers',
                           'players','game_sessions','session_questions','event_cert_counters','admins']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin_all', t);
  end loop;
end $$;

-- anon tablolara doğrudan hiç erişemez
revoke all on all tables in schema public from anon;

-- ─── Storage ─────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('memes', 'memes', true), ('event-assets', 'event-assets', true)
on conflict (id) do nothing;

create policy "public read memes/event-assets" on storage.objects
  for select using (bucket_id in ('memes', 'event-assets'));
create policy "admin insert memes/event-assets" on storage.objects
  for insert to authenticated with check (bucket_id in ('memes', 'event-assets') and public.is_admin());
create policy "admin update memes/event-assets" on storage.objects
  for update to authenticated using (bucket_id in ('memes', 'event-assets') and public.is_admin());
create policy "admin delete memes/event-assets" on storage.objects
  for delete to authenticated using (bucket_id in ('memes', 'event-assets') and public.is_admin());
