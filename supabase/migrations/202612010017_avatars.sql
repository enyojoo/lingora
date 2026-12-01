-- Profile photos (private bucket, visible to the owner and their partner) and the partner's last
-- sign-in time (hidden when they switch presence off). Requires 016. NOT applied to any hosted
-- project by the app.
alter table public.profiles add column if not exists avatar_path text
  check (avatar_path is null or length(avatar_path) <= 200);
grant update(avatar_path) on public.profiles to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('profile-photos', 'profile-photos', false, 524288, array['image/jpeg','image/png','image/webp'])
  on conflict (id) do update set
    name = excluded.name, public = excluded.public,
    file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Objects live under "<user id>/<file>". The owner and the other member of their space can read.
create or replace function public.can_see_profile_photo(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select split_part(object_name, '/', 1) = auth.uid()::text
    or exists (
      select from public.space_members a join public.space_members b on b.space_id = a.space_id
      where a.user_id = auth.uid() and b.user_id::text = split_part(object_name, '/', 1))
$$;
revoke all on function public.can_see_profile_photo(text) from public, anon, authenticated;
grant execute on function public.can_see_profile_photo(text) to authenticated;

drop policy if exists profile_photo_read on storage.objects;
create policy profile_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos' and public.can_see_profile_photo(name));
drop policy if exists profile_photo_write on storage.objects;
create policy profile_photo_write on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists profile_photo_replace on storage.objects;
create policy profile_photo_replace on storage.objects for update to authenticated
  using (bucket_id = 'profile-photos' and split_part(name, '/', 1) = auth.uid()::text)
  with check (bucket_id = 'profile-photos' and split_part(name, '/', 1) = auth.uid()::text);
drop policy if exists profile_photo_delete on storage.objects;
create policy profile_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and split_part(name, '/', 1) = auth.uid()::text);

create or replace function public.workspace_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); sp uuid; s public.learning_spaces; other uuid; mine record; theirs record; result jsonb; seen timestamptz; signed timestamptz;
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  select space_id into sp from public.space_members where user_id = me limit 1;
  if sp is null then return null; end if;
  select * into s from public.learning_spaces where id = sp;
  select user_id into other from public.space_members where space_id = sp and user_id <> me;
  select native_lang into mine from public.profiles where id = me;
  select native_lang, nullif(trim(preferred_address), '') as pa, nullif(trim(display_name), '') as dn, share_presence, avatar_path
    into theirs from public.profiles where id = other;
  select last_sign_in_at into signed from auth.users where id = other;
  select last_seen_at into seen from public.space_members where space_id = sp and user_id = other;
  result := jsonb_build_object(
    'space', sp,
    'owner', s.owner_id = me,
    'native', mine.native_lang,
    'partner', case when other is null then null else jsonb_build_object(
        'name', coalesce(theirs.pa, theirs.dn), 'native', theirs.native_lang,
        -- Presence is shared only while the partner has it switched on.
        'online', coalesce(theirs.share_presence, true) and seen is not null and seen > now() - interval '2 minutes',
        'lastSeen', case when coalesce(theirs.share_presence, true) then seen end,
        'lastSignIn', case when coalesce(theirs.share_presence, true) then signed end,
        'avatar', theirs.avatar_path,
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
