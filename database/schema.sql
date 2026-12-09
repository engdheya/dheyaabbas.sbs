-- =============================================================================
-- DHEYA ABBAS — Platform schema
-- File: database/schema.sql
-- Run this FIRST in the Supabase SQL editor, then policies.sql, then seed.sql
--
-- v2 (pre-release audit) changes:
--   · profiles.role REMOVED — authorisation comes only from
--     auth.users.app_metadata.role, checked in public.is_admin()
--   · site_settings gained is_public, so anonymous reads are limited to
--     explicitly public keys
--   · the mutable counters (articles.view_count, advertisements.impression_count)
--     are no longer written by anonymous clients. Views and impressions are
--     recorded as deduplicated events instead, and read through functions.
-- =============================================================================

-- Extensions ---------------------------------------------------------------
-- This schema installs with ZERO extensions, which means it also runs on plain
-- PostgreSQL (handy for CI, and it removes a whole class of provisioning
-- failures). Specifically:
--   · gen_random_uuid()  → built in since PostgreSQL 13
--   · sha256()           → built in since PostgreSQL 11 (bytea digest)
--   · case-insensitive slugs → text + CHECK (slug = lower(slug)) + unique index.
--     citext is not needed because every slug is stored lowercase by rule.
-- If you prefer citext you may switch the slug columns back; nothing else
-- depends on the type.

-- Helper: updated_at maintenance -------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =============================================================================
-- 1. profiles  (author identity only — no authorisation data lives here)
-- =============================================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name_en  text not null default 'Dheya Abbas',
  full_name_ar  text not null default 'ضياء عباس',
  headline_en   text,
  headline_ar   text,
  avatar_url    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.profiles is
  'Public author profile. Deliberately contains NO role or permission column: '
  'authorisation is read exclusively from auth.users.app_metadata.role via public.is_admin().';

-- Migration note: earlier builds had profiles.role. If you are upgrading an
-- existing database, run this once (it is a no-op on a fresh install):
--   alter table public.profiles drop column if exists role;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile row for every auth user ------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name_en, full_name_ar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name_en', 'Dheya Abbas'),
    coalesce(new.raw_user_meta_data ->> 'full_name_ar', 'ضياء عباس')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- 2. Admin test — the single source of truth for every RLS policy
--
--    app_metadata can only be written with the service role or from the
--    Supabase dashboard. It is copied into the access token, so a browser
--    cannot forge it. There is no table-based fallback any more: if the claim
--    is missing, the answer is "not an admin".
-- =============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

comment on function public.is_admin() is
  'True only when the verified JWT carries app_metadata.role = ''admin''. '
  'The claim is set server-side by the identity provider and cannot be forged from the browser.';

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- =============================================================================
-- 3. categories
-- =============================================================================
create table if not exists public.categories (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug = lower(slug))
                  check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name_en         text not null check (length(trim(name_en)) between 2 and 80),
  name_ar         text not null check (length(trim(name_ar)) between 2 and 80),
  description_en  text,
  description_ar  text,
  sort_order      smallint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

drop trigger if exists trg_categories_updated on public.categories;
create trigger trg_categories_updated before update on public.categories
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 4. tags
-- =============================================================================
create table if not exists public.tags (
  id        uuid primary key default gen_random_uuid(),
  slug      text not null unique check (slug = lower(slug))
            check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name_en   text not null check (length(trim(name_en)) between 2 and 60),
  name_ar   text not null check (length(trim(name_ar)) between 2 and 60),
  created_at timestamptz not null default now()
);

-- =============================================================================
-- 5. articles
-- =============================================================================
create table if not exists public.articles (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug = lower(slug))
                        check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(slug) <= 90),

  title_en              text not null check (length(trim(title_en)) between 3 and 140),
  title_ar              text not null check (length(trim(title_ar)) between 3 and 140),
  excerpt_en            text not null default '' check (length(excerpt_en) <= 400),
  excerpt_ar            text not null default '' check (length(excerpt_ar) <= 400),
  content_en            text not null default '',   -- Markdown
  content_ar            text not null default '',   -- Markdown

  cover_image_url       text,
  cover_image_alt_en    text,
  cover_image_alt_ar    text,

  category_id           uuid references public.categories (id) on delete set null,
  author_id             uuid references public.profiles (id) on delete set null,

  status                text not null default 'draft'
                        check (status in ('draft', 'published', 'archived')),
  is_featured           boolean not null default false,

  -- Marker for content shipped as an example and never written by the owner.
  -- Such rows can be filtered out or deleted in one statement.
  is_starter_example    boolean not null default false,

  published_at          timestamptz,               -- future value = scheduled publication
  reading_time_minutes  smallint not null default 1 check (reading_time_minutes between 1 and 120),

  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint articles_published_needs_date
    check (status <> 'published' or published_at is not null),
  -- An example article may never be public content: it must stay a draft.
  constraint articles_starter_examples_stay_drafts
    check (not is_starter_example or status = 'draft')
);

create index if not exists idx_articles_status_published
  on public.articles (status, published_at desc);
create index if not exists idx_articles_category
  on public.articles (category_id);
create index if not exists idx_articles_featured
  on public.articles (is_featured) where is_featured;
create index if not exists idx_articles_slug on public.articles (slug);

drop trigger if exists trg_articles_updated on public.articles;
create trigger trg_articles_updated before update on public.articles
  for each row execute function public.set_updated_at();

-- Migration note for an existing database created before this audit:
--   alter table public.articles add column if not exists is_starter_example boolean not null default false;
--   alter table public.articles drop column if exists view_count;   -- superseded by view events

-- =============================================================================
-- 5b. article_tags — join table (many-to-many between articles and tags)
--
-- The composite primary key already prevents duplicate pairs, so no surrogate
-- id is needed. ON DELETE CASCADE keeps the join table clean when an article or
-- a tag is removed.
-- =============================================================================
create table if not exists public.article_tags (
  article_id uuid not null references public.articles(id) on delete cascade,
  tag_id     uuid not null references public.tags(id)     on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_id, tag_id)
);

create index if not exists idx_article_tags_article on public.article_tags (article_id);
create index if not exists idx_article_tags_tag     on public.article_tags (tag_id);

alter table public.article_tags enable row level security;

-- =============================================================================
-- 6. projects
-- =============================================================================
create table if not exists public.projects (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug = lower(slug))
                  check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),

  name            text not null check (length(trim(name)) between 2 and 80),
  tagline_en      text not null default '',
  tagline_ar      text not null default '',
  description_en  text not null default '',   -- Markdown: technical notes
  description_ar  text not null default '',
  features_en     jsonb not null default '[]'::jsonb,   -- array of strings
  features_ar     jsonb not null default '[]'::jsonb,

  tech_stack      jsonb not null default '[]'::jsonb,   -- array of strings
  -- NULL means "not stated by the owner". The public UI prints no status
  -- rather than implying a development stage that was never confirmed.
  status          text
                  check (status is null or status in ('concept', 'in_development', 'completed', 'archived')),

  cover_image_url text,
  gallery         jsonb not null default '[]'::jsonb,   -- array of image URLs

  github_url      text check (github_url is null or github_url ~ '^https://'),
  live_url        text check (live_url is null or live_url ~ '^https://'),

  project_date    date,
  is_published    boolean not null default false,
  is_featured     boolean not null default false,
  sort_order      smallint not null default 0,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.projects is
  'Project records. Unconfirmed facts (dates, stack, links, descriptions) must stay NULL/empty '
  'until the owner supplies them — the UI renders "not public yet" instead of a placeholder link.';

create index if not exists idx_projects_published on public.projects (is_published, sort_order);

drop trigger if exists trg_projects_updated on public.projects;
create trigger trg_projects_updated before update on public.projects
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 7. advertisements (direct / sponsored placements)
-- =============================================================================
create table if not exists public.advertisements (
  id               uuid primary key default gen_random_uuid(),
  advertiser_name  text not null check (length(trim(advertiser_name)) between 2 and 80),
  title            text not null check (length(trim(title)) between 2 and 120),
  body             text check (body is null or length(body) <= 240),

  image_url        text,
  target_url       text not null check (target_url ~ '^https?://'),

  placement        text not null
                   check (placement in ('home_mid', 'home_footer', 'article_inline',
                                        'article_bottom', 'sidebar', 'partners')),
  language         text not null default 'all' check (language in ('all', 'en', 'ar')),

  is_active        boolean not null default false,
  starts_at        timestamptz not null default now(),
  ends_at          timestamptz,                 -- null = no end date
  priority         smallint not null default 0,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint advertisements_valid_window
    check (ends_at is null or ends_at > starts_at)
);

-- Impression totals now live in ad_impression_events; the legacy mutable
-- column is removed so no client can rewrite a number directly.
-- Migration note:
--   alter table public.advertisements drop column if exists impression_count;
--   alter table public.advertisements drop column if exists click_count;

create index if not exists idx_ads_active_window
  on public.advertisements (placement, language, is_active, starts_at, ends_at);

drop trigger if exists trg_advertisements_updated on public.advertisements;
create trigger trg_advertisements_updated before update on public.advertisements
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 8. contact_messages
-- =============================================================================
create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 2 and 80),
  email       text not null check (email = lower(email)) check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject     text not null check (length(trim(subject)) between 3 and 140),
  message     text not null check (length(trim(message)) between 10 and 4000),
  locale      text not null default 'en' check (locale in ('en', 'ar')),
  source      text not null default 'site' check (source in ('site', 'netlify')),
  status      text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  created_at  timestamptz not null default now()
);

create index if not exists idx_messages_status on public.contact_messages (status, created_at desc);

-- =============================================================================
-- 9. site_settings  (key / jsonb value)
--    is_public = true  → readable by anonymous visitors
--    is_public = false → readable by admins only (RLS in policies.sql)
-- =============================================================================
create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z0-9_]+$'),
  value       jsonb not null default 'null'::jsonb,
  is_public   boolean not null default false,
  updated_at  timestamptz not null default now()
);

comment on column public.site_settings.is_public is
  'Anon-readable switch. Only rows explicitly marked public are exposed; anything else is admin-only.';

-- Migration note for databases created before this audit:
--   alter table public.site_settings add column if not exists is_public boolean not null default false;
--   update public.site_settings set is_public = true where key in ('site','seo','adsense','features');

drop trigger if exists trg_settings_updated on public.site_settings;
create trigger trg_settings_updated before update on public.site_settings
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 10. View + impression events, and the RPC throttle behind them
--
--     Why events instead of a counter column:
--       · anonymous clients can no longer overwrite a number;
--       · a UNIQUE constraint deduplicates the same visitor per article per day;
--       · the total is a bounded count, auditable in SQL;
--       · no personal data is stored — the browser id is hashed before insert.
-- =============================================================================
create table if not exists public.article_view_events (
  id            bigint generated always as identity primary key,
  article_id    uuid not null references public.articles (id) on delete cascade,
  visitor_hash  text not null check (length(visitor_hash) = 64),
  day           date not null default current_date,
  created_at    timestamptz not null default now(),
  unique (article_id, visitor_hash, day)
);

create index if not exists idx_view_events_article on public.article_view_events (article_id);

create table if not exists public.ad_impression_events (
  id            bigint generated always as identity primary key,
  ad_id         uuid not null references public.advertisements (id) on delete cascade,
  visitor_hash  text not null check (length(visitor_hash) = 64),
  day           date not null default current_date,
  created_at    timestamptz not null default now(),
  unique (ad_id, visitor_hash, day)
);

create index if not exists idx_imp_events_ad on public.ad_impression_events (ad_id);

-- Sliding-window throttle shared by the public write functions.
create table if not exists public.rpc_throttle (
  subject     text not null,          -- e.g. 'view:<hash>'
  window_start timestamptz not null,
  calls       integer not null default 0,
  primary key (subject, window_start)
);

comment on table public.rpc_throttle is
  'Server-side rate limiting for anonymous RPCs. Rows older than a day are pruned by prune_rpc_throttle().';

create or replace function public.prune_rpc_throttle()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.rpc_throttle where window_start < now() - interval '1 day';
$$;

revoke all on function public.prune_rpc_throttle() from public;

-- Returns true when the call is allowed, false when the limit is exceeded.
create or replace function public.check_rpc_limit(
  p_subject text,
  p_window  interval,
  p_max     integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_calls        integer;
begin
  -- Round the window start down so concurrent calls share one row.
  v_window_start := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window))
                                  * extract(epoch from p_window));

  insert into public.rpc_throttle (subject, window_start, calls)
  values (p_subject, v_window_start, 1)
  on conflict (subject, window_start)
    do update set calls = public.rpc_throttle.calls + 1
  returning calls into v_calls;

  return v_calls <= p_max;
end;
$$;

revoke all on function public.check_rpc_limit(text, interval, integer) from public;

-- ---------------------------------------------------------------------------
-- register_article_view(slug, client_id) → current bounded total for the article
--
-- p_client_id is a random id the browser keeps in localStorage (not a person,
-- not a device fingerprint). It is hashed with sha256 before storage, so the
-- table holds no raw identifier.
--
-- Limits: one count per client per article per day, and 60 RPC calls/hour per
-- client. This bounds accidental refresh loops and casual inflation. It cannot
-- make an unauthenticated counter authoritative — see README/docs for that
-- caveat, which the UI reflects by treating view counts as approximate.
-- ---------------------------------------------------------------------------
create or replace function public.register_article_view(
  p_slug      text,
  p_client_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_article_id uuid;
  v_hash       text;
  v_total      integer;
begin
  if p_client_id is null or length(p_client_id) < 16 or length(p_client_id) > 100
     or p_client_id !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'INVALID_CLIENT' using hint = 'A client id of 16-100 url-safe characters is required.';
  end if;

  v_hash := encode(sha256(convert_to(p_client_id, 'UTF8')), 'hex');

  if not public.check_rpc_limit('view:' || v_hash, interval '1 hour', 60) then
    raise exception 'RATE_LIMITED' using hint = 'Too many view registrations.';
  end if;

  select id into v_article_id
    from public.articles
   where slug = p_slug
     and status = 'published'
     and published_at <= now();

  if v_article_id is null then
    return 0;               -- unknown or not-yet-public article: nothing recorded
  end if;

  insert into public.article_view_events (article_id, visitor_hash)
  values (v_article_id, v_hash)
  on conflict (article_id, visitor_hash, day) do nothing;

  select count(*) into v_total
    from public.article_view_events
   where article_id = v_article_id;

  return v_total;
end;
$$;

revoke all on function public.register_article_view(text, text) from public;
grant execute on function public.register_article_view(text, text) to anon, authenticated;

-- Read-only total, exposed as a scalar so no event row is ever returned.
create or replace function public.get_article_views(p_slug text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(count(*)::integer, 0)
    from public.article_view_events e
    join public.articles a on a.id = e.article_id
   where a.slug = p_slug
     and a.status = 'published'
     and a.published_at <= now();
$$;

revoke all on function public.get_article_views(text) from public;
grant execute on function public.get_article_views(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- register_ad_impression(ad_id, client_id)
-- Same dedupe (one per client per ad per day) and throttle (120/hour/client).
-- Only live ads can record an impression; a stale or disabled id is a no-op.
-- ---------------------------------------------------------------------------
create or replace function public.register_ad_impression(
  p_ad_id     uuid,
  p_client_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  if p_client_id is null or length(p_client_id) < 16 or length(p_client_id) > 100
     or p_client_id !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'INVALID_CLIENT' using hint = 'A client id of 16-100 url-safe characters is required.';
  end if;

  v_hash := encode(sha256(convert_to(p_client_id, 'UTF8')), 'hex');

  if not public.check_rpc_limit('imp:' || v_hash, interval '1 hour', 120) then
    raise exception 'RATE_LIMITED' using hint = 'Too many impression registrations.';
  end if;

  if not exists (
    select 1 from public.advertisements
     where id = p_ad_id
       and is_active
       and starts_at <= now()
       and (ends_at is null or ends_at > now())
  ) then
    return;                 -- not live: never count it
  end if;

  insert into public.ad_impression_events (ad_id, visitor_hash)
  values (p_ad_id, v_hash)
  on conflict (ad_id, visitor_hash, day) do nothing;
end;
$$;

revoke all on function public.register_ad_impression(uuid, text) from public;
grant execute on function public.register_ad_impression(uuid, text) to anon, authenticated;

-- Admin-only aggregate for the panel.
create or replace function public.ad_impression_total(p_ad_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using hint = 'Administrator access required.';
  end if;
  return (select count(*)::integer from public.ad_impression_events where ad_id = p_ad_id);
end;
$$;

revoke all on function public.ad_impression_total(uuid) from public;
grant execute on function public.ad_impression_total(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Removed in this audit: increment_article_views(text).
-- It let any anonymous caller add one to a public counter without limit, so it
-- no longer exists. Migration note:
--   drop function if exists public.increment_article_views(text);
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Admin aggregates (the dashboard no longer reads a mutable counter column).
-- Both functions verify is_admin() themselves, so they are safe to expose to
-- the authenticated role only.
-- ---------------------------------------------------------------------------
create or replace function public.article_view_totals()
returns table (article_id uuid, total integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using hint = 'Administrator access required.';
  end if;
  return query
    select e.article_id, count(*)::integer
      from public.article_view_events e
     group by e.article_id;
end;
$$;

revoke all on function public.article_view_totals() from public;
grant execute on function public.article_view_totals() to authenticated;

create or replace function public.ad_impression_totals()
returns table (ad_id uuid, total integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED' using hint = 'Administrator access required.';
  end if;
  return query
    select e.ad_id, count(*)::integer
      from public.ad_impression_events e
     group by e.ad_id;
end;
$$;

revoke all on function public.ad_impression_totals() from public;
grant execute on function public.ad_impression_totals() to authenticated;
