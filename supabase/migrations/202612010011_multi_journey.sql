-- Two partners can each teach the other: one journey per language direction per space.
-- Requires 001 through 010. NOT applied to any hosted project by the app; review before running.
do $$
begin
  if to_regclass('public.learning_journeys') is null then
    raise exception 'Missing public.learning_journeys. Apply migrations 001 through 010 first.';
  end if;
end $$;

drop index if exists public.learning_journeys_one_per_space;
create unique index if not exists learning_journeys_one_per_direction
  on public.learning_journeys(space_id, source_lang, target_lang);

-- Invitation redemption keeps creating/updating the original Russian-to-English journey only.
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
  on conflict (space_id, source_lang, target_lang) do update
    set learner_id = coalesce(excluded.learner_id, public.learning_journeys.learner_id);
  return inv.space_id;
end $$;

-- Either member of a space can open the reversed journey (English to Russian, roles swapped).
-- Idempotent. Content for the Russian course is authored separately.
create or replace function public.start_reverse_journey(space uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid(); base public.learning_journeys; created uuid;
begin
  if me is null or not exists(select from public.space_members where space_id=space and user_id=me) then
    raise exception 'access denied' using errcode='42501';
  end if;
  select * into base from public.learning_journeys
    where space_id=space and source_lang='ru' and target_lang='en';
  if base.id is null or base.learner_id is null then
    raise exception 'both partners must join first';
  end if;
  insert into public.learning_journeys(space_id, teacher_id, learner_id, source_lang, target_lang)
    values(space, base.learner_id, base.teacher_id, 'en', 'ru')
  on conflict (space_id, source_lang, target_lang) do nothing
  returning id into created;
  if created is null then
    select id into created from public.learning_journeys
      where space_id=space and source_lang='en' and target_lang='ru';
  end if;
  return created;
end $$;
revoke all on function public.start_reverse_journey(uuid) from public, anon, authenticated;
grant execute on function public.start_reverse_journey(uuid) to authenticated;
