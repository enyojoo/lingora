-- Videos on memories: short clips (up to 50 MB) next to photos. They go straight from the phone to storage,
-- so they never pass through the app server. Safe to run more than once. Requires 024.

-- A file may now be a video.
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.memory_media'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.memory_media drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.memory_media add constraint memory_media_kind_check check (kind in ('image', 'audio', 'video'));

-- At most twelve files on one memory, three of them videos, and one recording.
create or replace function public.limit_memory_media() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.memory_media m where m.memory_id = new.memory_id) >= 12 then
    raise exception 'too many files' using errcode = '23514';
  end if;
  if new.kind = 'audio' and exists (select from public.memory_media m where m.memory_id = new.memory_id and m.kind = 'audio') then
    raise exception 'one recording per memory' using errcode = '23514';
  end if;
  if new.kind = 'video' and (select count(*) from public.memory_media m where m.memory_id = new.memory_id and m.kind = 'video') >= 3 then
    raise exception 'too many videos' using errcode = '23514';
  end if;
  return new;
end $$;

-- The storage bucket accepts video files up to 50 MB (photos and recordings are still checked by the app).
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'video/mp4', 'video/quicktime', 'video/webm']
where id = 'together-media';
