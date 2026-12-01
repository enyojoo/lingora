alter table public.profiles add column review_timezone text not null default 'UTC'
  check(length(review_timezone) between 1 and 100);
grant update(review_timezone) on public.profiles to authenticated;

-- An interrupted upload can be discarded on the next visit before a new answer is shared.
create function public.pending_voice_uploads(journey uuid) returns table(assignment_id uuid)
language sql stable security invoker set search_path='' as $$
 select a.id from public.assignments a join public.learning_journeys j on j.id=a.journey_id
 join storage.objects o on o.bucket_id='lesson-voice'
 and o.name=j.id::text||'/'||j.learner_id::text||'/'||a.id::text||'/voice'
 where j.id=journey and j.learner_id=auth.uid()
 and not exists(select from public.submissions s where s.assignment_id=a.id)
$$;
revoke all on function public.pending_voice_uploads(uuid) from public,anon;
grant execute on function public.pending_voice_uploads(uuid) to authenticated;
