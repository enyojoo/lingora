alter table public.profiles add column if not exists preferred_address text;
alter table public.profiles add column if not exists interests text;
alter table public.profiles add column if not exists favourite_food text;
alter table public.profiles add column if not exists learning_goal text;
alter table public.profiles add column if not exists study_schedule text;
alter table public.profiles add column if not exists preferred_minutes integer;
update public.profiles set
  preferred_address = coalesce(preferred_address, ''),
  interests = coalesce(interests, ''),
  favourite_food = coalesce(favourite_food, ''),
  learning_goal = coalesce(learning_goal, ''),
  study_schedule = coalesce(study_schedule, ''),
  preferred_minutes = coalesce(preferred_minutes, 45);
alter table public.profiles alter column preferred_address set default '';
alter table public.profiles alter column preferred_address set not null;
alter table public.profiles alter column interests set default '';
alter table public.profiles alter column interests set not null;
alter table public.profiles alter column favourite_food set default '';
alter table public.profiles alter column favourite_food set not null;
alter table public.profiles alter column learning_goal set default '';
alter table public.profiles alter column learning_goal set not null;
alter table public.profiles alter column study_schedule set default '';
alter table public.profiles alter column study_schedule set not null;
alter table public.profiles alter column preferred_minutes set default 45;
alter table public.profiles alter column preferred_minutes set not null;
grant update(preferred_address,interests,favourite_food,learning_goal,study_schedule,preferred_minutes) on public.profiles to authenticated;
create table if not exists public.lesson_materials(
 id uuid primary key default gen_random_uuid(), journey_id uuid not null references public.learning_journeys on delete cascade,
 unit_id text not null check(unit_id ~ '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$'),
 kind text not null check(kind in('word','question','exercise')),
 en text not null check(length(trim(en)) between 1 and 400),
 ru text not null check(length(trim(ru)) between 1 and 400)
);
alter table public.lesson_materials enable row level security;
revoke all on public.lesson_materials from public,anon,authenticated;
grant select,delete on public.lesson_materials to authenticated;
grant insert(journey_id,unit_id,kind,en,ru),update(kind,en,ru) on public.lesson_materials to authenticated;
drop policy if exists read_material on public.lesson_materials;
create policy read_material on public.lesson_materials for select to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id));
drop policy if exists write_material on public.lesson_materials;
create policy write_material on public.lesson_materials for all to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid())) with check(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid()));