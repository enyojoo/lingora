-- The workspace owner can see the address their partner joined with (they typed it when inviting).
-- Both people see when the partner joined.
-- Requires 013. NOT applied to any hosted project by the app.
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
        'name', coalesce(theirs.pa, theirs.dn), 'native', theirs.native_lang,
        -- The date the invited person (not the owner) redeemed their invitation.
        'joined', (select max(i.redeemed_at) from public.invitations i
            where i.space_id = sp and i.redeemed_at is not null
              and i.email = (select lower(u.email) from auth.users u
                             where u.id = case when s.owner_id = me then other else me end)),
        -- Only the owner, who typed the address when inviting, sees it.
        'email', case when s.owner_id = me then (
            select i.email from public.invitations i
            where i.space_id = sp and i.redeemed_at is not null
              and i.email = (select lower(u.email) from auth.users u where u.id = other)
            limit 1) end) end,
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

revoke all on function public.workspace_state() from public, anon, authenticated;
grant execute on function public.workspace_state() to authenticated;
