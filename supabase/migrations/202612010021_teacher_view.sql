-- Teacher view: lets a learner choose whether their teacher sees study activity, adds an optional due
-- date to assignments, and gives the teacher one function that summarises how the learner is studying.
-- Safe to run more than once. Requires 002, 013 and 020 (run 020 first).

-- 1. The learner decides. On by default, because lesson progress is already visible to the teacher.
alter table public.profiles add column if not exists share_progress boolean not null default true;
grant update(share_progress) on public.profiles to authenticated;

-- 2. An optional due date on each assignment.
alter table public.assignments add column if not exists due_on date;

-- 3. A summary for the teacher. It returns counts, dates and the words that need practice: never notes,
--    answers or recordings. When the learner has switched sharing off it returns nothing but that fact.
create or replace function public.learner_activity(journey uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  j public.learning_journeys;
  shared boolean;
  result jsonb;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  select * into j from public.learning_journeys where id = journey and teacher_id = auth.uid();
  if not found then raise exception 'access denied' using errcode = '42501'; end if;
  if j.learner_id is null then
    return jsonb_build_object('shared', false, 'joined', false);
  end if;
  select coalesce(p.share_progress, true) into shared from public.profiles p where p.id = j.learner_id;
  if not coalesce(shared, true) then
    return jsonb_build_object('shared', false, 'joined', true);
  end if;
  select jsonb_build_object(
    'shared', true,
    'joined', true,
    'last_active', (
      select max(x.ts) from (
        select lp.updated_at as ts from public.lesson_progress lp where lp.journey_id = learner_activity.journey
        union all
        select vr.last_reviewed_at from public.vocabulary_reviews vr where vr.journey_id = learner_activity.journey
        union all
        select s.created_at from public.submissions s
          join public.assignments a on a.id = s.assignment_id
          where a.journey_id = learner_activity.journey
      ) x
    ),
    'recent', coalesce((
      select jsonb_agg(r.ts order by r.ts desc) from (
        select lp.updated_at as ts from public.lesson_progress lp
          where lp.journey_id = learner_activity.journey and lp.updated_at > now() - interval '8 days'
        union all
        select vr.last_reviewed_at from public.vocabulary_reviews vr
          where vr.journey_id = learner_activity.journey and vr.last_reviewed_at > now() - interval '8 days'
        union all
        select s.created_at from public.submissions s
          join public.assignments a on a.id = s.assignment_id
          where a.journey_id = learner_activity.journey and s.created_at > now() - interval '8 days'
        limit 200
      ) r
    ), '[]'::jsonb),
    'lessons_week', (
      select count(*) from public.lesson_progress lp
      where lp.journey_id = learner_activity.journey and lp.completed_at > now() - interval '7 days'
    ),
    'words_total', (select count(*) from public.vocabulary_reviews vr where vr.journey_id = learner_activity.journey),
    'words_due', (
      select count(*) from public.vocabulary_reviews vr
      where vr.journey_id = learner_activity.journey and vr.due_at <= now()
    ),
    'weak', coalesce((
      select jsonb_agg(jsonb_build_object(
        'lesson_id', w.lesson_id, 'term', w.term, 'lapses', w.lapses, 'mistake', w.source = 'mistake'))
      from (
        select vr.lesson_id, vr.term, vr.lapses, vr.source
        from public.vocabulary_reviews vr
        where vr.journey_id = learner_activity.journey and (vr.lapses > 0 or vr.source = 'mistake')
        order by vr.lapses desc, vr.due_at asc
        limit 5
      ) w
    ), '[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.learner_activity(uuid) from public, anon;
grant execute on function public.learner_activity(uuid) to authenticated;
