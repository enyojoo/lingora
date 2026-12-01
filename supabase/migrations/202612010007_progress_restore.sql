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
