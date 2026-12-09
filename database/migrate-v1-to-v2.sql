-- =============================================================================
-- DHEYA ABBAS — migration v1 → v2 (pre-release audit)
-- File: database/migrate-v1-to-v2.sql
--
-- ONLY needed if you already ran an earlier version of schema.sql against a
-- live project. A fresh install does NOT need this file: run
-- schema.sql → policies.sql → seed.sql instead.
--
-- Idempotent: safe to run twice.
-- =============================================================================

begin;

-- 1. Example-content flag -----------------------------------------------------
alter table public.articles
  add column if not exists is_starter_example boolean not null default false;

alter table public.articles drop constraint if exists articles_starter_examples_stay_drafts;
alter table public.articles
  add constraint articles_starter_examples_stay_drafts
  check (not (is_starter_example and status = 'published'));

-- 2. Projects: an unconfirmed status is now NULL, not a guessed stage --------
alter table public.projects alter column status drop not null;
alter table public.projects drop constraint if exists projects_status_check;
alter table public.projects
  add constraint projects_status_check
  check (status is null or status in ('concept', 'in_development', 'completed', 'archived'));

update public.projects set status = null where status = 'in_development';

-- 3. Mutable counters replaced by event tables -------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'articles'
               and column_name = 'view_count') then
    -- preserve nothing: the old counter was client-incrementable and therefore
    -- not trustworthy. Historic totals are intentionally dropped.
    alter table public.articles drop column view_count;
  end if;

  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'advertisements'
               and column_name = 'impression_count') then
    alter table public.advertisements drop column impression_count;
  end if;
end $$;

-- 4. Remove the old unthrottled RPC if present -------------------------------
drop function if exists public.increment_article_views(text);

-- 5. Profile role fallback removed — app_metadata only -----------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

commit;

-- After this file, re-run policies.sql (it drops and recreates every policy).
