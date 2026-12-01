-- A withdrawn response can be replaced on the same assignment. Feedback belongs to the response the teacher read.
alter table public.submissions add column response_id uuid not null default gen_random_uuid() unique;
revoke insert,update(body) on public.teacher_feedback from authenticated;
create function public.review_submission(task_id uuid, response uuid, comment_body text) returns void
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
