-- Memories timeline: a date for when the memory happened, and several photos (and a voice note) per memory.
-- Existing memories keep their single photo or recording: it is copied into the new table. Safe to run more than once.
-- Requires 006 (memories and the together-media bucket).

-- 1. When it happened (the day the person chooses; today by default), so memories sit on a timeline.
alter table public.memories add column if not exists happened_on date;
-- The memory safety trigger refuses changes made without a signed-in person (as in the SQL editor), so it is
-- switched off for this one-time backfill and straight back on.
alter table public.memories disable trigger prepare_memory;
update public.memories set happened_on = created_at::date where happened_on is null;
alter table public.memories enable trigger prepare_memory;
alter table public.memories alter column happened_on set default current_date;
alter table public.memories alter column happened_on set not null;
create index if not exists memories_timeline on public.memories (journey_id, happened_on desc, created_at desc);
grant insert (happened_on) on public.memories to authenticated;
grant update (happened_on) on public.memories to authenticated;

-- 2. Photos and the voice note of a memory.
create table if not exists public.memory_media (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories on delete cascade,
  journey_id uuid not null references public.learning_journeys on delete cascade,
  owner_id uuid not null,
  kind text not null check (kind in ('image', 'audio')),
  path text not null check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[a-f0-9]{64}$'),
  position smallint not null default 0 check (position between 0 and 11),
  width smallint check (width is null or width between 1 and 10000),
  height smallint check (height is null or height between 1 and 10000),
  created_at timestamptz not null default now(),
  unique (memory_id, path)
);
create index if not exists memory_media_by_memory on public.memory_media (memory_id, position);

-- At most twelve files on one memory.
create or replace function public.limit_memory_media() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.memory_media m where m.memory_id = new.memory_id) >= 12 then
    raise exception 'too many files' using errcode = '23514';
  end if;
  if new.kind = 'audio' and exists (select from public.memory_media m where m.memory_id = new.memory_id and m.kind = 'audio') then
    raise exception 'one recording per memory' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists limit_memory_media on public.memory_media;
create trigger limit_memory_media before insert on public.memory_media
  for each row execute function public.limit_memory_media();

alter table public.memory_media enable row level security;
revoke all on public.memory_media from public, anon, authenticated;
grant select, delete on public.memory_media to authenticated;
grant insert (memory_id, journey_id, owner_id, kind, path, position, width, height) on public.memory_media to authenticated;
grant update (position) on public.memory_media to authenticated;

-- Visible exactly when the memory is: your own, or your partner's once they have shared it.
drop policy if exists read_memory_media on public.memory_media;
create policy read_memory_media on public.memory_media for select to authenticated using (
  exists (select from public.memories m where m.id = memory_id)
);
drop policy if exists add_memory_media on public.memory_media;
create policy add_memory_media on public.memory_media for insert to authenticated with check (
  owner_id = auth.uid()
  and exists (select from public.memories m where m.id = memory_id and m.owner_id = auth.uid() and m.journey_id = memory_media.journey_id)
);
drop policy if exists change_memory_media on public.memory_media;
create policy change_memory_media on public.memory_media for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists remove_memory_media on public.memory_media;
create policy remove_memory_media on public.memory_media for delete to authenticated using (owner_id = auth.uid());

-- Existing single photos and recordings become the first file of their memory.
insert into public.memory_media (memory_id, journey_id, owner_id, kind, path, position)
  select m.id, m.journey_id, m.owner_id, m.media_kind, m.media_path, 0
  from public.memories m
  where m.media_path is not null and m.media_kind is not null
    and m.media_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[a-f0-9]{64}$'
on conflict do nothing;

-- 3. Storage: read a file when its memory is visible to you; add files to your own memories.
drop policy if exists memory_files_read on storage.objects;
create policy memory_files_read on storage.objects for select to authenticated using (
  bucket_id = 'together-media' and exists (
    select from public.memory_media mm
    join public.memories m on m.id = mm.memory_id
    join public.learning_journeys j on j.id = mm.journey_id
    where mm.path = name
      and auth.uid() in (j.learner_id, j.teacher_id)
      and (m.owner_id = auth.uid() or m.shared)
  )
);
drop policy if exists memory_files_upload on storage.objects;
create policy memory_files_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'together-media' and exists (
    select from public.memories m
    where m.owner_id = auth.uid()
      and name ~ ('^' || m.journey_id::text || '/' || m.owner_id::text || '/' || m.id::text || '/[a-f0-9]{64}$')
  )
);
