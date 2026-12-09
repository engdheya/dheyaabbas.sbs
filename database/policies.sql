-- =============================================================================
-- DHEYA ABBAS — Row Level Security policies
-- File: database/policies.sql
-- Run AFTER schema.sql
--
-- v2 (pre-release audit) changes:
--   · authorisation is app_metadata.role only — no profile-table fallback
--   · site_settings: anonymous reads limited to is_public = true rows, and to
--     a key allow-list, so a private row cannot leak even if it is mis-flagged
--   · new tables (article_view_events, ad_impression_events, rpc_throttle) are
--     locked down: write-through-functions only, no direct client access
--   · explicit REVOKE statements so table-level grants do not widen policies
--
-- Model
--   anon            → reads published & dated content, plus public settings
--   authenticated   → same as anon; no content privileges by default
--   admin           → app_metadata.role = 'admin' (verified server-side)
--   service_role    → bypasses RLS by design (never used in the browser)
-- =============================================================================

alter table public.profiles              enable row level security;
alter table public.categories            enable row level security;
alter table public.tags                  enable row level security;
alter table public.articles              enable row level security;
alter table public.article_tags          enable row level security;
alter table public.projects              enable row level security;
alter table public.advertisements        enable row level security;
alter table public.contact_messages      enable row level security;
alter table public.site_settings         enable row level security;
alter table public.article_view_events   enable row level security;
alter table public.ad_impression_events  enable row level security;
alter table public.rpc_throttle          enable row level security;

-- Re-runnable: drop existing policies ---------------------------------------
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','categories','tags','articles','article_tags',
                        'projects','advertisements','contact_messages','site_settings',
                        'article_view_events','ad_impression_events','rpc_throttle')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Baseline grants: RLS is the filter, these are the doors ---------------------
revoke all on public.profiles, public.categories, public.tags, public.articles,
              public.article_tags, public.projects, public.advertisements,
              public.contact_messages, public.site_settings,
              public.article_view_events, public.ad_impression_events,
              public.rpc_throttle
  from anon;

grant select on public.profiles, public.categories, public.tags, public.articles,
                public.article_tags, public.projects, public.advertisements,
                public.site_settings
  to anon, authenticated;

grant insert, update, delete on public.profiles, public.categories, public.tags,
                               public.articles, public.article_tags, public.projects,
                               public.advertisements, public.site_settings
  to authenticated;

-- contact_messages is deliberately absent from the SELECT/INSERT grants above:
-- anonymous visitors have no table access at all (the SECURITY DEFINER RPC
-- writes rows). Admins need read/update/delete through the RLS policies below,
-- so the table-level grants are added here, separately. Without this line the
-- policies would exist but every admin query would fail with "permission
-- denied" — caught by executing this file against a real PostgreSQL instance.
grant select, update, delete on public.contact_messages to authenticated;

-- Event and throttle tables: nobody writes them directly. The SECURITY DEFINER
-- functions own all inserts, so the grants stay closed even for admins.
revoke all on public.article_view_events, public.ad_impression_events,
              public.rpc_throttle
  from anon, authenticated;

grant select on public.article_view_events, public.ad_impression_events
  to authenticated;   -- admin dashboard aggregates; RLS below still applies

-- ---------------------------------------------------------------------------
-- profiles — public identity, self-service edit, admin override
-- ---------------------------------------------------------------------------
create policy "profiles: public reads author identity"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "profiles: user updates own row"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles: admin manages all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Defence in depth. With profiles.role gone there is nothing to escalate, but a
-- future column must not become writable by accident: pin the row id, and let
-- only admins touch rows that are not their own.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id <> old.id then
    raise exception 'NOT_ALLOWED' using hint = 'The profile id cannot be changed.';
  end if;
  if auth.uid() = old.id and not public.is_admin() then
    -- A user may edit presentation fields on their own row only.
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- categories / tags — public taxonomy, admin writes
-- ---------------------------------------------------------------------------
create policy "categories: public read"
  on public.categories for select
  to anon, authenticated
  using (true);

create policy "categories: admin write"
  on public.categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "tags: public read"
  on public.tags for select
  to anon, authenticated
  using (true);

create policy "tags: admin write"
  on public.tags for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- articles — only published AND already dated rows are public.
-- is_starter_example rows are forced to draft by a CHECK constraint too, so the
-- public predicate and that constraint agree.
-- ---------------------------------------------------------------------------
create policy "articles: public reads published"
  on public.articles for select
  to anon, authenticated
  using (status = 'published' and published_at <= now() and not is_starter_example);

create policy "articles: admin reads all"
  on public.articles for select
  to authenticated
  using (public.is_admin());

create policy "articles: admin insert"
  on public.articles for insert
  to authenticated
  with check (public.is_admin());

create policy "articles: admin update"
  on public.articles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "articles: admin delete"
  on public.articles for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- article_tags — visible only when the parent article is publicly visible
-- ---------------------------------------------------------------------------
create policy "article_tags: public read of visible articles"
  on public.article_tags for select
  to anon, authenticated
  using (exists (
    select 1 from public.articles a
    where a.id = article_tags.article_id
      and (
        (a.status = 'published' and a.published_at <= now() and not a.is_starter_example)
        or public.is_admin()
      )
  ));

create policy "article_tags: admin write"
  on public.article_tags for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- projects — published rows only
-- ---------------------------------------------------------------------------
create policy "projects: public reads published"
  on public.projects for select
  to anon, authenticated
  using (is_published = true);

create policy "projects: admin writes"
  on public.projects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- advertisements — active AND inside the validity window only
-- ---------------------------------------------------------------------------
create policy "ads: public reads live ads"
  on public.advertisements for select
  to anon, authenticated
  using (
    is_active = true
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  );

create policy "ads: admin writes"
  on public.advertisements for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- contact_messages — no anon access at all; the RPC writes them.
-- ---------------------------------------------------------------------------
create policy "messages: admin reads"
  on public.contact_messages for select
  to authenticated
  using (public.is_admin());

create policy "messages: admin updates"
  on public.contact_messages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "messages: admin deletes"
  on public.contact_messages for delete
  to authenticated
  using (public.is_admin());

create or replace function public.submit_contact_message(
  p_name    text,
  p_email   text,
  p_subject text,
  p_message text,
  p_locale  text default 'en'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent integer;
begin
  -- per-address limit: 3 messages/hour
  select count(*) into v_recent
    from public.contact_messages
   where email = lower(trim(p_email))
     and created_at > now() - interval '1 hour';

  if v_recent >= 3 then
    raise exception 'RATE_LIMITED' using hint = 'Too many messages, try again later.';
  end if;

  -- global backstop so one rotate-address script cannot flood the inbox
  if not public.check_rpc_limit('contact:global', interval '1 hour', 60) then
    raise exception 'RATE_LIMITED' using hint = 'Message limit reached, try again later.';
  end if;

  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 80
     or coalesce(trim(p_subject), '') = '' or length(trim(p_subject)) > 140
     or length(coalesce(p_message, '')) < 10 or length(p_message) > 4000
     or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or length(p_email) > 160 then
    raise exception 'INVALID_INPUT' using hint = 'Message failed validation.';
  end if;

  insert into public.contact_messages (name, email, subject, message, locale, source)
  values (
    left(trim(p_name), 80),
    lower(trim(p_email)),
    left(trim(p_subject), 140),
    left(p_message, 4000),
    case when p_locale = 'ar' then 'ar' else 'en' end,
    'site'
  );
end;
$$;

revoke all on function public.submit_contact_message(text, text, text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- site_settings — the audit fix.
--
--   anon         : rows with is_public = true AND a key in the allow-list
--   authenticated: same public rows plus their own nothing-else
--   admin        : everything
--
-- The allow-list is deliberately duplicated in the policy so that a private row
-- mis-flagged as public still cannot be read. Both conditions are required.
-- ---------------------------------------------------------------------------
create policy "settings: public reads public keys"
  on public.site_settings for select
  to anon, authenticated
  using (
    is_public = true
    and key in ('site', 'seo', 'adsense', 'features')
  );

create policy "settings: admin reads all"
  on public.site_settings for select
  to authenticated
  using (public.is_admin());

create policy "settings: admin writes"
  on public.site_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- article_view_events / ad_impression_events — aggregates for the dashboard.
-- No granular rows are readable by anonymous visitors; admins may query them.
-- ---------------------------------------------------------------------------
create policy "view events: admin reads"
  on public.article_view_events for select
  to authenticated
  using (public.is_admin());

create policy "impression events: admin reads"
  on public.ad_impression_events for select
  to authenticated
  using (public.is_admin());

-- rpc_throttle: no policies at all → nobody reads or writes it directly.
-- The SECURITY DEFINER functions access it with the owner's privileges.

-- =============================================================================
-- STORAGE — buckets: article-covers, project-images, ad-creatives
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('article-covers', 'article-covers', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('project-images', 'project-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('ad-creatives',   'ad-creatives',   true, 3145728, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

do $$
declare r record;
begin
  for r in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname like 'dheya %'
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

create policy "dheya storage public read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('article-covers', 'project-images', 'ad-creatives'));

create policy "dheya storage admin insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id in ('article-covers', 'project-images', 'ad-creatives') and public.is_admin());

create policy "dheya storage admin update"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('article-covers', 'project-images', 'ad-creatives') and public.is_admin())
  with check (bucket_id in ('article-covers', 'project-images', 'ad-creatives') and public.is_admin());

create policy "dheya storage admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('article-covers', 'project-images', 'ad-creatives') and public.is_admin());

-- Storage writes must also be images, not only inside the bucket: the bucket
-- MIME allow-list covers this, and the size limit above caps abuse.
