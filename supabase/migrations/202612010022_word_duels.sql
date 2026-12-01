-- Two-phone word duels: both people see the same word question at the same time, each answers privately,
-- the round reveals when both have answered, and a shared "team streak" counts rounds where BOTH were right.
-- Players are the two members of a journey (teacher and learner). Safe to run more than once. Requires 001 and 013.

create table if not exists public.word_duels (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.learning_journeys on delete cascade,
  host_id uuid not null,
  lesson_id text not null check (lesson_id ~ '^(ru-en|en-ru)-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
  game text not null check (game in ('dash', 'find', 'listen')),
  seed text not null check (length(seed) between 1 and 64),
  words integer[] not null check (cardinality(words) between 2 and 12),
  key smallint[] not null check (cardinality(key) = cardinality(words)),
  position integer not null default 0 check (position >= 0),
  phase text not null default 'answering' check (phase in ('answering', 'revealed', 'done')),
  revision integer not null default 1 check (revision > 0),
  streak integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  both_right integer not null default 0 check (both_right >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists word_duels_open on public.word_duels (journey_id, phase, updated_at desc);

create table if not exists public.word_duel_answers (
  session_id uuid not null references public.word_duels on delete cascade,
  user_id uuid not null,
  position integer not null check (position >= 0),
  choice smallint not null check (choice between 0 and 3),
  primary key (session_id, user_id, position)
);

alter table public.word_duels enable row level security;
alter table public.word_duel_answers enable row level security;
revoke all on public.word_duels, public.word_duel_answers from public, anon, authenticated;
-- Members may list rounds and read the best streak. The answer key (and the answers) are only reachable
-- through the functions below, which reveal the key after both players have answered.
grant select (id, journey_id, host_id, lesson_id, game, position, phase, best_streak, created_at, updated_at)
  on public.word_duels to authenticated;
drop policy if exists duel_member on public.word_duels;
create policy duel_member on public.word_duels for select to authenticated using (
  exists (select from public.learning_journeys j where j.id = journey_id and auth.uid() in (j.learner_id, j.teacher_id))
);

-- Internal: the round, locked, for a member of its journey.
create or replace function public.member_duel(session uuid) returns public.word_duels
language plpgsql security definer set search_path = '' as $$
declare d public.word_duels;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  select * into d from public.word_duels w
    where w.id = session
      and exists (select from public.learning_journeys j where j.id = w.journey_id and auth.uid() in (j.learner_id, j.teacher_id))
    for update;
  if d.id is null then raise exception 'access denied' using errcode = '42501'; end if;
  return d;
end $$;

-- Internal: what one player may see. The key shows only once the round is revealed; the partner's choice too.
create or replace function public.duel_state(d public.word_duels, who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id,
    'lesson', d.lesson_id,
    'game', d.game,
    'seed', d.seed,
    'words', to_jsonb(d.words),
    'host', d.host_id,
    'position', d.position,
    'total', cardinality(d.words),
    'phase', d.phase,
    'revision', d.revision,
    'streak', d.streak,
    'best', d.best_streak,
    'bothRight', d.both_right,
    'mine', (select a.choice from public.word_duel_answers a
             where a.session_id = d.id and a.user_id = who and a.position = d.position),
    'partnerLocked', exists (select from public.word_duel_answers a
             where a.session_id = d.id and a.user_id <> who and a.position = d.position),
    'answer', case when d.phase = 'revealed' then d.key[d.position + 1] else null end,
    'theirs', case when d.phase = 'revealed' then
             (select a.choice from public.word_duel_answers a
              where a.session_id = d.id and a.user_id <> who and a.position = d.position) else null end
  );
$$;

create or replace function public.open_duel(journey uuid, lesson text, game text, seed text, words integer[], key smallint[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  created uuid;
begin
  if who is null then raise exception 'access denied' using errcode = '42501'; end if;
  -- both people must be in the journey: a duel needs two players
  if not exists (
    select from public.learning_journeys j
    where j.id = journey and j.learner_id is not null and j.teacher_id is not null and who in (j.learner_id, j.teacher_id)
  ) then
    raise exception 'access denied' using errcode = '42501';
  end if;
  if game not in ('dash', 'find', 'listen')
    or words is null or key is null
    or cardinality(words) not between 2 and 12
    or cardinality(key) <> cardinality(words)
    or exists (select from unnest(key) k where k not between 0 and 3)
    or exists (select from unnest(words) w where w < 0 or w > 200) then
    raise exception 'invalid round' using errcode = '22023';
  end if;
  insert into public.word_duels (journey_id, host_id, lesson_id, game, seed, words, key)
    values (journey, who, lesson, game, seed, words, key)
    returning id into created;
  return created;
end $$;

create or replace function public.duel_view(session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.word_duels;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  select * into d from public.word_duels w
    where w.id = session
      and exists (select from public.learning_journeys j where j.id = w.journey_id and auth.uid() in (j.learner_id, j.teacher_id));
  if d.id is null then raise exception 'access denied' using errcode = '42501'; end if;
  return public.duel_state(d, auth.uid());
end $$;

create or replace function public.duel_answer(session uuid, expected integer, choice integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.word_duels;
  who uuid := auth.uid();
  everyone_right boolean;
begin
  if choice is null or choice not between 0 and 3 then raise exception 'invalid answer' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  d := public.member_duel(session);
  if d.phase <> 'answering' or d.position >= cardinality(d.words) then
    return jsonb_build_object('ok', false, 'reason', 'closed', 'view', public.duel_state(d, who));
  end if;
  if d.revision <> expected then
    return jsonb_build_object('ok', false, 'reason', 'revision', 'view', public.duel_state(d, who));
  end if;
  insert into public.word_duel_answers (session_id, user_id, position, choice)
    values (d.id, who, d.position, choice)
    on conflict (session_id, user_id, position) do nothing;
  -- When both players have answered, reveal and update the team streak.
  if (select count(*) from public.word_duel_answers a where a.session_id = d.id and a.position = d.position) >= 2 then
    everyone_right := not exists (
      select from public.word_duel_answers a
      where a.session_id = d.id and a.position = d.position and a.choice <> d.key[d.position + 1]
    );
    update public.word_duels w set
      phase = 'revealed',
      revision = w.revision + 1,
      streak = case when everyone_right then w.streak + 1 else 0 end,
      best_streak = greatest(w.best_streak, case when everyone_right then w.streak + 1 else 0 end),
      both_right = w.both_right + case when everyone_right then 1 else 0 end,
      updated_at = now()
    where w.id = d.id
    returning * into d;
  end if;
  return jsonb_build_object('ok', true, 'view', public.duel_state(d, who));
end $$;

create or replace function public.duel_next(session uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.word_duels;
  who uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  d := public.member_duel(session);
  if d.phase = 'done' then
    return jsonb_build_object('ok', true, 'view', public.duel_state(d, who));
  end if;
  if d.phase <> 'revealed' or d.revision <> expected then
    return jsonb_build_object('ok', false, 'reason', 'revision', 'view', public.duel_state(d, who));
  end if;
  update public.word_duels w set
    position = w.position + 1,
    phase = case when w.position + 1 >= cardinality(w.words) then 'done' else 'answering' end,
    revision = w.revision + 1,
    updated_at = now()
  where w.id = d.id
  returning * into d;
  return jsonb_build_object('ok', true, 'view', public.duel_state(d, who));
end $$;

create or replace function public.duel_end(session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.word_duels;
  who uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  d := public.member_duel(session);
  if d.phase <> 'done' then
    update public.word_duels w set phase = 'done', position = cardinality(w.words), revision = w.revision + 1, updated_at = now()
    where w.id = d.id
    returning * into d;
  end if;
  return jsonb_build_object('ok', true, 'view', public.duel_state(d, who));
end $$;

revoke all on function
  public.member_duel(uuid),
  public.duel_state(public.word_duels, uuid),
  public.open_duel(uuid, text, text, text, integer[], smallint[]),
  public.duel_view(uuid),
  public.duel_answer(uuid, integer, integer),
  public.duel_next(uuid, integer),
  public.duel_end(uuid)
from public, anon, authenticated;
grant execute on function
  public.open_duel(uuid, text, text, text, integer[], smallint[]),
  public.duel_view(uuid),
  public.duel_answer(uuid, integer, integer),
  public.duel_next(uuid, integer),
  public.duel_end(uuid)
to authenticated;
