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
