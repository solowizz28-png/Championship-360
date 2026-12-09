

-- Migration 016: manager country selection.
--
-- This is a standard PostgreSQL migration.
-- Supabase-specific permissions and signup behaviour belong
-- in a later Supabase-only migration.

alter table public.profiles
  add column selected_country_code text
    references public.countries (code);

comment on column public.profiles.selected_country_code is
  'Country selected by the manager for their C360 football world.';
