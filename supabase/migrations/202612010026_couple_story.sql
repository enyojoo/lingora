-- The partner page: our story (the day we started dating, where we are, how we met), milestones, birthdays,
-- and reminders in the bell. Safe to run more than once. Requires 001, 006, 013, 023 and 024 (memories).
-- No email and no outside service: reminders are written into the existing in-app inbox when someone opens the app.

-- A member of this pair (the signed-in person), without exposing the member list.
create or replace function public.in_space(space uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.space_members m where m.space_id = space and m.user_id = auth.uid());
$$;
revoke all on function public.in_space(uuid) from public, anon;
grant execute on function public.in_space(uuid) to authenticated;

-- 1. Our story: one row per pair. Either partner can edit it.
create table if not exists public.couple_story (
  space_id uuid primary key references public.learning_spaces on delete cascade,
  started_on date,
  stage text not null default '' check (char_length(stage) <= 40),
  how_met text not null default '' check (char_length(how_met) <= 500),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.couple_story enable row level security;
revoke all on public.couple_story from public, anon, authenticated;
grant select on public.couple_story to authenticated;
grant insert (space_id, started_on, stage, how_met) on public.couple_story to authenticated;
grant update (started_on, stage, how_met) on public.couple_story to authenticated;
drop policy if exists story_read on public.couple_story;
create policy story_read on public.couple_story for select to authenticated using (public.in_space(space_id));
drop policy if exists story_insert on public.couple_story;
create policy story_insert on public.couple_story for insert to authenticated with check (public.in_space(space_id));
drop policy if exists story_update on public.couple_story;
create policy story_update on public.couple_story for update to authenticated
  using (public.in_space(space_id)) with check (public.in_space(space_id));

create or replace function public.prepare_story() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.started_on is not null and (new.started_on < date '1900-01-01' or new.started_on > current_date + 1) then
    raise exception 'invalid date' using errcode = '22023';
  end if;
  new.stage := trim(new.stage);
  new.how_met := trim(new.how_met);
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists prepare_story on public.couple_story;
create trigger prepare_story before insert or update on public.couple_story
  for each row execute function public.prepare_story();

-- 2. Milestones: dated moments, shared by the pair. Either partner can add, change or remove one.
create table if not exists public.couple_milestones (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.learning_spaces on delete cascade,
  kind text not null check (kind in ('first_date', 'first_kiss', 'first_trip', 'met_family', 'moved_in', 'engaged', 'wedding', 'custom')),
  title text not null default '' check (char_length(title) <= 80),
  happened_on date not null,
  memory_id uuid references public.memories on delete set null,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists couple_milestones_space on public.couple_milestones (space_id, happened_on);
alter table public.couple_milestones enable row level security;
revoke all on public.couple_milestones from public, anon, authenticated;
grant select, delete on public.couple_milestones to authenticated;
grant insert (space_id, kind, title, happened_on, memory_id) on public.couple_milestones to authenticated;
grant update (kind, title, happened_on, memory_id) on public.couple_milestones to authenticated;
drop policy if exists milestones_read on public.couple_milestones;
create policy milestones_read on public.couple_milestones for select to authenticated using (public.in_space(space_id));
drop policy if exists milestones_insert on public.couple_milestones;
create policy milestones_insert on public.couple_milestones for insert to authenticated with check (public.in_space(space_id));
drop policy if exists milestones_update on public.couple_milestones;
create policy milestones_update on public.couple_milestones for update to authenticated
  using (public.in_space(space_id)) with check (public.in_space(space_id));
drop policy if exists milestones_delete on public.couple_milestones;
create policy milestones_delete on public.couple_milestones for delete to authenticated using (public.in_space(space_id));

create or replace function public.prepare_milestone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.happened_on < date '1900-01-01' or new.happened_on > current_date + 1 then
    raise exception 'invalid date' using errcode = '22023';
  end if;
  new.title := trim(new.title);
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if (select count(*) from public.couple_milestones c where c.space_id = new.space_id) >= 200 then
      raise exception 'too many milestones' using errcode = '54000';
    end if;
  else
    new.space_id := old.space_id;
    new.created_by := old.created_by;
  end if;
  -- A linked memory must belong to this pair's journeys.
  if new.memory_id is not null and not exists (
    select from public.memories m join public.learning_journeys j on j.id = m.journey_id
    where m.id = new.memory_id and j.space_id = new.space_id
  ) then
    raise exception 'memory not found' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists prepare_milestone on public.couple_milestones;
create trigger prepare_milestone before insert or update on public.couple_milestones
  for each row execute function public.prepare_milestone();

-- 3. Birthdays live on each person's own profile. The year is optional. Sharing with the partner is on by default
--    and can be switched off.
alter table public.profiles add column if not exists birth_month smallint;
alter table public.profiles add column if not exists birth_day smallint;
alter table public.profiles add column if not exists birth_year smallint;
alter table public.profiles add column if not exists share_birthday boolean not null default true;
alter table public.profiles drop constraint if exists profiles_birthday_valid;
alter table public.profiles add constraint profiles_birthday_valid check (
  (birth_month is null and birth_day is null and birth_year is null)
  or (birth_month between 1 and 12 and birth_day between 1 and
      case birth_month when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30 else 31 end
      and (birth_year is null or birth_year between 1900 and 2100))
);
grant update (birth_month, birth_day, birth_year, share_birthday) on public.profiles to authenticated;

-- The partner's birthday, only while they share it.
create or replace function public.partner_birthday() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid; p record;
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  select o.user_id into other from public.space_members o
    where o.user_id <> me and o.space_id = (select m.space_id from public.space_members m where m.user_id = me limit 1) limit 1;
  if other is null then return null; end if;
  select birth_month, birth_day, birth_year, share_birthday into p from public.profiles where id = other;
  if not found or p.birth_month is null or not coalesce(p.share_birthday, true) then return null; end if;
  return jsonb_build_object('month', p.birth_month, 'day', p.birth_day, 'year', p.birth_year);
end $$;
revoke all on function public.partner_birthday() from public, anon, authenticated;
grant execute on function public.partner_birthday() to authenticated;

-- 4. Reminders. The inbox gets a new kind of notice.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('homework_new', 'homework_answer', 'homework_feedback', 'lesson_invite', 'duel_started', 'reminder'));

-- The next time a yearly date falls (Feb 29 falls on Feb 28 in other years).
create or replace function public.next_yearly(m int, d int, today date) returns date
language sql immutable set search_path = '' as $$
  select case when a >= today then a else b end
  from (select
    make_date(extract(year from today)::int, m, least(d, extract(day from (make_date(extract(year from today)::int, m, 1) + interval '1 month - 1 day'))::int)) as a,
    make_date(extract(year from today)::int + 1, m, least(d, extract(day from (make_date(extract(year from today)::int + 1, m, 1) + interval '1 month - 1 day'))::int)) as b) x;
$$;

-- Writes the reminders that are due for the signed-in person and returns how many were added. A reminder comes
-- once a week ahead (the first time the app is opened in that week) and once on the day. Each is written once.
create or replace function public.sync_couple_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); sp uuid; zone text; today date; added int := 0;
  story public.couple_story; theirs jsonb; partner_name text; r record;
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  select space_id into sp from public.space_members where user_id = me limit 1;
  if sp is null then return 0; end if;
  select coalesce(nullif(review_timezone, ''), 'UTC') into zone from public.profiles where id = me;
  begin
    today := (now() at time zone coalesce(zone, 'UTC'))::date;
  exception when others then
    today := (now() at time zone 'UTC')::date;
  end;
  select * into story from public.couple_story where space_id = sp;
  theirs := public.partner_birthday();
  select public.display_name_of(o.user_id) into partner_name
    from public.space_members o where o.space_id = sp and o.user_id <> me limit 1;

  for r in
    -- the partner's birthday
    select 'birthday' as event, 'b' as ref, (theirs ->> 'month')::int as m, (theirs ->> 'day')::int as d,
           (theirs ->> 'year')::int as since, ''::text as kind, ''::text as title
      where theirs is not null
    union all
    -- the day they started dating
    select 'anniversary', 'a', extract(month from story.started_on)::int, extract(day from story.started_on)::int,
           extract(year from story.started_on)::int, '', ''
      where story.started_on is not null
    union all
    select 'milestone', c.id::text, extract(month from c.happened_on)::int, extract(day from c.happened_on)::int,
           extract(year from c.happened_on)::int, c.kind, c.title
      from public.couple_milestones c where c.space_id = sp
  loop
    declare
      due date := public.next_yearly(r.m, r.d, today);
      ahead int := due - today;
      lead text := case when ahead = 0 then 'day' when ahead <= 7 then 'week' end;
      years int := case when r.since is null then null else extract(year from due)::int - r.since end;
      ident text;
    begin
      continue when lead is null or (years is not null and years < 1 and r.event <> 'birthday');
      ident := r.event || ':' || r.ref || ':' || extract(year from due)::int || ':' || lead;
      continue when exists (select from public.notifications n where n.user_id = me and n.kind = 'reminder' and n.data ->> 'key' = ident);
      insert into public.notifications (user_id, kind, data) values (me, 'reminder', jsonb_strip_nulls(jsonb_build_object(
        'key', ident, 'event', r.event, 'days', ahead, 'years', years,
        'name', case when r.event = 'birthday' then left(partner_name, 40) end,
        'what', case when r.event = 'milestone' then r.kind end,
        'title', case when r.event = 'milestone' then nullif(left(r.title, 80), '') end)));
      added := added + 1;
    end;
  end loop;
  return added;
end $$;
revoke all on function public.sync_couple_reminders() from public, anon, authenticated;
grant execute on function public.sync_couple_reminders() to authenticated;
