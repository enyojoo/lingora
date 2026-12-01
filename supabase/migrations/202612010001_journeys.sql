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