create table public.vocabulary_reviews (
  journey_id uuid references public.learning_journeys on delete cascade,
  lesson_id text check (lesson_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
  term text check(length(term) between 1 and 120),
  due_at timestamptz not null default now(),
  primary key(journey_id,lesson_id,term)
);
create index vocabulary_due on public.vocabulary_reviews(journey_id,due_at);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.learning_journeys on delete cascade,
  lesson_id text not null check(lesson_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
  activity_id text not null check(activity_id in ('words','listening','practice','dialogue','conversation')),
  prompt text not null check(length(trim(prompt)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index assignments_journey on public.assignments(journey_id,created_at desc);
create table public.submissions (
  assignment_id uuid primary key references public.assignments on delete cascade,
  body text not null default '' check(length(body)<=4000),
  voice_path text,
  withdrawn boolean not null default false,
  created_at timestamptz not null default now(),
  check(length(trim(body))>0 or voice_path is not null)
);
create table public.teacher_feedback (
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

create policy learner_vocabulary on public.vocabulary_reviews for all to authenticated using (
 exists(select from public.learning_journeys j where j.id=journey_id and j.learner_id=auth.uid())
);
create policy read_assignments on public.assignments for select to authenticated using (
 exists(select from public.learning_journeys j where j.id=journey_id)
);
create policy assign_as_teacher on public.assignments for insert to authenticated with check (
 exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid())
);
create policy read_submissions on public.submissions for select to authenticated using (
 exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where a.id=assignment_id and (j.learner_id=auth.uid() or not withdrawn))
);
create policy submit_as_learner on public.submissions for insert to authenticated with check (
 not withdrawn and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where a.id=assignment_id and j.learner_id=auth.uid() and
 (voice_path is null or voice_path=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'))
);
create policy withdraw_submission on public.submissions for update to authenticated using (
 exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id where a.id=assignment_id and j.learner_id=auth.uid())
) with check (withdrawn);
create policy delete_submission on public.submissions for delete to authenticated using (
 withdrawn and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id where a.id=assignment_id and j.learner_id=auth.uid())
);
create policy read_feedback on public.teacher_feedback for select to authenticated using (
 exists(select from public.submissions s where s.assignment_id=teacher_feedback.assignment_id and not s.withdrawn)
);
create policy author_feedback on public.teacher_feedback for all to authenticated using (
 exists(select from public.submissions s join public.assignments a on a.id=s.assignment_id join public.learning_journeys j on j.id=a.journey_id
 where s.assignment_id=teacher_feedback.assignment_id and not s.withdrawn and j.teacher_id=auth.uid())
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('lesson-voice','lesson-voice',false,4194304,array['audio/webm','audio/mp4','audio/ogg']);
create policy voice_read on storage.objects for select to authenticated using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where name=j.id::text||'/'||j.learner_id::text||'/'||a.id::text||'/voice'
 and (j.learner_id=auth.uid() or exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn and s.voice_path=name)))
);
create policy voice_upload on storage.objects for insert to authenticated with check (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and name=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'
 and not exists(select from public.submissions s where s.assignment_id=a.id))
);
create policy voice_delete on storage.objects for delete to authenticated using (
 bucket_id='lesson-voice' and exists(select from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 where j.learner_id=auth.uid() and name=j.id::text||'/'||auth.uid()::text||'/'||a.id::text||'/voice'
 and not exists(select from public.submissions s where s.assignment_id=a.id and not s.withdrawn))
);
