alter table public.profiles add column preferred_address text not null default '' check(length(preferred_address)<=80),
 add column interests text not null default '' check(length(interests)<=180),
 add column favourite_food text not null default '' check(length(favourite_food)<=80),
 add column learning_goal text not null default '' check(length(learning_goal)<=180),
 add column study_schedule text not null default '' check(length(study_schedule)<=120),
 add column preferred_minutes integer not null default 45 check(preferred_minutes in(30,45));
grant update(preferred_address,interests,favourite_food,learning_goal,study_schedule,preferred_minutes) on public.profiles to authenticated;
create table public.lesson_materials(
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
create policy read_material on public.lesson_materials for select to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id));
create policy write_material on public.lesson_materials for all to authenticated using(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid())) with check(exists(select from public.learning_journeys j where j.id=journey_id and j.teacher_id=auth.uid()));
