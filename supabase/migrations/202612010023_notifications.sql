-- In-app inbox (the notification bell). Rows are written only by the database itself, when something happens
-- that the other person should know about: homework given, an answer sent, feedback left, an invitation to study
-- a lesson together, a word game started. Each person can read and mark their own. Safe to run more than once.
-- Requires 001, 002, 008, 013 and 022.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  journey_id uuid references public.learning_journeys on delete cascade,
  kind text not null check (kind in ('homework_new', 'homework_answer', 'homework_feedback', 'lesson_invite', 'duel_started')),
  -- Only ids and a display name: never the text of an answer, a note or a recording.
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_inbox on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists own_notifications_read on public.notifications;
create policy own_notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists own_notifications_update on public.notifications;
create policy own_notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_notifications_delete on public.notifications;
create policy own_notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- The bell updates the moment something arrives (it also checks every half minute without this).
do $$
begin
  if exists (select from pg_publication where pubname = 'supabase_realtime')
     and not exists (select from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- A person's display name as their partner sees it.
create or replace function public.display_name_of(person uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(p.preferred_address), ''), nullif(trim(p.display_name), ''), '')
  from public.profiles p where p.id = person;
$$;

-- Adds one notification. The same unread notice about the same thing is not repeated within a quarter hour.
create or replace function public.notify_person(recipient uuid, journey uuid, notice text, details jsonb, dedupe text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if recipient is null then return; end if;
  if dedupe is not null and exists (
    select from public.notifications n
    where n.user_id = recipient and n.kind = notice and n.read_at is null
      and n.data ->> 'key' = dedupe and n.created_at > now() - interval '15 minutes'
  ) then
    return;
  end if;
  insert into public.notifications (user_id, journey_id, kind, data)
    values (recipient, journey, notice, coalesce(details, '{}'::jsonb) || jsonb_build_object('key', dedupe));
  -- Keep each inbox short: notices older than two months go.
  delete from public.notifications n where n.user_id = recipient and n.created_at < now() - interval '60 days';
end $$;

-- Homework given: tell the learner.
create or replace function public.on_assignment_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j public.learning_journeys;
begin
  select * into j from public.learning_journeys where id = new.journey_id;
  if found then
    perform public.notify_person(j.learner_id, j.id, 'homework_new',
      jsonb_build_object('assignment', new.id, 'lesson', new.lesson_id, 'actor', public.display_name_of(j.teacher_id)),
      new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists notify_assignment on public.assignments;
create trigger notify_assignment after insert on public.assignments
  for each row execute function public.on_assignment_created();

-- An answer sent: tell the teacher.
create or replace function public.on_submission_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; j public.learning_journeys;
begin
  select * into a from public.assignments where id = new.assignment_id;
  if found then
    select * into j from public.learning_journeys where id = a.journey_id;
    if found then
      perform public.notify_person(j.teacher_id, j.id, 'homework_answer',
        jsonb_build_object('assignment', a.id, 'lesson', a.lesson_id, 'actor', public.display_name_of(j.learner_id)),
        a.id::text);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_submission on public.submissions;
create trigger notify_submission after insert on public.submissions
  for each row execute function public.on_submission_created();

-- Feedback left: tell the learner.
create or replace function public.on_feedback_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; j public.learning_journeys;
begin
  select * into a from public.assignments where id = new.assignment_id;
  if found then
    select * into j from public.learning_journeys where id = a.journey_id;
    if found then
      perform public.notify_person(j.learner_id, j.id, 'homework_feedback',
        jsonb_build_object('assignment', a.id, 'lesson', a.lesson_id, 'actor', public.display_name_of(j.teacher_id)),
        a.id::text);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_feedback on public.teacher_feedback;
create trigger notify_feedback after insert on public.teacher_feedback
  for each row execute function public.on_feedback_created();

-- An invitation to study a lesson together: tell the other person.
create or replace function public.on_lesson_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j public.learning_journeys;
begin
  if new.social is distinct from old.social and new.social in ('offer', 'invite') then
    select * into j from public.learning_journeys where id = new.journey_id;
    if found then
      if new.social = 'offer' then
        perform public.notify_person(j.learner_id, j.id, 'lesson_invite',
          jsonb_build_object('lesson', new.unit_id, 'actor', public.display_name_of(j.teacher_id)), new.unit_id);
      else
        perform public.notify_person(j.teacher_id, j.id, 'lesson_invite',
          jsonb_build_object('lesson', new.unit_id, 'actor', public.display_name_of(j.learner_id)), new.unit_id);
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_lesson_invite on public.guided_lessons;
create trigger notify_lesson_invite after update on public.guided_lessons
  for each row execute function public.on_lesson_invite();

-- A word game started: tell the other player.
create or replace function public.on_duel_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j public.learning_journeys; other uuid;
begin
  select * into j from public.learning_journeys where id = new.journey_id;
  if found then
    other := case when new.host_id = j.teacher_id then j.learner_id else j.teacher_id end;
    perform public.notify_person(other, j.id, 'duel_started',
      jsonb_build_object('session', new.id, 'game', new.game, 'lesson', new.lesson_id, 'actor', public.display_name_of(new.host_id)),
      new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists notify_duel on public.word_duels;
create trigger notify_duel after insert on public.word_duels
  for each row execute function public.on_duel_created();

-- Triggers and helpers are internal: nobody calls them directly.
revoke all on function
  public.display_name_of(uuid),
  public.notify_person(uuid, uuid, text, jsonb, text),
  public.on_assignment_created(),
  public.on_submission_created(),
  public.on_feedback_created(),
  public.on_lesson_invite(),
  public.on_duel_created()
from public, anon, authenticated;
