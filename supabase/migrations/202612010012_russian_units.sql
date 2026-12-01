-- Accept Russian-course lesson ids (en-ru-001 .. en-ru-072) wherever ru-en ids are accepted.
-- Requires 001 through 011. NOT applied to any hosted project by the app; review before running.
do $$
declare r record; def text;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, pg_get_constraintdef(c.oid) as def
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public' and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$%'
  loop
    def := replace(r.def, '^ru-en-(00[1-9]|0[1-6][0-9]|07[0-2])$', '^(ru-en|en-ru)-(00[1-9]|0[1-6][0-9]|07[0-2])$');
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, def);
  end loop;
end $$;
