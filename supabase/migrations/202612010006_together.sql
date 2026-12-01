-- Answers stay in together_locks until both partners lock and one calls reveal.
-- A skip or stop deletes those rows. Memories stay private until the owner shares them.
create table if not exists public.together_sessions (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.learning_journeys on delete cascade,
  host_id uuid not null,
  activity text not null check (activity in (
    'discover','choice','rather','prediction','likely','compliment',
    'date','mystery','project','story','truths')),
  card_ids text[] not null check (cardinality(card_ids) between 1 and 12),
  position int not null default 0 check (position >= 0 and position <= cardinality(card_ids)),
  phase text not null default 'answering' check (phase in ('answering','revealed','done')),
  revision int not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

create index if not exists together_open on public.together_sessions(journey_id, updated_at desc);

create table if not exists public.together_locks (
  session_id uuid not null references public.together_sessions on delete cascade,
  user_id uuid not null,
  position int not null check (position >= 0),
  answer text not null check (length(trim(answer)) between 1 and 2000),
  guess text not null default '' check (length(guess) <= 2000),
  locked_at timestamptz not null default now(),
  primary key (session_id, user_id, position)
);

create table if not exists public.saved_prompts (
  journey_id uuid not null references public.learning_journeys on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  card_id text not null check (card_id ~ '^disc-[0-9]{3}$'),
  primary key (journey_id, owner_id, card_id)
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.learning_spaces on delete cascade,
  journey_id uuid not null references public.learning_journeys on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  body text not null default '' check (length(body) <= 4000),
  shared boolean not null default false,
  media_path text,
  media_kind text check (media_kind in ('image','audio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((media_path is null) = (media_kind is null))
);

create index if not exists memories_journey on public.memories(journey_id, updated_at desc);

alter table public.together_sessions enable row level security;

alter table public.together_locks enable row level security;

alter table public.saved_prompts enable row level security;

alter table public.memories enable row level security;

revoke all on public.together_sessions, public.together_locks, public.saved_prompts, public.memories from public, anon, authenticated;

grant select on public.together_sessions to authenticated;

grant select, insert, delete on public.saved_prompts to authenticated;

grant select, delete on public.memories to authenticated;

grant insert (journey_id, title, body) on public.memories to authenticated;

grant update (title, body, shared, media_path, media_kind) on public.memories to authenticated;

create or replace function public.prepare_memory() returns trigger
language plpgsql set search_path='' as $$
declare space uuid;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode='42501'; end if;
  select j.space_id into space from public.learning_journeys j
    where j.id = new.journey_id and auth.uid() in (j.learner_id, j.teacher_id);
  if space is null then raise exception 'access denied' using errcode='42501'; end if;
  if tg_op = 'INSERT' then
    new.space_id := space;
    new.owner_id := auth.uid();
    new.shared := false;
    new.media_path := null;
    new.media_kind := null;
  else
    new.journey_id := old.journey_id;
    new.space_id := old.space_id;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
    if new.media_path is not null and new.media_path !~ ('^' || old.journey_id::text || '/' || old.owner_id::text || '/' || old.id::text || '/[a-f0-9]{64}$') then
      raise exception 'invalid media' using errcode='22023';
    end if;
    if (new.media_path is null) <> (new.media_kind is null) then
      raise exception 'invalid media' using errcode='22023';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists prepare_memory on public.memories;
create trigger prepare_memory before insert or update on public.memories
  for each row execute function public.prepare_memory();

drop policy if exists session_member on public.together_sessions;
create policy session_member on public.together_sessions for select to authenticated using (
  exists (select from public.learning_journeys j where j.id = journey_id and auth.uid() in (j.learner_id, j.teacher_id))
);

drop policy if exists own_prompts on public.saved_prompts;
create policy own_prompts on public.saved_prompts for all to authenticated using (
  owner_id = auth.uid() and exists (select from public.learning_journeys j where j.id = journey_id and auth.uid() in (j.learner_id, j.teacher_id))
) with check (
  owner_id = auth.uid() and exists (select from public.learning_journeys j where j.id = journey_id and auth.uid() in (j.learner_id, j.teacher_id))
);

drop policy if exists read_memories on public.memories;
create policy read_memories on public.memories for select to authenticated using (
  exists (select from public.learning_journeys j where j.id = journey_id and auth.uid() in (j.learner_id, j.teacher_id) and (owner_id = auth.uid() or shared))
);

drop policy if exists insert_memory on public.memories;
create policy insert_memory on public.memories for insert to authenticated with check (
  owner_id = auth.uid() and not shared and media_path is null
);

drop policy if exists update_memory on public.memories;
create policy update_memory on public.memories for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists delete_memory on public.memories;
create policy delete_memory on public.memories for delete to authenticated using (owner_id = auth.uid());

create or replace function public.member_session(session uuid)
returns public.together_sessions
language plpgsql security definer set search_path='' as $$
declare s public.together_sessions;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode='42501'; end if;
  select * into s from public.together_sessions ts
    where ts.id = session
    and exists (select from public.learning_journeys j where j.id = ts.journey_id and auth.uid() in (j.learner_id, j.teacher_id))
    for update;
  if s.id is null then raise exception 'access denied' using errcode='42501'; end if;
  return s;
end $$;

create or replace function public.together_view(session uuid)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.together_sessions;
  who uuid := auth.uid();
  mine jsonb;
  entries jsonb;
begin
  s := public.member_session(session);
  if s.phase <> 'done' then
    select jsonb_build_object('answer', l.answer, 'guess', l.guess) into mine
      from public.together_locks l
      where l.session_id = s.id and l.user_id = who and l.position = s.position;
  end if;
  if s.phase = 'revealed' then
    select jsonb_agg(jsonb_build_object('userId', l.user_id, 'answer', l.answer, 'guess', l.guess) order by l.locked_at)
      into entries from public.together_locks l
      where l.session_id = s.id and l.position = s.position;
  end if;
  return jsonb_build_object(
    'id', s.id,
    'activity', s.activity,
    'cardIds', to_jsonb(s.card_ids),
    'position', s.position,
    'phase', s.phase,
    'revision', s.revision,
    'mine', mine,
    'partnerLocked', exists (select from public.together_locks l where l.session_id = s.id and l.position = s.position and l.user_id <> who),
    'entries', entries
  );
end $$;

create or replace function public.open_together(journey uuid, activity text, cards text[])
returns uuid
language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  created uuid;
  prefix text;
begin
  if who is null or not exists (select from public.learning_journeys j where j.id = journey and who in (j.learner_id, j.teacher_id)) then
    raise exception 'access denied' using errcode='42501';
  end if;
  if activity not in ('discover','choice','rather','prediction','likely','compliment','date','mystery','project','story','truths')
    or cards is null or cardinality(cards) not between 1 and 12
    or (select count(distinct card) from unnest(cards) card) <> cardinality(cards) then
    raise exception 'invalid deck' using errcode='22023';
  end if;
  prefix := case
    when activity in ('date','mystery') then '^date-[0-9]{3}$'
    when activity = 'project' then '^project-[0-9]{3}$'
    when activity = 'story' then '^story-[0-9]{3}$'
    when activity = 'truths' then '^truth-[0-9]{3}$'
    else '^disc-[0-9]{3}$' end;
  if exists (select from unnest(cards) card where card !~ prefix) then
    raise exception 'invalid deck' using errcode='22023';
  end if;
  insert into public.together_sessions(journey_id, host_id, activity, card_ids)
    values (journey, who, activity, cards) returning id into created;
  return created;
end $$;

create or replace function public.lock_together(session uuid, expected int, answer text, guess text)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.together_sessions;
  who uuid := auth.uid();
  clean text := trim(answer);
  clean_guess text := trim(coalesce(guess, ''));
begin
  if length(clean) not between 1 and 2000 or length(clean_guess) > 2000 then
    raise exception 'invalid answer' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  s := public.member_session(session);
  if s.activity in ('prediction','truths','mystery') and length(clean_guess) < 1 then
    raise exception 'invalid answer' using errcode='22023';
  end if;
  if s.phase <> 'answering' or s.position >= cardinality(s.card_ids) then
    return jsonb_build_object('ok', false, 'reason', 'closed', 'view', public.together_view(session));
  end if;
  if s.revision <> expected then
    return jsonb_build_object('ok', false, 'reason', 'revision', 'view', public.together_view(session));
  end if;
  insert into public.together_locks(session_id, user_id, position, answer, guess)
    values (session, who, s.position, clean, clean_guess)
    on conflict (session_id, user_id, position) do nothing;
  if exists (select from public.together_locks l where l.session_id = session and l.user_id = who and l.position = s.position and l.answer <> clean) then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'view', public.together_view(session));
  end if;
  return jsonb_build_object('ok', true, 'view', public.together_view(session));
end $$;

create or replace function public.reveal_together(session uuid, expected int)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.together_sessions;
begin
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  s := public.member_session(session);
  if s.phase = 'revealed' then
    return jsonb_build_object('ok', true, 'view', public.together_view(session));
  end if;
  if s.phase <> 'answering' or s.revision <> expected
    or (select count(*) from public.together_locks l where l.session_id = session and l.position = s.position) < 2 then
    return jsonb_build_object('ok', false, 'reason', 'waiting', 'view', public.together_view(session));
  end if;
  update public.together_sessions set phase = 'revealed', revision = revision + 1, updated_at = now() where id = session;
  return jsonb_build_object('ok', true, 'view', public.together_view(session));
end $$;

create or replace function public.move_together(session uuid, expected int, skip boolean)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.together_sessions;
  nxt int;
begin
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  s := public.member_session(session);
  if s.phase = 'done' then
    return jsonb_build_object('ok', true, 'view', public.together_view(session));
  end if;
  if s.revision <> expected or (not skip and s.phase <> 'revealed') or (skip and s.phase = 'done') then
    return jsonb_build_object('ok', false, 'reason', 'revision', 'view', public.together_view(session));
  end if;
  delete from public.together_locks where session_id = session and position = s.position;
  nxt := s.position + 1;
  update public.together_sessions set
    position = nxt,
    phase = case when nxt >= cardinality(card_ids) then 'done' else 'answering' end,
    revision = revision + 1,
    updated_at = now()
    where id = session;
  return jsonb_build_object('ok', true, 'view', public.together_view(session));
end $$;

create or replace function public.finish_together(session uuid, expected int)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.together_sessions;
begin
  perform pg_advisory_xact_lock(hashtextextended(session::text, 0));
  s := public.member_session(session);
  if s.phase <> 'done' then
    if s.revision <> expected then
      return jsonb_build_object('ok', false, 'reason', 'revision', 'view', public.together_view(session));
    end if;
    delete from public.together_locks where session_id = session;
    update public.together_sessions set phase = 'done', position = cardinality(card_ids), revision = revision + 1, updated_at = now() where id = session;
  end if;
  return jsonb_build_object('ok', true, 'view', public.together_view(session));
end $$;

revoke all on function
  public.prepare_memory(),
  public.member_session(uuid),
  public.together_view(uuid),
  public.open_together(uuid, text, text[]),
  public.lock_together(uuid, int, text, text),
  public.reveal_together(uuid, int),
  public.move_together(uuid, int, boolean),
  public.finish_together(uuid, int)
from public, anon, authenticated;

grant execute on function public.prepare_memory() to authenticated;

grant execute on function
  public.together_view(uuid),
  public.open_together(uuid, text, text[]),
  public.lock_together(uuid, int, text, text),
  public.reveal_together(uuid, int),
  public.move_together(uuid, int, boolean),
  public.finish_together(uuid, int)
to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('together-media', 'together-media', false, 4194304, array['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4'])
  on conflict (id) do update set
    name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists memory_media_read on storage.objects;
create policy memory_media_read on storage.objects for select to authenticated using (
  bucket_id = 'together-media' and exists (
    select from public.memories m
    join public.learning_journeys j on j.id = m.journey_id
    where m.media_path = name
    and auth.uid() in (j.learner_id, j.teacher_id)
    and (m.owner_id = auth.uid() or m.shared)
  )
);

drop policy if exists memory_media_upload on storage.objects;
create policy memory_media_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'together-media' and exists (
    select from public.memories m
    where m.owner_id = auth.uid()
    and m.media_path is null
    and name ~ ('^' || m.journey_id::text || '/' || m.owner_id::text || '/' || m.id::text || '/[a-f0-9]{64}$')
  )
);

drop policy if exists memory_media_delete on storage.objects;
create policy memory_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'together-media' and exists (
    select from public.memories m
    where m.owner_id = auth.uid()
    and name ~ ('^' || m.journey_id::text || '/' || m.owner_id::text || '/' || m.id::text || '/[a-f0-9]{64}$')
  )
);
