-- Self-service workspaces: anyone can sign up, own a workspace, invite one partner, and the pair
-- chooses who teaches. Requires 001 through 012. NOT applied to any hosted project by the app.
do $$
begin
  if to_regclass('public.learning_journeys') is null then
    raise exception 'Missing public.learning_journeys. Apply migrations 001 through 012 first.';
  end if;
end $$;

alter table public.profiles add column if not exists native_lang text check (native_lang in ('en','ru'));
alter table public.learning_spaces add column if not exists owner_id uuid references auth.users on delete set null;
alter table public.learning_spaces add column if not exists active_teacher uuid;

-- Existing spaces: seat 1 was the English-speaking teacher, seat 2 the Russian-speaking learner.
update public.profiles p set native_lang = case m.slot when 1 then 'en' else 'ru' end
  from public.space_members m where m.user_id = p.id and p.native_lang is null;
update public.learning_spaces s set owner_id = (select user_id from public.space_members where space_id = s.id and slot = 1)
  where s.owner_id is null;
update public.learning_spaces s set active_teacher = (
    select teacher_id from public.learning_journeys j where j.space_id = s.id order by (j.source_lang = 'ru') desc limit 1
  ) where s.active_teacher is null;

create or replace function public.ensure_journeys(sp uuid) returns void
language plpgsql security definer set search_path='' as $$
declare a record; b record;
begin
  select m.user_id, p.native_lang into a from public.space_members m
    left join public.profiles p on p.id = m.user_id where m.space_id = sp and m.slot = 1;
  select m.user_id, p.native_lang into b from public.space_members m
    left join public.profiles p on p.id = m.user_id where m.space_id = sp and m.slot = 2;
  if a.user_id is null or b.user_id is null or a.native_lang is null or b.native_lang is null
     or a.native_lang = b.native_lang then
    return;
  end if;
  -- A teacher-first journey that was waiting for its learner.
  update public.learning_journeys set learner_id = b.user_id
    where space_id = sp and learner_id is null and teacher_id = a.user_id
      and source_lang = b.native_lang and target_lang = a.native_lang;
  insert into public.learning_journeys(space_id, teacher_id, learner_id, source_lang, target_lang)
    values (sp, a.user_id, b.user_id, b.native_lang, a.native_lang),
           (sp, b.user_id, a.user_id, a.native_lang, b.native_lang)
  on conflict (space_id, source_lang, target_lang) do nothing;
end $$;

create or replace function public.ensure_workspace(native text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; lang text := nullif(native, '');
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  if lang is not null and lang not in ('en','ru') then raise exception 'unsupported language'; end if;
  insert into public.profiles(id, mode, native_lang) values (me, coalesce(lang, 'ru'), lang)
    on conflict (id) do update set native_lang = coalesce(public.profiles.native_lang, excluded.native_lang);
  select space_id into sp from public.space_members where user_id = me order by slot limit 1;
  if sp is null then
    insert into public.learning_spaces(owner_id) values (me) returning id into sp;
    insert into public.space_members(space_id, user_id, slot) values (sp, me, 1);
  end if;
  return sp;
end $$;

create or replace function public.set_native_language(lang text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid;
begin
  if me is null or lang not in ('en','ru') then raise exception 'invalid language'; end if;
  select space_id into sp from public.space_members where user_id = me limit 1;
  if sp is not null and (select count(*) from public.space_members where space_id = sp) > 1 then
    raise exception 'language is fixed once a partner has joined';
  end if;
  update public.profiles set native_lang = lang where id = me;
end $$;

-- ticket_hash is the sha-256 of a secret the server shows to the owner once.
create or replace function public.invite_partner(partner_email text, ticket_hash text, valid_until timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; addr text := lower(trim(partner_email)); mine text;
begin
  select m.space_id into sp from public.space_members m
    join public.learning_spaces s on s.id = m.space_id
    where m.user_id = me and m.slot = 1 and s.owner_id = me;
  if sp is null then raise exception 'access denied' using errcode = '42501'; end if;
  if exists (select from public.space_members where space_id = sp and slot = 2) then
    raise exception 'partner already joined';
  end if;
  select lower(email) into mine from auth.users where id = me;
  if addr is null or addr !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(addr) > 254 or addr = mine then
    raise exception 'invalid email';
  end if;
  if ticket_hash !~ '^[a-f0-9]{64}$' or valid_until <= now() or valid_until > now() + interval '8 days' then
    raise exception 'invalid invitation';
  end if;
  delete from public.invitations where space_id = sp and redeemed_at is null;
  insert into public.invitations(space_id, seat, email, token_hash, expires_at)
    values (sp, 'learner', addr, ticket_hash, valid_until);
end $$;

create or replace function public.cancel_partner_invite() returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  delete from public.invitations i using public.learning_spaces s
    where i.space_id = s.id and s.owner_id = me and i.redeemed_at is null;
end $$;

create or replace function public.redeem_invitation(ticket text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  inv public.invitations; who uuid := auth.uid(); address text; seat_number int; mine uuid;
begin
  select lower(email) into address from auth.users where id = who and email_confirmed_at is not null;
  select * into inv from public.invitations where token_hash = encode(sha256(convert_to(ticket,'UTF8')),'hex') for update;
  if inv.space_id is null or address is null or address <> inv.email then raise exception 'invalid invitation'; end if;
  perform 1 from public.learning_spaces where id = inv.space_id for update;
  seat_number := case inv.seat when 'teacher' then 1 else 2 end;
  if inv.redeemed_at is not null then
    if exists (select from public.space_members where space_id = inv.space_id and user_id = who and slot = seat_number) then
      return inv.space_id;
    end if;
    raise exception 'invalid invitation';
  end if;
  if inv.expires_at <= now() then raise exception 'expired invitation'; end if;
  -- Leave an empty workspace of my own; refuse if it already holds a partner or progress.
  select space_id into mine from public.space_members where user_id = who and space_id <> inv.space_id limit 1;
  if mine is not null then
    if (select count(*) from public.space_members where space_id = mine) > 1
       or exists (select from public.learning_journeys j join public.lesson_progress p on p.journey_id = j.id where j.space_id = mine) then
      raise exception 'already in a workspace';
    end if;
    delete from public.learning_spaces where id = mine;
  end if;
  if exists (select from public.space_members where space_id = inv.space_id and slot = seat_number) then
    raise exception 'invalid invitation';
  end if;
  insert into public.space_members values (inv.space_id, who, seat_number);
  insert into public.profiles(id, mode, native_lang)
    values (who, case inv.seat when 'teacher' then 'en' else 'ru' end, case inv.seat when 'teacher' then 'en' else 'ru' end)
    on conflict (id) do update set native_lang = coalesce(public.profiles.native_lang, excluded.native_lang);
  update public.invitations set redeemed_at = now() where space_id = inv.space_id and seat = inv.seat;
  perform public.ensure_journeys(inv.space_id);
  return inv.space_id;
end $$;

-- "teach" makes me the teacher and my partner the learner; "learn" does the opposite.
create or replace function public.choose_role(role text) returns text
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; other uuid; chosen uuid;
begin
  if me is null or role not in ('teach','learn') then raise exception 'invalid role'; end if;
  select space_id into sp from public.space_members where user_id = me limit 1;
  select user_id into other from public.space_members where space_id = sp and user_id <> me;
  if sp is null or other is null then raise exception 'partner required'; end if;
  chosen := case role when 'teach' then me else other end;
  if not exists (select from public.learning_journeys where space_id = sp and teacher_id = chosen) then
    raise exception 'no course for this pair';
  end if;
  update public.learning_spaces set active_teacher = chosen where id = sp;
  return role;
end $$;

create or replace function public.workspace_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; s public.learning_spaces; other uuid; mine record; theirs record; result jsonb;
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  select space_id into sp from public.space_members where user_id = me limit 1;
  if sp is null then return null; end if;
  select * into s from public.learning_spaces where id = sp;
  select user_id into other from public.space_members where space_id = sp and user_id <> me;
  select native_lang into mine from public.profiles where id = me;
  select native_lang, nullif(trim(preferred_address), '') as pa, nullif(trim(display_name), '') as dn
    into theirs from public.profiles where id = other;
  result := jsonb_build_object(
    'space', sp,
    'owner', s.owner_id = me,
    'native', mine.native_lang,
    'partner', case when other is null then null else jsonb_build_object(
        'name', coalesce(theirs.pa, theirs.dn), 'native', theirs.native_lang) end,
    'pending', case when s.owner_id = me then (
        select jsonb_build_object('email', i.email, 'expires_at', i.expires_at)
        from public.invitations i where i.space_id = sp and i.redeemed_at is null limit 1) end,
    'activeTeacher', s.active_teacher,
    'role', case when s.active_teacher is null then null when s.active_teacher = me then 'teach' else 'learn' end,
    'journey', (select j.id from public.learning_journeys j where j.space_id = sp and j.teacher_id = s.active_teacher limit 1),
    'journeys', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'teacher', j.teacher_id = me, 'target', j.target_lang))
        from public.learning_journeys j where j.space_id = sp), '[]'::jsonb)
  );
  return result;
end $$;

revoke all on function
  public.ensure_journeys(uuid), public.ensure_workspace(text), public.set_native_language(text),
  public.invite_partner(text, text, timestamptz), public.cancel_partner_invite(),
  public.redeem_invitation(text), public.choose_role(text), public.workspace_state()
  from public, anon, authenticated;
grant execute on function
  public.ensure_workspace(text), public.set_native_language(text),
  public.invite_partner(text, text, timestamptz), public.cancel_partner_invite(),
  public.redeem_invitation(text), public.choose_role(text), public.workspace_state()
  to authenticated;

-- Give existing paired spaces both directions.
select public.ensure_journeys(id) from public.learning_spaces;
