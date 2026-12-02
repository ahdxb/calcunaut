-- Feedback inbox for Calcunaut: messages from devices whose players turned feedback on.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run). Safe to re-run.
-- Read the messages in Table Editor → feedback (newest first: sort by created_at).
--
-- How it stays private and tidy:
--   * Nobody can read the table through the app's public key: only the dashboard sees it.
--   * The browser never writes to the table directly; it calls submit_feedback(), which checks
--     the message and keeps one device from flooding the inbox.
--   * Each device that turns feedback on gets a random secret key. forget_feedback() deletes
--     every message sent with that key (used when feedback is turned off again).

create table if not exists public.feedback (
  id         uuid        primary key,              -- made on the device, so a resend after a lost reply isn't saved twice
  device_key text        not null check (device_key ~ '^[0-9a-f]{32}$'),
  mood       text        check (mood in ('love', 'ok', 'meh')),
  message    text        not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists feedback_device_time on public.feedback (device_key, created_at desc);
create index if not exists feedback_time on public.feedback (created_at desc);

-- Row level security with no policies: the public key can't read, add, change or delete rows.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.submit_feedback(p_id uuid, p_key text, p_mood text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_message text := btrim(coalesce(p_message, ''));
begin
  if p_id is null then raise exception 'missing id'; end if;
  if p_key is null or p_key !~ '^[0-9a-f]{32}$' then raise exception 'bad device key'; end if;
  if p_mood is not null and p_mood not in ('love', 'ok', 'meh') then raise exception 'bad mood'; end if;
  if char_length(v_message) not between 1 and 500 then raise exception 'bad message'; end if;

  -- Already received (the device didn't hear back last time): nothing to do.
  if exists (select 1 from public.feedback where id = p_id) then return; end if;

  -- Flood guards. PT429 makes the API answer "429 Too Many Requests", so the app keeps the
  -- message and tries again later instead of dropping it.
  if exists (select 1 from public.feedback where device_key = p_key and created_at > now() - interval '10 seconds')
     or (select count(*) from public.feedback where device_key = p_key and created_at > now() - interval '1 day') >= 20
     or (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 300 then
    raise sqlstate 'PT429' using message = 'too many messages, try again later';
  end if;

  insert into public.feedback (id, device_key, mood, message)
  values (p_id, p_key, p_mood, v_message)
  on conflict (id) do nothing;
end;
$$;

create or replace function public.forget_feedback(p_key text) returns void
language sql security definer set search_path = '' as $$
  delete from public.feedback where device_key = p_key;
$$;

revoke all on function public.submit_feedback(uuid, text, text, text) from public;
revoke all on function public.forget_feedback(text) from public;
grant execute on function public.submit_feedback(uuid, text, text, text) to anon, authenticated;
grant execute on function public.forget_feedback(text) to anon, authenticated;
