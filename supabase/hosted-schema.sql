-- 202612010001_journeys.sql
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (length(display_name) <= 80),
  mode text not null default 'ru' check (mode in ('ru','en','both')),
  theme text not null default 'auto' check (theme in ('auto','light','dark'))
);
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists mode text;
alter table public.profiles add column if not exists theme text;
update public.profiles set display_name = coalesce(display_name, '') where display_name is null;
update public.profiles set mode = coalesce(mode, 'ru') where mode is null;
update public.profiles set theme = coalesce(theme, 'auto') where theme is null;
alter table public.profiles alter column display_name set default '';
alter table public.profiles alter column display_name set not null;
alter table public.profiles alter column mode set default 'ru';
alter table public.profiles alter column mode set not null;
alter table public.profiles alter column theme set default 'auto';
alter table public.profiles alter column theme set not null;
do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy if exists %I on public.profiles', r.policyname);
  end loop;
end $$;
create table if not exists public.learning_spaces (id uuid primary key default gen_random_uuid());
create table if not exists public.space_members (
  space_id uuid references public.learning_spaces on delete cascade,
  user_id uuid references auth.users on delete cascade,
  slot smallint not null check (slot in (1,2)),
  primary key (space_id,user_id), unique(space_id,slot)
);
create table if not exists public.invitations (
  space_id uuid references public.learning_spaces on delete cascade,
  seat text check (seat in ('teacher','learner')),
  email text not null check (email=lower(trim(email))),
  token_hash text not null unique check (length(token_hash)=64),
  expires_at timestamptz not null, redeemed_at timestamptz,
  primary key(space_id,seat), unique(space_id,email)
);
create table if not exists public.learning_journeys (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.learning_spaces on delete cascade,
  teacher_id uuid not null, learner_id uuid not null,
  source_lang text not null default 'ru', target_lang text not null default 'en',
  curriculum_version int not null default 1,
  foreign key(space_id,teacher_id) references public.space_members on delete cascade,
  foreign key(space_id,learner_id) references public.space_members on delete cascade,
  check(teacher_id <> learner_id and source_lang <> target_lang),
  unique(space_id,teacher_id,learner_id,source_lang,target_lang)
);
-- Lesson and review units share the same versioned progress protocol.
create table if not exists public.lesson_progress (
  journey_id uuid references public.learning_journeys on delete cascade,
  unit_id text not null,
  activity_id text not null,
  revision int not null default 1,
  completed_at timestamptz, updated_at timestamptz not null default now(),
  primary key(journey_id,unit_id),
  check ((unit_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$' and activity_id in
    ('warmup','words','listening','practice','dialogue','conversation','reflection')) or
    (unit_id ~ '^review-0[1-6]$' and activity_id in ('mission','retrieval','self-check','project','reflection')))
);
create table if not exists public.private_notes (
  journey_id uuid references public.learning_journeys on delete cascade,
  owner_id uuid default auth.uid() references auth.users on delete cascade,
  unit_id text not null, body text not null check(length(body) between 1 and 8000),
  primary key(journey_id,owner_id,unit_id)
);
create index if not exists journeys_teacher on public.learning_journeys(teacher_id);
create index if not exists journeys_learner on public.learning_journeys(learner_id);
create index if not exists members_user on public.space_members(user_id);
create index if not exists progress_recent on public.lesson_progress(journey_id,updated_at desc);

alter table public.profiles enable row level security;
alter table public.learning_spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.invitations enable row level security;
alter table public.learning_journeys enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.private_notes enable row level security;

revoke all on public.profiles,public.learning_spaces,public.space_members,public.invitations,public.learning_journeys,public.lesson_progress,public.private_notes from public,anon,authenticated;
grant select on public.profiles,public.learning_spaces,public.space_members,public.learning_journeys,public.lesson_progress,public.private_notes to authenticated;
grant update(display_name,mode,theme) on public.profiles to authenticated;
grant insert,delete on public.private_notes to authenticated;
grant update(body) on public.private_notes to authenticated;
grant all on public.invitations,public.learning_spaces to service_role;
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for all using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists own_membership on public.space_members;
create policy own_membership on public.space_members for select using(user_id=auth.uid());
drop policy if exists joined_space on public.learning_spaces;
create policy joined_space on public.learning_spaces for select using(exists(select from public.space_members m where m.space_id=id));
drop policy if exists assigned_journey on public.learning_journeys;
create policy assigned_journey on public.learning_journeys for select using(auth.uid() in (learner_id,teacher_id));
drop policy if exists journey_progress on public.lesson_progress;
create policy journey_progress on public.lesson_progress for select using(exists(select from public.learning_journeys j where j.id=journey_id));
drop policy if exists own_notes on public.private_notes;
create policy own_notes on public.private_notes for all using(owner_id=auth.uid() and exists(select from public.learning_journeys j where j.id=journey_id))
  with check(owner_id=auth.uid() and exists(select from public.learning_journeys j where j.id=journey_id));

create or replace function public.redeem_invitation(ticket text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  inv public.invitations; who uuid := auth.uid(); address text; seat_number int;
begin
  select lower(email) into address from auth.users where id=who and email_confirmed_at is not null;
  select * into inv from public.invitations where token_hash=encode(sha256(convert_to(ticket,'UTF8')),'hex') for update;
  if inv.space_id is null or address is null or address<>inv.email then raise exception 'invalid invitation'; end if;
  -- Serialize both seats, including simultaneous acceptance by different users.
  perform 1 from public.learning_spaces where id=inv.space_id for update;
  seat_number := case inv.seat when 'teacher' then 1 else 2 end;
  if inv.redeemed_at is not null then
    if exists(select from public.space_members where space_id=inv.space_id and user_id=who and slot=seat_number) then return inv.space_id; end if;
    raise exception 'invalid invitation';
  end if;
  if inv.expires_at<=now() then raise exception 'expired invitation'; end if;
  insert into public.space_members values(inv.space_id,who,seat_number);
  insert into public.profiles(id,mode) values(who,case inv.seat when 'teacher' then 'en' else 'ru' end) on conflict do nothing;
  update public.invitations set redeemed_at=now() where space_id=inv.space_id and seat=inv.seat;
  insert into public.learning_journeys(space_id,teacher_id,learner_id)
    select t.space_id,t.user_id,l.user_id from public.space_members t join public.space_members l using(space_id)
    where t.space_id=inv.space_id and t.slot=1 and l.slot=2 on conflict do nothing;
  return inv.space_id;
end $$;

create or replace function public.save_progress(journey uuid, unit text, activity text, expected_revision int, finish boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.lesson_progress;
begin
  if not exists(select from public.learning_journeys where id=journey and learner_id=auth.uid()) then raise exception 'access denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(journey::text || unit,0));
  select * into p from public.lesson_progress where journey_id=journey and unit_id=unit;
  if p.activity_id=activity and (not finish or p.completed_at is not null) then
    return jsonb_build_object('saved',true,'progress',to_jsonb(p));
  end if;
  if expected_revision is distinct from coalesce(p.revision,0) then
    return jsonb_build_object('saved',false,'progress',to_jsonb(p));
  end if;
  insert into public.lesson_progress as stored(journey_id,unit_id,activity_id,completed_at)
    values(journey,unit,activity,case when finish then now() end)
    on conflict(journey_id,unit_id) do update set activity_id=excluded.activity_id,
    completed_at=coalesce(stored.completed_at,excluded.completed_at),revision=stored.revision+1,updated_at=now()
    returning * into p;
  return jsonb_build_object('saved',true,'progress',to_jsonb(p));
end $$;
revoke all on function public.redeem_invitation(text),public.save_progress(uuid,text,text,int,boolean) from public,anon,authenticated;
grant execute on function public.redeem_invitation(text),public.save_progress(uuid,text,text,int,boolean) to authenticated;
-- 202612010002_practice.sql
create table if not exists public.vocabulary_reviews (
  journey_id uuid references public.learning_journeys on delete cascade,
  lesson_id text check (lesson_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
  term text check(length(term) between 1 and 120),
  due_at timestamptz not null default now(),
  primary key(journey_id,lesson_id,term)
);
create index if not exists vocabulary_due on public.vocabulary_reviews(journey_id,due_at);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.learning_journeys on delete cascade,
  lesson_id text not null check(lesson_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
  activity_id text not null check(activity_id in ('words','listening','practice','dialogue','conversation')),
  prompt text not null check(length(trim(prompt)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists assignments_journey on public.assignments(journey_id,created_at desc);
create table if not exists public.submissions (
  assignment_id uuid primary key references public.assignments on delete cascade,
  body text not null default '' check(length(body)<=4000),
  voice_path text,
  withdrawn boolean not null default false,
  created_at timestamptz not null default now(),
  check(length(trim(body))>0 or voice_path is not null)
);
create table if not exists public.teacher_feedback (
  assignment_id uuid primary key references public.submissions on delete cascade,
  body text not null check(length(trim(body)) between 1 and 4000)
);

alter table public.vocabulary_reviews enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.teacher_feedback enable row level security;
revoke all on public.vocabulary_reviews,public.assignments,public.submissions,public.teacher_feedback from public,anon,authenticated;
grant select,insert,delete on public.vocabulary_reviews to authenticated;
grant update(due_at) on public.vocabulary_reviews to authenticated;
grant select,insert on public.assignments,public.submissions,public.teacher_feedback to authenticated;
grant update(withdrawn),delete on public.submissions to authenticated;
grant update(body) on public.teacher_feedback to authenticated;

drop policy if exists learner_vocabulary on public.vocabulary_reviews;
create policy learner_vocabulary on public.vocabulary_reviews for all to authenticated using (
 exists(select from public.learning_journeys j where j.id=journey_id and j.learner_id=auth.uid())
);
drop policy if exists read_assignments on public.assignments;
create policy read_assignments on public.assignments for select to authenticated using (
 exists(select from public.learning_journeys j where j.id=journey_id)
);
drop policy if exists assign_as_teacher on public.assignments;
create policy assign_as_teacher on public.assignments for insert to authenticated with check (
 exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid())
);
drop policy if exists read_submissions on public.submissions;
create policy read_submissions on public.submissions for select to authenticated using (
 exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where a.id=assignment_id and (j.learner_id=auth.uid() or not withdrawn))
);
drop policy if exists submit_as_learner on public.submissions;
create policy submit_as_learner on public.submissions for insert to authenticated with check (
 not withdrawn and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where a.id=assignment_id and j.learner_id=auth.uid() and
 (voice_path is null or voice_path=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'))
);
drop policy if exists withdraw_submission on public.submissions;
create policy withdraw_submission on public.submissions for update to authenticated using (
 exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id where a.id=assignment_id and j.learner_id=auth.uid())
) with check (withdrawn);
drop policy if exists delete_submission on public.submissions;
create policy delete_submission on public.submissions for delete to authenticated using (
 withdrawn and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id where a.id=assignment_id and j.learner_id=auth.uid())
);
drop policy if exists read_feedback on public.teacher_feedback;
create policy read_feedback on public.teacher_feedback for select to authenticated using (
 exists(select from public.submissions s where s.assignment_id=teacher_feedback.assignment_id and not s.withdrawn)
);
drop policy if exists author_feedback on public.teacher_feedback;
create policy author_feedback on public.teacher_feedback for all to authenticated using (
 exists(select from public.submissions s join public.assignments a on a.id=s.assignment_id join public.learning_journeys j on j.id=a.journey_id
 where s.assignment_id=teacher_feedback.assignment_id and not s.withdrawn and j.teacher_id=auth.uid())
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('lesson-voice','lesson-voice',false,4194304,array['audio/webm','audio/mp4','audio/ogg'])
 on conflict (id) do update set
   name = excluded.name,
   public = excluded.public,
   file_size_limit = excluded.file_size_limit,
   allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists voice_read on storage.objects;
create policy voice_read on storage.objects for select to authenticated using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where name=j.id::text||'/'||j.learner_id::text||'/'||a.id::text||'/voice'
 and (j.learner_id=auth.uid() or exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn and s.voice_path=name)))
);
drop policy if exists voice_upload on storage.objects;
create policy voice_upload on storage.objects for insert to authenticated with check (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and name=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'
 and not exists(select from public.submissions s where s.assignment_id=a.id))
);
drop policy if exists voice_delete on storage.objects;
create policy voice_delete on storage.objects for delete to authenticated using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and name=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'
 and not exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn))
);
-- 202612010003_review_settings.sql
alter table public.profiles add column if not exists review_timezone text;
update public.profiles set review_timezone = coalesce(review_timezone, 'UTC') where review_timezone is null;
alter table public.profiles alter column review_timezone set default 'UTC';
alter table public.profiles alter column review_timezone set not null;
grant update(review_timezone) on public.profiles to authenticated;

-- An interrupted upload can be discarded on the next visit before a new answer is shared.
create or replace function public.pending_voice_uploads(journey uuid) returns table(assignment_id uuid)
language sql stable security invoker set search_path='' as $$
 select a.id from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 join storage.objects o on o.bucket_id='lesson-voice'
 and o.name=j.id::text||'/'||j.learner_id::text||'/'||a.id::text||'/voice'
 where j.id=journey and j.learner_id=auth.uid()
 and not exists(select from public.submissions s where s.assignment_id=a.id)
$$;
revoke all on function public.pending_voice_uploads(uuid) from public,anon;
grant execute on function public.pending_voice_uploads(uuid) to authenticated;

-- 202612010004_voice_paths.sql
-- Give each recording its own object address so an old playback link cannot serve a new answer.
create or replace function public.voice_key_matches(object_name text, journey uuid, learner uuid, assignment uuid)
returns boolean language sql immutable strict set search_path='' as $$
 select object_name ~ ('^'||journey::text||'/'||learner::text||'/'||assignment::text||'/[a-f0-9]{64}$')
$$;
alter policy submit_as_learner on public.submissions with check (
 not withdrawn and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where a.id=assignment_id and j.learner_id=auth.uid() and
 (voice_path is null or public.voice_key_matches(voice_path,j.id,j.learner_id,a.id)))
);
alter policy voice_read on storage.objects using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where public.voice_key_matches(name,j.id,j.learner_id,a.id) and
 (j.learner_id=auth.uid() or exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn and s.voice_path=name)))
);
alter policy voice_upload on storage.objects with check (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and public.voice_key_matches(name,j.id,j.learner_id,a.id)
 and not exists(select from public.submissions s where s.assignment_id=a.id))
);
alter policy voice_delete on storage.objects using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and public.voice_key_matches(name,j.id,j.learner_id,a.id)
 and not exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn and s.voice_path=name))
);
create or replace function public.pending_voice_uploads(journey uuid) returns table(assignment_id uuid)
language sql stable security invoker set search_path='' as $$
 select distinct a.id from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 join storage.objects o on o.bucket_id='lesson-voice' and public.voice_key_matches(o.name,j.id,j.learner_id,a.id)
 where j.id=journey and j.learner_id=auth.uid()
 and not exists(select from public.submissions s where s.assignment_id=a.id)
$$;

-- 202612010005_submission_revision.sql
-- A withdrawn response can be replaced on the same assignment. Feedback belongs to the response the teacher read.
alter table public.submissions add column if not exists response_id uuid;
update public.submissions set response_id = gen_random_uuid() where response_id is null;
alter table public.submissions alter column response_id set default gen_random_uuid();
alter table public.submissions alter column response_id set not null;
create unique index if not exists submissions_response_id_key on public.submissions(response_id);
revoke insert,update(body) on public.teacher_feedback from authenticated;
create or replace function public.review_submission(task_id uuid, response uuid, comment_body text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.submissions s join public.assignments a on a.id=s.assignment_id
 join public.learning_journeys j on j.id=a.journey_id
 where s.assignment_id=task_id and s.response_id=response and not s.withdrawn and j.teacher_id=auth.uid()
 for update of s;
 if not found then raise exception 'Response unavailable' using errcode='42501'; end if;
 insert into public.teacher_feedback(assignment_id,body) values(task_id,trim(comment_body))
 on conflict(assignment_id) do update set body=excluded.body;
end $$;
revoke all on function public.review_submission(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.review_submission(uuid,uuid,text) to authenticated;

-- 202612010006_together.sql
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

-- 202612010007_progress_restore.sql
-- Restore missing checkpoints only. A concurrent normal save takes the same per-unit lock.
create or replace function public.restore_progress(journey uuid, checkpoints jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare checkpoint record; inserted integer; total integer := 0;
begin
  if not exists (select from public.learning_journeys j where j.id=journey and j.learner_id=auth.uid()) then
    raise exception 'access denied' using errcode='42501';
  end if;
  if jsonb_typeof(checkpoints) is distinct from 'array' or jsonb_array_length(checkpoints)>78 then
    raise exception 'invalid backup';
  end if;
  for checkpoint in select * from jsonb_to_recordset(checkpoints)
    as r(unit_id text, activity_id text, completed_at timestamptz) order by unit_id loop
    perform pg_advisory_xact_lock(hashtextextended(journey::text || checkpoint.unit_id,0));
    insert into public.lesson_progress(journey_id,unit_id,activity_id,completed_at)
      values(journey,checkpoint.unit_id,checkpoint.activity_id,checkpoint.completed_at)
      on conflict(journey_id,unit_id) do nothing;
    get diagnostics inserted = row_count;
    total := total + inserted;
  end loop;
  return total;
end $$;
revoke all on function public.restore_progress(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.restore_progress(uuid,jsonb) to authenticated;

-- 202612010008_guided_lessons.sql
create table if not exists public.guided_lessons (
 journey_id uuid references public.learning_journeys on delete cascade,
 unit_id text not null check(unit_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
 version integer not null default 1 check(version=1),
 minutes integer not null default 45 check(minutes in (30,45)),
 round_id text not null default 'warmup.recall',
 results jsonb not null default '{}',
 social text not null default 'alone' check(social in ('alone','invite','offer','joined')),
 teacher_leads boolean not null default false,
 started boolean not null default false,
 finished boolean not null default false,
 revision integer not null default 0,
 primary key(journey_id,unit_id)
);
alter table public.guided_lessons enable row level security;
revoke all on public.guided_lessons from public, anon, authenticated;
grant select on public.guided_lessons to authenticated;
drop policy if exists guided_members on public.guided_lessons;
create policy guided_members on public.guided_lessons for select to authenticated using
 (exists(select from public.learning_journeys j where j.id=journey_id and auth.uid() in(j.teacher_id,j.learner_id)));
do $$ begin
  alter publication supabase_realtime add table public.guided_lessons;
exception when duplicate_object then null;
end $$;

create or replace function public.guided_move(journey uuid, unit text, expected int, command text, destination text, duration int)
returns public.guided_lessons language plpgsql security definer set search_path='' as $$
declare j public.learning_journeys; s public.guided_lessons; teacher boolean; stage text;
begin
 select * into j from public.learning_journeys where id=journey and auth.uid() in(teacher_id,learner_id);
 if not found then raise exception 'access denied'; end if;
 teacher := j.teacher_id=auth.uid();
 perform pg_advisory_xact_lock(hashtextextended(journey::text||unit,0));
 insert into public.guided_lessons(journey_id,unit_id) values(journey,unit) on conflict do nothing;
 select * into strict s from public.guided_lessons where journey_id=journey and unit_id=unit for update;
 if expected is distinct from s.revision then raise exception 'stale round'; end if;
 if command='invite' and s.social='alone' then
   s.social:=case when teacher then 'offer' else 'invite' end;
 elsif command='accept' and ((teacher and s.social='invite') or (not teacher and s.social='offer')) then s.social:='joined';
 elsif command='leave' then s.social:='alone';s.teacher_leads:=false;
 elsif command='handover' and not teacher and s.social='joined' then s.teacher_leads:=not s.teacher_leads;
 elsif command='begin' and not teacher and (not s.started or s.finished) and duration in(30,45) then
   s.minutes:=duration;s.started:=true;s.finished:=false;s.round_id:=destination;s.results:='{}';
 elsif command in('done','skipped') and s.started and not s.finished
 and ((teacher and s.social='joined' and s.teacher_leads) or (not teacher and not s.teacher_leads)) then
   if destination='end' and (teacher or split_part(s.round_id,'.',1)<>'reflection') then raise exception 'learner finishes review'; end if;
   s.results:=s.results||jsonb_build_object(s.round_id,command);
   if destination='end' then s.finished:=true;s.teacher_leads:=false;s.social:='alone';
   else s.round_id:=destination; end if;
 else raise exception 'action unavailable'; end if;
 if command in('begin','done','skipped') then
   if s.round_id !~ '^(warmup|words|listening|practice|dialogue|conversation|reflection)\.[a-zA-Z0-9]{1,32}$' or length(s.results::text)>12000 then raise exception 'invalid round'; end if;
   stage:=split_part(s.round_id,'.',1);
   insert into public.lesson_progress as p(journey_id,unit_id,activity_id,completed_at)
   values(journey,unit,stage,case when s.finished then now() end)
   on conflict(journey_id,unit_id) do update set activity_id=excluded.activity_id,completed_at=coalesce(p.completed_at,excluded.completed_at),revision=p.revision+1,updated_at=now();
 end if;
 update public.guided_lessons set minutes=s.minutes,round_id=s.round_id,results=s.results,social=s.social,teacher_leads=s.teacher_leads,started=s.started,finished=s.finished,revision=s.revision+1
 where journey_id=journey and unit_id=unit returning * into s;
 return s;
end $$;
revoke all on function public.guided_move(uuid,text,int,text,text,int) from public,anon,authenticated;
grant execute on function public.guided_move(uuid,text,int,text,text,int) to authenticated;

-- 202612010009_guided_preferences.sql
alter table public.profiles add column if not exists preferred_address text;
alter table public.profiles add column if not exists interests text;
alter table public.profiles add column if not exists favourite_food text;
alter table public.profiles add column if not exists learning_goal text;
alter table public.profiles add column if not exists study_schedule text;
alter table public.profiles add column if not exists preferred_minutes integer;
update public.profiles set
  preferred_address = coalesce(preferred_address, ''),
  interests = coalesce(interests, ''),
  favourite_food = coalesce(favourite_food, ''),
  learning_goal = coalesce(learning_goal, ''),
  study_schedule = coalesce(study_schedule, ''),
  preferred_minutes = coalesce(preferred_minutes, 45);
alter table public.profiles alter column preferred_address set default '';
alter table public.profiles alter column preferred_address set not null;
alter table public.profiles alter column interests set default '';
alter table public.profiles alter column interests set not null;
alter table public.profiles alter column favourite_food set default '';
alter table public.profiles alter column favourite_food set not null;
alter table public.profiles alter column learning_goal set default '';
alter table public.profiles alter column learning_goal set not null;
alter table public.profiles alter column study_schedule set default '';
alter table public.profiles alter column study_schedule set not null;
alter table public.profiles alter column preferred_minutes set default 45;
alter table public.profiles alter column preferred_minutes set not null;
grant update(preferred_address,interests,favourite_food,learning_goal,study_schedule,preferred_minutes) on public.profiles to authenticated;
create table if not exists public.lesson_materials(
 id uuid primary key default gen_random_uuid(), journey_id uuid not null references public.learning_journeys on delete cascade,
 unit_id text not null check(unit_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
 kind text not null check(kind in('word','question','exercise')),
 en text not null check(length(trim(en)) between 1 and 400),
 ru text not null check(length(trim(ru)) between 1 and 400)
);
alter table public.lesson_materials enable row level security;
revoke all on public.lesson_materials from public,anon,authenticated;
grant select,delete on public.lesson_materials to authenticated;
grant insert(journey_id,unit_id,kind,en,ru),update(kind,en,ru) on public.lesson_materials to authenticated;
drop policy if exists read_material on public.lesson_materials;
create policy read_material on public.lesson_materials for select to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id));
drop policy if exists write_material on public.lesson_materials;
create policy write_material on public.lesson_materials for all to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid())) with check(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid()));
