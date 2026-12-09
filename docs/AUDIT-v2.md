# Pre-release audit — what changed and why

This file records the second pass over the platform: the problems found by
actually running things, and the fix for each. Nothing here is future work; every
item is already in the code you have.

**Verified after these changes**

| Suite | Command | Result |
| --- | --- | --- |
| Structure | `python3 tools/test_structure.py` | **49/49** |
| Database | `npm install && node tools/test_database.mjs` | **77/77** |
| Public site | `python3 tools/test_site.py` | **88/88** |
| Admin UI | `python3 tools/test_admin.py` | **65/65** |

All three were also run against a fresh unzip of the delivered archive on a
different port, with identical results.

---

## 1. The database had never been executed

`schema.sql` / `policies.sql` / `seed.sql` had been written and parsed but never run.
Running them against a real PostgreSQL 17 engine (via PGlite) found three defects that
would have blocked a first install:

| Defect | Effect on a clean install | Fix |
| --- | --- | --- |
| `article_tags` was referenced by policies and the seed but never created | `policies.sql` aborted: *relation "public.article_tags" does not exist*. Tagging in the editor would have failed too. | Table added with a composite primary key, two indexes and cascading FKs. |
| `contact_messages` had RLS policies but no table-level `GRANT` for `authenticated` | The admin inbox failed with *permission denied* — even for a real admin. | Explicit `grant select, update, delete … to authenticated`; `anon` still has no access at all. |
| `citext` and `pgcrypto` were required | Any environment without either extension could not install the schema. | Schema is now extension-free: `text` + `CHECK (slug = lower(slug))`, built-in `sha256()`. |

The test that found them is now permanent and needs no Supabase account.

## 2. Content honesty — the seeded articles

The preview dataset contained three articles written in the owner's voice, about his own
work, and they were rendered as published content. They were invented. Removed.

- `seed.sql` now contains **three template drafts** flagged `is_starter_example`, never
  attributed to the owner, never publishable:
  `CHECK (not (is_starter_example and status = 'published'))`.
- The admin list labels them `example` and disables their Publish button.
- The editor shows a warning while the flag is set, restores the flag on load, and
  refuses to save a flagged row as published.
- The preview dataset holds one *draft* layout sample instead: rendered with a banner,
  `noindex`, no Article structured data, and never in a listing.

## 3. Projects — facts that were never supplied

The three projects carried taglines, descriptions, tech stacks, feature lists and
release dates that nobody provided. All removed.

- `seed.sql` inserts the three names only; every other field is empty or `NULL`.
- `projects.status` is now nullable: `NULL` means *not stated*, and the UI prints
  "Status not stated" instead of implying a development stage.
- Public pages say "No description has been provided for this project yet" and
  "not provided" rather than showing blanks or invented detail.
- Unpublished projects resolve to *not found*, exactly like the live query.

## 4. Counters were writable from the browser

`articles.view_count` and `advertisements.impression_count` were plain integer columns
with an `increment_*` RPC open to anonymous callers. Anyone could inflate them by
calling the RPC in a loop, and the numbers were presented without qualification.

- Both columns are gone. Views and impressions are **events** in
  `article_view_events` / `ad_impression_events`, which have no grants for `anon` or
  `authenticated`: only the `SECURITY DEFINER` functions write them.
- `register_article_view(p_slug, p_client_id)` and
  `register_ad_impression(p_ad_id, p_client_id)` hash the client id, refuse rows that
  are not public/live, store at most one event per visitor per day, and are
  rate-limited.
- Totals are read through `article_view_totals()` / `ad_impression_totals()`, which
  raise unless `is_admin()`.
- The UI labels views an **estimate** and shows `—` for an unreadable figure, never a
  confident zero.
- There is still **no click tracking**, and the docs say so.

## 5. Admin authorisation was client-side only

`admin.js` trusted the session object it had loaded. In devtools, that object can be
edited.

- New `verifyServerRole()` calls `rpc('is_admin')` before any admin page renders. The
  claim lives in the signed JWT, so the database, not the browser, decides.
- The settings screen shows an "admin (verified by database)" badge reflecting that
  answer.
- The test suite covers the forged case: with a locally-valid-looking session that the
  database rejects, every admin page refuses and the editor is unusable.

## 6. Private settings were one flag away from exposure

Anonymous readers could select any `site_settings` row flagged `is_public`.

- The policy now requires `is_public = true` **and** a key in
  `('site','seo','adsense','features')`. A private row mis-flagged public is still
  unreadable.
- The database suite asserts this with a deliberately private row.

## 7. Smaller fixes

| Fix | Detail |
| --- | --- |
| Toasts overlapped | Two quick actions landed in the same corner. A single `.toast-group` stacks them; `.toast` is no longer `position: fixed`. |
| Always-passing test | `test_admin.py` had `check(..., … or True)`, which could never fail. Now asserts on the inline validation message. |
| `test_auth.py` had a no-op pass | Rewritten: skips are printed as `[SKIP]` and excluded from the count; every other assertion is real; leftovers are reported. |
| Sitemap omitted `/search.html` | Both language versions added (now 20 static URLs). |
| Docs described a trigger that did not exist (`guard_profile_role`) | Replaced with what the schema actually does: `app_metadata` only, plus `guard_profile_update` pinning the profile identity. |
| Docs described the old counters | `ADS_SETUP.md`, `SUPABASE_SETUP.md`, `ADMIN_SETUP.md`, `README.md`, `TESTING.md` all rewritten to match the code. |
| `npm`/test commands were undocumented | `package.json` scripts: `npm run db:test`, `test:site`, `test:admin`. |

## 8. Final consistency pass — deploy folder separated

The request was: no redesign, no removed features, fix the contradictions. This section
records that pass.

### 8.1 The publish folder is now `public/`

Before: `publish = "."`, so `database/`, `docs/`, `tools/` and `build/` sat on the live
domain — reachable as `/database/schema.sql`, `/tools/mock-supabase.js` (a mock with a
fake admin session), `/docs/*.md`. They were only protected by `robots.txt` and a
`noindex` header, neither of which stops someone who knows the URL.

Now:

| Before | After |
| --- | --- |
| site files at the repository root | `public/` |
| `assets/`, `ar/`, `admin/` at the root | inside `public/` |
| `publish = "."` | `publish = "public"` |
| `noindex` headers for `/database/` etc. | removed — those paths no longer exist on the domain |
| `robots.txt` disallowed five folders | disallows `/admin/` only |

The four excluded folders stay in the repository (they are source), and
`tools/test_structure.py` fails the build if any of them, or any `.sql`/`.py`/`.md`/`.mjs`
file, ever appears under `public/`.

### 8.2 HSTS

`Strict-Transport-Security` went from
`max-age=31536000; includeSubDomains; preload` to `max-age=31536000`.

`preload` is effectively irreversible and applies to every current and future subdomain;
`includeSubDomains` would also force HTTPS on subdomains that may not be ready.
`docs/DEPLOYMENT.md §4` explains how to re-enable both once you are certain.

### 8.3 Paths corrected everywhere

| File | Correction |
| --- | --- |
| `build/generate.py`, `build/generate_admin.py` | `ROOT` points at `public/`, so regeneration writes into the deploy folder |
| `build/inject_config.py` | reads/writes `public/assets/js/config.js` |
| `tools/generate_sitemap.py` | default output is `public/sitemap.xml` |
| `tools/test_admin.py` | resolves `mock-supabase.js` relative to itself, so it runs from any directory |
| `public/assets/js/config.js` | comments describe the real path; no `service_role` token in the file at all |
| admin notices, `i18n.js`, login page | say "see `docs/…` in the project files" instead of pointing at a URL that is not deployed |

### 8.4 Documentation corrected

| Document | Problems fixed |
| --- | --- |
| `docs/ADMIN_SETUP.md` | Two `update public.profiles set role = …` statements removed (the column does not exist). Grant, rotate and revoke now use `auth.users.raw_app_meta_data` only, each with a verification query. |
| `docs/DEPLOYMENT.md` | Publish directory `public`; build command blank; the "what gets published" section rewritten; HSTS section rewritten; sitemap output path; post-deploy checks include two 404 probes for the removed folders. |
| `docs/SUPABASE_SETUP.md` | Correct seed counts (6 tags, 3 drafts, 0 published); extension-free install; `config.js` path; removed the build-injection step as the default; troubleshooting rows for the two CHECK constraints and the missing `role` column. |
| `README.md` | File tree matches reality (`public/`, real generator names, `test_structure.py`); quick start serves from `public/`; admin SQL is the `raw_app_meta_data` statement. |
| `docs/ADS_SETUP.md` | Verification-file destination is `public/`; added the `ads.txt` instructions (the file is deliberately not shipped, because it would carry a fake publisher ID). |
| `docs/TESTING.md` | New structure suite section; suite numbering; correct server-root instructions. |

## 9. What is deliberately still not done

- **`tools/test_auth.py` has not been run.** It needs your live Supabase URL, anon key
  and admin credentials. Until you run it, treat the live RLS behaviour as designed and
  locally proven — not verified on your project.
- **No deployment.** Nothing was pushed to Netlify or Supabase. Review first.
- **No content.** The site ships with empty states on purpose; the articles are yours
  to write.
