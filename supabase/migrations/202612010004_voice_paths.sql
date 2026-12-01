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
