-- Lets a workspace owner end a pairing. Removing the partner deletes both learning directions
-- (journeys) and everything attached to them: progress, assignments, notes, shared memories.
-- Requires 013. NOT applied to any hosted project by the app.

-- What would be lost, shown to the owner before they confirm. Also returns the journey ids so the
-- server can delete the matching private files from storage.
create or replace function public.partner_removal_summary() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; other uuid; ids uuid[];
begin
  select s.id into sp from public.learning_spaces s where s.owner_id = me
    and exists (select from public.space_members m where m.space_id = s.id and m.user_id = me);
  if sp is null then raise exception 'access denied' using errcode = '42501'; end if;
  select user_id into other from public.space_members where space_id = sp and user_id <> me;
  if other is null then return jsonb_build_object('partner', false); end if;
  select coalesce(array_agg(id), '{}') into ids from public.learning_journeys
    where space_id = sp and (teacher_id = other or learner_id = other);
  return jsonb_build_object(
    'partner', true,
    'journeys', to_jsonb(ids),
    'progress', (select count(*) from public.lesson_progress where journey_id = any(ids)),
    'notes', (select count(*) from public.private_notes where journey_id = any(ids)),
    'memories', case when to_regclass('public.memories') is null then 0
      else (select count(*) from public.memories where journey_id = any(ids)) end,
    'assignments', case when to_regclass('public.assignments') is null then 0
      else (select count(*) from public.assignments where journey_id = any(ids)) end
  );
end $$;

create or replace function public.remove_partner() returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; other uuid;
begin
  select s.id into sp from public.learning_spaces s where s.owner_id = me
    and exists (select from public.space_members m where m.space_id = s.id and m.user_id = me);
  if sp is null then raise exception 'access denied' using errcode = '42501'; end if;
  select user_id into other from public.space_members where space_id = sp and user_id <> me;
  if other is null then raise exception 'no partner'; end if;
  -- The learner foreign key was dropped for teacher-first journeys, so delete explicitly.
  delete from public.learning_journeys where space_id = sp and (teacher_id = other or learner_id = other);
  delete from public.space_members where space_id = sp and user_id = other;
  -- A redeemed invitation would block creating a new one for the same seat.
  delete from public.invitations where space_id = sp;
  update public.learning_spaces set active_teacher = null where id = sp;
end $$;

revoke all on function public.partner_removal_summary(), public.remove_partner() from public, anon, authenticated;
grant execute on function public.partner_removal_summary(), public.remove_partner() to authenticated;
