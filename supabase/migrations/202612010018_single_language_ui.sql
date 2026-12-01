-- The interface is shown in one language at a time. Existing "both" profiles take their first
-- language; everyone else keeps their choice. Requires 013. NOT applied to any hosted project by the app.
update public.profiles set mode = case when native_lang = 'ru' then 'ru' else 'en' end where mode = 'both';

do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%both%'
  loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.profiles drop constraint if exists profiles_mode_check;
alter table public.profiles add constraint profiles_mode_check check (mode in ('ru','en'));
