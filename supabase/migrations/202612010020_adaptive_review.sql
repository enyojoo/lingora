-- Adaptive vocabulary review: each saved word remembers how far along it is (streak), how often it was
-- forgotten (lapses), when it was last reviewed, and whether the learner saved it or the app added it
-- after a mistake in a game. Safe to run more than once. Requires 002.
alter table public.vocabulary_reviews add column if not exists streak smallint not null default 0;
alter table public.vocabulary_reviews add column if not exists lapses smallint not null default 0;
alter table public.vocabulary_reviews add column if not exists last_reviewed_at timestamptz;
alter table public.vocabulary_reviews add column if not exists source text not null default 'saved';

alter table public.vocabulary_reviews drop constraint if exists vocabulary_reviews_streak_check;
alter table public.vocabulary_reviews add constraint vocabulary_reviews_streak_check check (streak between 0 and 6);
alter table public.vocabulary_reviews drop constraint if exists vocabulary_reviews_lapses_check;
alter table public.vocabulary_reviews add constraint vocabulary_reviews_lapses_check check (lapses between 0 and 1000);
alter table public.vocabulary_reviews drop constraint if exists vocabulary_reviews_source_check;
alter table public.vocabulary_reviews add constraint vocabulary_reviews_source_check check (source in ('saved','mistake'));

-- The learner may update the schedule and the counters of their own words, nothing else.
grant update(due_at, streak, lapses, last_reviewed_at) on public.vocabulary_reviews to authenticated;

-- Today's check: how many words are due, and how many the app added after mistakes.
create index if not exists vocabulary_source on public.vocabulary_reviews(journey_id, source);
