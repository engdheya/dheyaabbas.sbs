/**
 * DHEYA ABBAS — database suite (real PostgreSQL, no Supabase account needed)
 *
 * Runs schema.sql → policies.sql → seed.sql against an actual PostgreSQL engine
 * (PGlite = PostgreSQL 17 compiled to WASM) behind a minimal Supabase shim
 * (roles, auth.uid(), auth.jwt(), storage.buckets/objects). Then it asserts the
 * things that matter and are easy to get wrong:
 *
 *   · every table exists and has RLS enabled
 *   · the publish / ad-window / example-row gates actually hold
 *   · anon cannot read messages, raw events, or private settings
 *   · a non-admin authenticated user has no content privileges
 *   · an admin (app_metadata.role) can do everything, including message reads
 *   · view counting deduplicates and rate-limits; the old RPC is gone
 *   · contact RPC validates, throttles at 3/hour, and is write-only for anon
 *   · storage buckets exist with the right limits and anon cannot upload
 *
 * Setup (one time):
 *   npm install @electric-sql/pglite
 * Run:
 *   node tools/test_database.mjs
 *
 * This suite does NOT touch your Supabase project. For that, use
 * tools/test_auth.py against the live REST API.
 */

import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const DB = join(HERE, '..', 'database');

let pass = 0;
const failures = [];
let section = '';

function head(name) { section = name; console.log(`\n${name}`); }

function ok(name, condition, detail = '') {
  if (condition) { pass++; console.log(`  [PASS] ${name}`); }
  else { failures.push(`${section} :: ${name}${detail ? ' — ' + detail : ''}`); console.log(`  [FAIL] ${name}${detail ? ' — ' + detail : ''}`); }
}

/** Runs SQL, returns {rows} or {error}. Never throws. */
async function sql(db, text) {
  try { return { rows: (await db.query(text)).rows }; }
  catch (e) { return { error: e.message }; }
}

/** Asserts a statement is refused by the database. */
async function refused(db, name, text) {
  const r = await sql(db, text);
  ok(name, Boolean(r.error), r.rows ? 'statement succeeded but should have been refused' : '');
  return r;
}

/** Asserts a statement succeeds and returns rows. */
async function allowed(db, name, text) {
  const r = await sql(db, text);
  ok(name, !r.error, r.error);
  return r.rows || [];
}

const SHIM = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema if not exists auth;
-- Supabase provides auth.users; the profiles table references it.
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[],
  created_at timestamptz default now());
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id), name text, owner uuid,
  created_at timestamptz default now());
alter table storage.objects enable row level security;
alter table storage.buckets enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
`;

async function asRole(db, role, claims = '{}') {
  await db.exec(`reset role;`);
  await db.exec(`select set_config('request.jwt.claims', '${claims}', false);`);
  await db.exec(`set role ${role};`);
}

async function main() {
  const db = new PGlite();

  console.log('Installing schema against a real PostgreSQL engine');
  await db.exec(SHIM);
  for (const file of ['schema.sql', 'policies.sql', 'seed.sql']) {
    const text = readFileSync(join(DB, file), 'utf8');
    try {
      await db.exec(text);
      console.log(`  applied ${file}`);
    } catch (e) {
      console.error(`\n  FAILED to apply ${file}: ${e.message}`);
      process.exit(1);
    }
  }

  /* ------------------------------------------------------------ structure */
  head('1. Structure');
  const expected = ['profiles', 'categories', 'tags', 'articles', 'article_tags',
    'projects', 'advertisements', 'contact_messages', 'site_settings',
    'article_view_events', 'ad_impression_events', 'rpc_throttle'];
  const tables = await allowed(db, 'public schema has all twelve tables',
    `select table_name from information_schema.tables where table_schema='public'`);
  for (const t of expected) {
    ok(`table ${t} exists`, tables.some((r) => r.table_name === t));
  }
  const noRls = await allowed(db, 'RLS query runs',
    `select tablename from pg_tables where schemaname='public' and not rowsecurity`);
  ok('RLS is enabled on every public table', noRls.length === 0,
    noRls.map((r) => r.tablename).join(', '));

  const policies = await allowed(db, 'policy count query runs',
    `select count(*)::int n from pg_policies where schemaname in ('public','storage')`);
  ok('at least 25 policies defined', policies[0].n >= 25, `found ${policies[0].n}`);

  const indexes = await allowed(db, 'index count query runs',
    `select count(*)::int n from pg_indexes where schemaname='public'`);
  ok('at least 25 indexes defined', indexes[0].n >= 25, `found ${indexes[0].n}`);

  const cats = await allowed(db, 'categories seeded', `select count(*)::int n from public.categories`);
  ok('exactly ten categories seeded', cats[0].n === 10, `found ${cats[0].n}`);

  const pubs = await allowed(db, 'seed contains no published articles',
    `select count(*)::int n from public.articles where status='published'`);
  ok('seed publishes nothing (no invented content)', pubs[0].n === 0, `found ${pubs[0].n}`);

  const proj = await allowed(db, 'seeded projects are unpublished placeholders',
    `select count(*)::int n from public.projects where is_published or coalesce(status,'x') <> 'x'`);
  ok('every seeded project is unpublished with no invented status', proj[0].n === 0);

  /* ----------------------------------------------------------- constraints */
  head('2. Constraints');
  await refused(db, 'an example row cannot be published',
    `update public.articles set status='published', published_at=now() where is_starter_example`);
  await refused(db, 'an ad cannot end before it starts',
    `insert into public.advertisements (advertiser_name,title,target_url,placement,language,starts_at,ends_at)
     values ('Test Brand','A title','https://example.com','home_mid','en',now(), now() - interval '1 day')`);
  await refused(db, 'an unknown ad placement is rejected',
    `insert into public.advertisements (advertiser_name,title,target_url,placement,language,starts_at)
     values ('Test Brand','A title','https://example.com','everywhere','en',now())`);
  await refused(db, 'an unknown article status is rejected',
    `insert into public.articles (slug,title_en,title_ar,status)
     values ('bad-status','Title','عنوان','live')`);
  await refused(db, 'a non-lowercase slug is rejected',
    `insert into public.articles (slug,title_en,title_ar)
     values ('Bad-Slug','Title','عنوان')`);

  /* ------------------------------------------------------------ anon reads */
  head('3. Anonymous reads');
  await asRole(db, 'anon');
  ok('anon reads the taxonomy',
    (await sql(db, `select count(*)::int n from public.categories`)).rows?.[0]?.n === 10);
  const anonArticles = await allowed(db, 'anon article read does not error',
    `select count(*)::int n from public.articles`);
  ok('anon sees no articles (nothing is published yet)', anonArticles[0].n === 0);
  const anonSettings = await allowed(db, 'anon settings read does not error',
    `select key from public.site_settings order by key`);
  ok('anon sees only the four public setting keys',
    anonSettings.map((r) => r.key).join(',') === 'adsense,features,seo,site',
    anonSettings.map((r) => r.key).join(','));
  await refused(db, 'anon cannot read contact messages', `select * from public.contact_messages`);
  await refused(db, 'anon cannot read raw view events', `select * from public.article_view_events`);
  await refused(db, 'anon cannot insert an article',
    `insert into public.articles (slug,title_en,title_ar) values ('anon-x','x','س')`);

  // A private settings row must stay hidden even if mis-flagged otherwise.
  await asRole(db, 'authenticated', '{"app_metadata":{"role":"admin"}}');
  await db.exec(`insert into public.site_settings (key,value,is_public) values ('internal','{"note":"x"}',false)`);
  await asRole(db, 'anon');
  const hidden = await allowed(db, 'anon settings query still runs',
    `select key from public.site_settings`);
  ok('a private settings row is invisible to anon', !hidden.some((r) => r.key === 'internal'));

  /* ----------------------------------------------------- non-admin session */
  head('4. Authenticated non-admin');
  await asRole(db, 'authenticated', '{"app_metadata":{"role":"user"}}');
  ok('is_admin() is false', (await sql(db, `select public.is_admin() as v`)).rows[0].v === false);
  await refused(db, 'non-admin cannot insert an article',
    `insert into public.articles (slug,title_en,title_ar) values ('nonadmin-check','No','لا')`);
  const nonAdminInbox = await sql(db, `select * from public.contact_messages`);
  ok('non-admin sees no messages (RLS filters every row)',
    Boolean(nonAdminInbox.error) || nonAdminInbox.rows.length === 0,
    `${nonAdminInbox.rows?.length} rows leaked`);
  const nonAdminPrivate = await sql(db, `select * from public.site_settings where not is_public`);
  ok('non-admin sees no private settings rows',
    Boolean(nonAdminPrivate.error) || nonAdminPrivate.rows.length === 0,
    `${nonAdminPrivate.rows?.length} rows leaked`);
  await refused(db, 'non-admin cannot read impression aggregates', `select * from public.ad_impression_totals()`);

  /* --------------------------------------------------------- admin session */
  head('5. Admin (app_metadata.role = admin)');
  await asRole(db, 'authenticated', '{"app_metadata":{"role":"admin"}}');
  ok('is_admin() is true', (await sql(db, `select public.is_admin() as v`)).rows[0].v === true);
  const allSettings = await allowed(db, 'admin settings query runs', `select key from public.site_settings`);
  ok('admin sees public and private settings', allSettings.length === 5, `found ${allSettings.length}`);

  const created = await allowed(db, 'admin creates a published article',
    `insert into public.articles (slug,title_en,title_ar,status,published_at,reading_time_minutes)
     values ('live-check','Live check article','مقال فحص مباشر','published', now() - interval '1 minute', 1)
     returning id`);
  ok('the article was written', created.length === 1);

  await refused(db, 'admin cannot publish an example row either',
    `update public.articles set status='published', published_at=now() where slug='example-draft-architecture'`);

  await asRole(db, 'anon');
  const visible = await allowed(db, 'anon sees published content', `select slug from public.articles`);
  ok('anon sees exactly the published article',
    visible.length === 1 && visible[0].slug === 'live-check',
    visible.map((r) => r.slug).join(','));

  /* ------------------------------------------------------------ view count */
  head('6. View counting');
  await asRole(db, 'anon');
  const v1 = await sql(db, `select public.register_article_view('live-check','clientid-abcdefghijklmnop') as v`);
  ok('the first view counts', v1.rows?.[0]?.v === 1, v1.error || JSON.stringify(v1.rows));
  const v2 = await sql(db, `select public.register_article_view('live-check','clientid-abcdefghijklmnop') as v`);
  ok('a repeat view the same day is deduplicated', v2.rows?.[0]?.v === 1);
  await refused(db, 'a malformed client id is rejected',
    `select public.register_article_view('live-check','short')`);
  const draftView = await sql(db, `select public.register_article_view('example-draft-architecture','clientid-abcdefghijklmnop') as v`);
  ok('views on a draft are not counted', draftView.rows?.[0]?.v === 0);
  const total = await sql(db, `select public.get_article_views('live-check') as v`);
  ok('the total reads back', total.rows?.[0]?.v === 1);
  await refused(db, 'the old unthrottled RPC no longer exists',
    `select public.increment_article_views('live-check')`);
  await refused(db, 'anon cannot insert view events directly',
    `insert into public.article_view_events (article_id, visitor_hash)
     values ('00000000-0000-0000-0000-000000000000', repeat('a',64))`);

  /* ---------------------------------------------------------- contact RPC */
  head('7. Contact form');
  await asRole(db, 'anon');
  const sent = await sql(db,
    `select public.submit_contact_message('Tester','t@example.com','A subject line','A message long enough to pass.','en')`);
  ok('a valid submission is accepted', !sent.error, sent.error);
  await refused(db, 'an invalid email is rejected',
    `select public.submit_contact_message('T','not-an-email','A subject line','A message long enough to pass.','en')`);
  await refused(db, 'a too-short message is rejected',
    `select public.submit_contact_message('T','a@b.co','A subject','short','en')`);
  await refused(db, 'anon still cannot read what it submitted', `select * from public.contact_messages`);

  // 3 messages per address per hour; the first one already counted.
  const second = await sql(db,
    `select public.submit_contact_message('Tester','t@example.com','Second subject','Another message long enough.','en')`);
  const third = await sql(db,
    `select public.submit_contact_message('Tester','t@example.com','Third subject','A third message long enough.','en')`);
  ok('messages two and three are accepted', !second.error && !third.error, second.error || third.error);
  await refused(db, 'the fourth message in an hour is rate limited',
    `select public.submit_contact_message('Tester','t@example.com','Fourth subject','A fourth message long enough.','en')`);
  const other = await sql(db,
    `select public.submit_contact_message('Other','other@example.com','Subject line','A message long enough to pass.','ar')`);
  ok('a different address can still submit (per-address limit)', !other.error, other.error);

  await asRole(db, 'authenticated', '{"app_metadata":{"role":"admin"}}');
  const inbox = await allowed(db, 'admin reads the inbox', `select name, locale from public.contact_messages`);
  ok('all four messages are in the inbox', inbox.length === 4, `found ${inbox.length}`);
  ok('the Arabic locale was stored', inbox.some((m) => m.locale === 'ar'));

  /* ------------------------------------------------------------ aggregates */
  head('8. Aggregates and storage');
  const views = await allowed(db, 'admin reads view totals', `select * from public.article_view_totals()`);
  ok('the aggregate matches the counted view', views.length === 1 && views[0].total === 1);
  await allowed(db, 'admin reads impression totals', `select * from public.ad_impression_totals()`);

  await db.exec(`reset role;`);   // buckets are service-side only, as on Supabase
  const buckets = await allowed(db, 'buckets are listed',
    `select id, public, file_size_limit from storage.buckets order by id`);
  ok('three buckets exist', buckets.length === 3, buckets.map((b) => b.id).join(','));
  ok('the ad bucket has a smaller size cap',
    buckets.find((b) => b.id === 'ad-creatives')?.file_size_limit === 3145728);

  await asRole(db, 'anon');
  await refused(db, 'anon cannot upload to storage',
    `insert into storage.objects (bucket_id,name) values ('article-covers','x.png')`);

  /* ---------------------------------------------------------------- done */
  console.log('\n' + '='.repeat(62));
  if (failures.length === 0) {
    console.log(`DATABASE SUITE: ${pass}/${pass} check groups passed`);
    console.log('Run against a real PostgreSQL 17 engine (PGlite).');
  } else {
    console.log(`DATABASE SUITE: ${pass} passed, ${failures.length} failed`);
    console.log('\nFailures:');
    failures.forEach((f) => console.log('  · ' + f));
    process.exit(1);
  }
  await db.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
