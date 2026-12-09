# Supabase setup

Everything the site needs from the backend lives in three SQL files inside `database/`.
Total setup time is about fifteen minutes.

This project is **static**: there is no build step, no Node server and no framework.
The only thing Supabase provides is the database, authentication and image storage.

---

## 1. Create the project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Name: `dheyaabbas`. Region: the closest to your audience (for Yemen, `eu-central-1`
   or `ap-south-1` are reasonable).
3. Save the database password somewhere safe — it is only needed for `psql` access.
4. Wait for the project to finish provisioning.

## 2. Run the SQL, in this order

Open **SQL Editor → New query** and run each file completely, top to bottom. The files
are in the repository at `database/` (they are **not** published to the website).

| Order | File | Creates |
| --- | --- | --- |
| 1 | `database/schema.sql` | 12 tables, indexes, constraints, triggers, `is_admin()`, the view/impression functions |
| 2 | `database/policies.sql` | Row Level Security policies, storage buckets + policies, `submit_contact_message()` |
| 3 | `database/seed.sql` | 10 categories, 6 tags, 4 settings rows, 3 project names, 3 template drafts |
| — | `database/migrate-v1-to-v2.sql` | **only** if you already ran an earlier schema on a live project. A fresh install does not need it. |

Both `policies.sql` and `seed.sql` are safe to re-run: `policies.sql` drops the policies
it manages before recreating them, and `seed.sql` uses `on conflict do nothing`.

`schema.sql` installs with **no PostgreSQL extensions** — no `pgcrypto`, no `citext`.
`gen_random_uuid()` and `sha256()` are built in, and slugs are stored lowercase with a
`CHECK` instead of `citext`. This removes a whole class of provisioning failures.

**Expected result of the seed:**

| Item | Count |
| --- | --- |
| categories | 10 |
| tags | 6 |
| site_settings rows | 4 (`site`, `seo`, `adsense`, `features`) |
| projects | 3 (names only, all unpublished, no invented details) |
| articles | 3 — **all drafts, all flagged `is_starter_example`** |
| published articles | **0** |

Zero published articles is correct. The project ships empty on purpose: the articles are
yours to write, and nothing written by a generator is presented as your work.

## 3. Copy the two public values

**Project Settings → API**:

| Value | Where it goes |
| --- | --- |
| Project URL (`https://xxxx.supabase.co`) | `public/assets/js/config.js` → `SUPABASE_URL` |
| `anon` / publishable key | `public/assets/js/config.js` → `SUPABASE_ANON_KEY` |

Edit the file directly:

```js
window.DHEYA_CONFIG = {
  SUPABASE_URL: 'https://abcdefghijklm.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9….',
  SITE_URL: 'https://dheyaabbas.sbs',
  ADSENSE_ENABLED: false,
  ADSENSE_CLIENT: ''
};
```

The file ships with placeholders:

```js
SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
SUPABASE_ANON_KEY: 'YOUR-PUBLISHABLE-ANON-KEY',
```

As long as those placeholders are there the site runs in **preview mode** and the admin
panel refuses to operate. Nothing is injected at build time, because there is no build.

### Why the anon key is safe here

The anon key is a *public* identifier. It grants no privileges by itself: every read and
write is filtered by the RLS policies created in step 2. What must never appear in the
browser is the **private/superuser key** (`service_role`) — it bypasses RLS entirely and
is not used anywhere in this project.

## 4. Verify your configuration

Open the site and run this in the browser console:

```js
DHEYA.db.isConfigured                    // → true
await DHEYA.db.getCategories()           // → 10 rows
await DHEYA.db.listArticles({limit:5})   // → [] (nothing is published yet)
```

Then run the live test. It signs in, writes, reads back, checks the rate limits and
deletes everything it created:

```bash
python3 tools/test_auth.py \
  --url https://xxxx.supabase.co \
  --anon "eyJhbGciOi…" \
  --email you@example.com \
  --password '…'
```

It requires `requests` (`pip install requests`). See `docs/TESTING.md` for what it
checks, and note that a skipped section is never counted as a pass.

## 5. Row Level Security — what it actually enforces

| Actor | Articles | Projects | Ads | Messages | Settings | Taxonomy |
| --- | --- | --- | --- | --- | --- | --- |
| **Anonymous visitor** | published + `published_at <= now()` | `is_published = true` | active + inside window | no access | 4 public keys | read |
| **Signed-in non-admin** | same as anonymous | same as anonymous | same as anonymous | no access | 4 public keys | read |
| **Admin** (`app_metadata.role = 'admin'`) | full CRUD | full CRUD | full CRUD | read + update + delete | read all, write | write |

Details worth knowing:

- **Drafts and scheduled articles are invisible to visitors at the database level**, not
  merely hidden in the UI. A scheduled article is a published row whose `published_at`
  is in the future; the policy `published_at <= now()` releases it automatically.
- **Example rows can never be published.** `articles_starter_examples_stay_drafts`
  refuses `is_starter_example = true` together with `status = 'published'`.
- **Contact messages have no privilege for anonymous callers.** Submissions go through
  `submit_contact_message()`, a `SECURITY DEFINER` function that validates the input and
  rate-limits to three messages per address per hour (plus a global backstop).
- **Storage** buckets `article-covers`, `project-images` and `ad-creatives` are public
  for reading and admin-only for writing, with a 5 MB cap (3 MB for ads) and an
  image-only MIME allow-list.
- **There is no role column in `profiles` to escalate.** Authorisation reads
  `app_metadata.role` from the signed JWT. A trigger additionally pins `profiles.id` and
  `profiles.created_at` so a self-service edit cannot rewrite identity.
- **Public settings are an allow-list, not a flag alone.** The policy requires
  `is_public = true` **and** a key in `('site','seo','adsense','features')`, so a private
  row flagged public by mistake still cannot be read by a visitor.
- **Counters are event tables, not writable columns.** `article_view_events` and
  `ad_impression_events` grant nothing to visitors, and nothing at all to admins: rows
  are created only by `register_article_view()` / `register_ad_impression()`, which
  deduplicate per visitor per day, rate-limit, and store a SHA-256 hash instead of any
  visitor identifier. Totals are read through `article_view_totals()` /
  `ad_impression_totals()`, which raise unless `is_admin()` is true.

### Manual RLS verification

Run these in the SQL editor:

```sql
-- As an anonymous visitor (uses the anon role for the duration of the block)
set role anon;
select count(*) from public.articles;          -- 0 on a fresh install
select count(*) from public.contact_messages;  -- ERROR: permission denied  ← correct
select count(*) from public.advertisements;    -- only live ads
select key from public.site_settings;          -- only adsense, features, seo, site
select * from public.article_view_events;      -- ERROR: permission denied  ← correct
reset role;
```

Better still, run the automated proof — it needs no Supabase account:

```bash
npm install && node tools/test_database.mjs
```

It applies all three SQL files to a real PostgreSQL 17 engine and asserts every gate
above (77 checks). To check *your* live project specifically, run `tools/test_auth.py`
with your keys.

## 6. Backups

Supabase takes daily backups on paid plans. On the free plan, export the content
regularly:

```bash
pg_dump "postgresql://postgres:PASSWORD@db.xxxx.supabase.co:5432/postgres" \
  --data-only --table=public.articles --table=public.projects \
  --table=public.categories --table=public.tags --table=public.site_settings \
  > backup-$(date +%F).sql
```

## 7. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Pages show "preview content" | `public/assets/js/config.js` still holds placeholders | paste the real URL and anon key |
| Admin says "not an administrator" | `app_metadata.role` missing, or the token predates the change | grant the claim, then sign out and in — see `docs/ADMIN_SETUP.md` |
| `column "role" does not exist` | an old instruction told you to write `public.profiles.role` | that column does not exist; update `auth.users.raw_app_meta_data` instead |
| Uploads fail with 403 | storage policies not created | re-run `database/policies.sql` |
| `new row violates check constraint "articles_published_needs_date"` | publishing without a date | set a publish date in the editor |
| `new row violates check constraint "articles_starter_examples_stay_drafts"` | the row is flagged as an example | untick "Example row" in the editor, or delete the row |
| Search returns nothing for Arabic | `ilike` is diacritic-sensitive | search without diacritics |
| Duplicate slug error on save | slugs must be unique | change the slug in the editor sidebar |
