-- Requires public.learning_journeys from 202612010001_journeys.sql (run 001–009 first).
do $$
begin
  if to_regclass('public.learning_journeys') is null then
    raise exception 'Missing public.learning_journeys. Apply migrations 001 through 009, then run this file again.';
  end if;
end $$;

alter table public.learning_journeys
  drop constraint if exists learning_journeys_space_id_learner_id_fkey;

do $$
declare r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.learning_journeys'::regclass
      and c.contype = 'u'
  loop
    execute format(
      'alter table public.learning_journeys drop constraint if exists %I',
      r.conname
    );
  end loop;
end $$;

alter table public.learning_journeys
  alter column learner_id drop not null;

create unique index if not exists learning_journeys_one_per_space
  on public.learning_journeys(space_id);

create or replace function public.redeem_invitation(ticket text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  inv public.invitations; who uuid := auth.uid(); address text; seat_number int;
begin
  select lower(email) into address from auth.users where id=who and email_confirmed_at is not null;
  select * into inv from public.invitations where token_hash=encode(sha256(convert_to(ticket,'UTF8')),'hex') for update;
  if inv.space_id is null or address is null or address<>inv.email then raise exception 'invalid invitation'; end if;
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
    select t.space_id, t.user_id, l.user_id
    from public.space_members t
    left join public.space_members l on l.space_id = t.space_id and l.slot = 2
    where t.space_id = inv.space_id and t.slot = 1
  on conflict (space_id) do update
    set learner_id = coalesce(excluded.learner_id, public.learning_journeys.learner_id);
  return inv.space_id;
end $$;

insert into public.learning_journeys(space_id, teacher_id, learner_id)
select t.space_id, t.user_id, l.user_id
from public.space_members t
join public.space_members l on l.space_id = t.space_id and l.slot = 2
where t.slot = 1
on conflict (space_id) do update
  set learner_id = coalesce(excluded.learner_id, public.learning_journeys.learner_id);

insert into public.learning_journeys(space_id, teacher_id, learner_id)
select t.space_id, t.user_id, null
from public.space_members t
where t.slot = 1
  and not exists (
    select from public.space_members l
    where l.space_id = t.space_id and l.slot = 2
  )
on conflict (space_id) do nothing;