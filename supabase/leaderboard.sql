-- World leaderboard for Calcunaut: one best score per astronaut per mission.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run). Safe to re-run.
--
-- How it stays tidy:
--   * The browser never writes to the table directly; it calls submit_score(), which checks the
--     numbers are possible in the game and only ever keeps a player's best score.
--   * Each astronaut has a secret key that lives only on their device. The table stores it, but
--     visitors can only read the public columns, so nobody can overwrite someone else's score.
--   * forget_player() removes an astronaut from every board (used when they opt out or are deleted).

create table if not exists public.leaderboard (
  player_key  text        not null check (player_key ~ '^[0-9a-f]{32}$'),
  pid         text        not null,                -- sha256 of player_key: a public id the app uses to spot its own rows
  level       text        not null check (level in ('laika', 'gagarin', 'tereshkova', 'armstrong', 'musk', 'quill')),
  name        text        not null check (char_length(name) between 1 and 14),
  color       text        not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  score       integer     not null check (score >= 0),
  updated_at  timestamptz not null default now(),   -- when the best score was set
  last_submit timestamptz not null default now(),
  primary key (player_key, level)
);

-- The mission list changes as missions are added; replace the check so re-running this file updates it.
alter table public.leaderboard drop constraint if exists leaderboard_level_check;
alter table public.leaderboard add constraint leaderboard_level_check check (level in ('laika', 'gagarin', 'tereshkova', 'armstrong', 'musk', 'quill'));

create index if not exists leaderboard_level_score on public.leaderboard (level, score desc, updated_at);

alter table public.leaderboard enable row level security;

-- Readers see only the public columns. No direct insert, update or delete for anyone.
revoke all on public.leaderboard from anon, authenticated;
grant select (pid, level, name, color, score, updated_at) on public.leaderboard to anon, authenticated;

drop policy if exists "Anyone can read the leaderboard" on public.leaderboard;
create policy "Anyone can read the leaderboard" on public.leaderboard for select to anon, authenticated using (true);

create or replace function public.submit_score(
  p_key text, p_level text, p_name text, p_color text, p_score integer, p_correct integer, p_duration integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if p_key is null or p_key !~ '^[0-9a-f]{32}$' then raise exception 'bad player key'; end if;
  if p_level not in ('laika', 'gagarin', 'tereshkova', 'armstrong', 'musk', 'quill') then raise exception 'unknown mission'; end if;
  if char_length(v_name) not between 1 and 14 then raise exception 'bad name'; end if;
  if p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'bad colour'; end if;
  if p_score is null or p_correct is null or p_duration is null
     or p_score < 0 or p_correct < 0 or p_duration < 1 then raise exception 'bad numbers'; end if;
  -- Ceilings from js/game.js: at most 100 points per right answer (20 s question, fast bonus),
  -- plus 50 for liftoff, 100 for space and 100 × n for each of the 10 milestones (5500).
  -- Nobody answers more than about two questions a second.
  if p_score > 100 * p_correct + 5650 then raise exception 'score not possible'; end if;
  if p_correct > 2 * p_duration + 5 then raise exception 'too many answers for the time'; end if;

  insert into public.leaderboard as b (player_key, pid, level, name, color, score)
  values (p_key, encode(sha256(convert_to(p_key, 'UTF8')), 'hex'), p_level, v_name, p_color, p_score)
  on conflict (player_key, level) do update
    set name        = excluded.name,
        color       = excluded.color,
        score       = greatest(b.score, excluded.score),
        updated_at  = case when excluded.score > b.score then now() else b.updated_at end,
        last_submit = now()
    where b.last_submit < now() - interval '5 seconds'; -- light flood guard per player and mission
end;
$$;

create or replace function public.forget_player(p_key text) returns void
language sql security definer set search_path = '' as $$
  delete from public.leaderboard where player_key = p_key;
$$;

revoke all on function public.submit_score(text, text, text, text, integer, integer, integer) from public;
revoke all on function public.forget_player(text) from public;
grant execute on function public.submit_score(text, text, text, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.forget_player(text) to anon, authenticated;
