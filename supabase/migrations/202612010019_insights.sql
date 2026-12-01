-- "Know each other": love languages and a short personality profile, shared only when the owner
-- switches sharing on, plus feedback on suggested ways to show care. Requires 013.
-- NOT applied to any hosted project by the app.
create table if not exists public.insights (
  user_id uuid primary key references auth.users on delete cascade,
  love_receive text[], love_give text[],
  love_note text not null default '' check (length(love_note) <= 200),
  love_method text check (love_method in ('quiz','ranked')),
  love_updated_at timestamptz,
  personality jsonb, personality_updated_at timestamptz,
  share_love boolean not null default false,
  share_personality boolean not null default false
);
alter table public.insights enable row level security;
revoke all on public.insights from public, anon, authenticated;
grant select on public.insights to authenticated;
drop policy if exists own_insights on public.insights;
create policy own_insights on public.insights for select to authenticated using (user_id = auth.uid());

create table if not exists public.care_feedback (
  user_id uuid references auth.users on delete cascade,
  idea_id text check (idea_id ~ '^[a-z]{3,8}[0-9]{2}$'),
  status text not null check (status in ('done','skip')),
  updated_at timestamptz not null default now(),
  primary key (user_id, idea_id)
);
alter table public.care_feedback enable row level security;
revoke all on public.care_feedback from public, anon, authenticated;
grant select on public.care_feedback to authenticated;
drop policy if exists own_care_feedback on public.care_feedback;
create policy own_care_feedback on public.care_feedback for select to authenticated using (user_id = auth.uid());

create or replace function public.valid_love_order(items text[]) returns boolean
language sql immutable set search_path='' as $$
  select items is not null and cardinality(items) = 5
    and (select count(distinct x) from unnest(items) x) = 5
    and items <@ array['words','time','gifts','service','touch']
$$;

create or replace function public.save_love_languages(receive text[], give text[], note text, method text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  if not public.valid_love_order(receive) or (give is not null and not public.valid_love_order(give))
     or method not in ('quiz','ranked') or length(coalesce(note, '')) > 200 then
    raise exception 'invalid love languages';
  end if;
  insert into public.insights as i(user_id, love_receive, love_give, love_note, love_method, love_updated_at)
    values (auth.uid(), receive, give, trim(coalesce(note, '')), method, now())
  on conflict (user_id) do update set love_receive = excluded.love_receive, love_give = excluded.love_give,
    love_note = excluded.love_note, love_method = excluded.love_method, love_updated_at = now();
end $$;

create or replace function public.save_personality(scores jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare k text;
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  if scores is null or jsonb_typeof(scores) <> 'object' or (select count(*) from jsonb_object_keys(scores)) <> 5 then
    raise exception 'invalid personality';
  end if;
  foreach k in array array['o','c','e','a','s'] loop
    if jsonb_typeof(scores -> k) <> 'number' or (scores ->> k)::numeric < 0 or (scores ->> k)::numeric > 100 then
      raise exception 'invalid personality';
    end if;
  end loop;
  insert into public.insights as i(user_id, personality, personality_updated_at)
    values (auth.uid(), scores, now())
  on conflict (user_id) do update set personality = excluded.personality, personality_updated_at = now();
end $$;

create or replace function public.set_insight_sharing(love boolean, personality boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  insert into public.insights(user_id, share_love, share_personality)
    values (auth.uid(), coalesce(love, false), coalesce(personality, false))
  on conflict (user_id) do update set share_love = excluded.share_love, share_personality = excluded.share_personality;
end $$;

-- Only what the partner chose to share. Everything else stays invisible, including whether it exists.
create or replace function public.partner_insights() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); other uuid; r public.insights;
begin
  if me is null then raise exception 'access denied' using errcode = '42501'; end if;
  select b.user_id into other from public.space_members a
    join public.space_members b on b.space_id = a.space_id and b.user_id <> a.user_id
    where a.user_id = me limit 1;
  if other is null then return null; end if;
  select * into r from public.insights where user_id = other;
  return jsonb_build_object(
    'love', case when r.share_love and r.love_receive is not null then
      jsonb_build_object('receive', to_jsonb(r.love_receive), 'give', to_jsonb(r.love_give), 'note', r.love_note, 'updated', r.love_updated_at) end,
    'personality', case when r.share_personality and r.personality is not null then
      jsonb_build_object('scores', r.personality, 'updated', r.personality_updated_at) end,
    'sharesLove', coalesce(r.share_love, false),
    'sharesPersonality', coalesce(r.share_personality, false)
  );
end $$;

create or replace function public.mark_care_idea(idea text, status text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  if idea !~ '^[a-z]{3,8}[0-9]{2}$' or status not in ('done','skip','clear') then raise exception 'invalid idea'; end if;
  if status = 'clear' then
    delete from public.care_feedback where user_id = auth.uid() and idea_id = idea;
  else
    insert into public.care_feedback(user_id, idea_id, status) values (auth.uid(), idea, status)
    on conflict (user_id, idea_id) do update set status = excluded.status, updated_at = now();
  end if;
end $$;

create or replace function public.delete_my_insights() returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'access denied' using errcode = '42501'; end if;
  delete from public.insights where user_id = auth.uid();
  delete from public.care_feedback where user_id = auth.uid();
end $$;

revoke all on function public.valid_love_order(text[]), public.save_love_languages(text[], text[], text, text),
  public.save_personality(jsonb), public.set_insight_sharing(boolean, boolean), public.partner_insights(),
  public.mark_care_idea(text, text), public.delete_my_insights() from public, anon, authenticated;
grant execute on function public.save_love_languages(text[], text[], text, text), public.save_personality(jsonb),
  public.set_insight_sharing(boolean, boolean), public.partner_insights(), public.mark_care_idea(text, text),
  public.delete_my_insights() to authenticated;
