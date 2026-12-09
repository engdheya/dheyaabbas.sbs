# Testing

Everything below was **executed** on the delivered build. Numbers are the real
output, not targets. If you change the code, re-run the suites — three of the
bugs fixed in the audit were only found because the tests were run again.

| Suite | What it needs | Checks | Result |
| --- | --- | --- | --- |
| `tools/test_structure.py` | Python only — no browser, no project | 49 | **49/49 pass** |
| `tools/test_database.mjs` | Node + `@electric-sql/pglite` (installs a real PostgreSQL 17) | 77 | **77/77 pass** |
| `tools/test_site.py` | Python + Playwright Chromium | 88 | **88/88 pass** |
| `tools/test_admin.py` | Python + Playwright Chromium | 65 | **65/65 pass** |
| `tools/test_auth.py` | A real, configured Supabase project | ~40 | **not run — needs your project** |

---

## 1. Quick start

```bash
# from the project root
python3 tools/test_structure.py      # deploy folder guard — no browser needed
npm install                          # only needed for the database suite
node tools/test_database.mjs         # real PostgreSQL, no account required

python3 -m playwright install chromium   # first time only
```

The two browser suites need a server, and the server must be started **inside
`public/`**, because that is what Netlify publishes:

```bash
cd public
python3 -m http.server 8080 &
cd ..
python3 tools/test_site.py  http://localhost:8080
python3 tools/test_admin.py http://localhost:8080
```

Starting the server at the repository root will produce 404s for every page: the site
pages are not there any more.

---

## 2. `test_structure.py` — the deploy folder (49 checks)

Fast, deterministic, and it catches the expensive mistake: publishing something that
should not be public.

| Group | Verified |
| --- | --- |
| Layout | `public/` exists and contains `index.html`; `netlify.toml` is at the repository root |
| Publish config | `netlify.toml` declares `publish = "public"` and an empty `command` |
| Nothing private | no `database/`, `docs/`, `tools/`, `build/`, `node_modules/` inside `public/`; no `.sql`, `.py`, `.md`, `.mjs`, `.zip` or lockfile published |
| Site files | 30 required files present (13 EN pages, Arabic mirror, admin pages, CSS, JS, fonts, favicon, crawl files) |
| Assets | every absolute `href`/`src` resolves inside `public/`; 13 self-hosted woff2 fonts present |
| Crawl files | `sitemap.xml` well-formed; `robots.txt` disallows `/admin/`, points at the sitemap, and no longer references undeployed folders |
| Headers | HSTS present **without** `preload` and **without** `includeSubDomains` |
| Secrets | no service-role key token anywhere in the published files; `config.js` still ships placeholders |

## 3. `test_database.mjs` — the database suite (77 checks)

This is the important one, and it is new. It loads `schema.sql`, `policies.sql`
and `seed.sql` into an actual PostgreSQL engine (PGlite — PostgreSQL 17 compiled
to WebAssembly) behind a small Supabase shim that provides `auth.uid()`,
`auth.jwt()`, the `anon` / `authenticated` / `service_role` roles and the
`storage` tables. It then exercises the database as each role.

What it proves:

| Group | Verified |
| --- | --- |
| Structure | all 12 tables exist; RLS enabled on every one; 30 policies; 29 indexes; exactly 10 categories; **nothing published in the seed** |
| Constraints | an example row cannot be published; an ad cannot end before it starts; unknown ad placement refused; unknown article status refused; a non-lowercase slug refused |
| Anonymous reads | taxonomy readable; zero articles visible while none are published; only the four public setting keys; contact messages and raw view events are **not** readable; inserts refused |
| Private settings | a row with `is_public = false` stays invisible to anonymous readers |
| Non-admin user | `is_admin()` false; no article insert; no messages; no private settings; no impression aggregates |
| Admin | `is_admin()` true; sees private settings; creates and publishes an article; still cannot publish an example row |
| View counting | first view counts; the same client the same day is deduplicated; a malformed client id is rejected; draft views are not counted; the old unthrottled RPC no longer exists; raw events are unwritable |
| Contact form | valid submission accepted; invalid email rejected; too-short message rejected; the visitor cannot read back what it wrote; 4th message in an hour rate-limited; another address unaffected |
| Storage | three buckets with the right caps; anonymous upload refused |

### Bugs this suite found (and that are now fixed)

| Bug | Symptom | Fix |
| --- | --- | --- |
| `article_tags` never created | `policies.sql` aborted with *relation does not exist* on a clean install, and the article editor's tag linking failed | table + indexes + cascade FKs added to `schema.sql` |
| `contact_messages` had policies but no table grant for `authenticated` | the admin inbox failed with *permission denied* even for a real admin | explicit `grant select, update, delete … to authenticated` in `policies.sql` |
| `citext` / `pgcrypto` required | provisioning failed if either extension was unavailable | schema is now extension-free: `text` + `CHECK (slug = lower(slug))`, built-in `sha256()` |

---

## 4. `test_site.py` — public site (88 checks)

Preview mode (no Supabase configured), desktop 1440×900 and mobile 360×844, served
from `public/`.

| # | Section | Verified |
| --- | --- | --- |
| 1 | Language switching | EN↔AR link exists on every page, points at the counterpart URL, `<html lang/dir>` correct, `dir="rtl"` on Arabic |
| 2 | SEO | title, description, canonical, `hreflang` pair, Open Graph, Twitter card, JSON-LD where applicable |
| 3 | Navigation | all primary routes reachable, current page marked, skip link first in tab order |
| 4 | Content in preview mode | **no article is presented as published**; empty states explain the absence; preview mode is disclosed; ten categories listed; the layout sample renders with a visible warning, `noindex`, and no Article structured data; views labelled "estimate"; an unpublished project reports *not found*; search reports no results instead of inventing them |
| 5 | Markdown safety | raw HTML in content is escaped, `javascript:` URLs are dropped, `onerror` payloads inert |
| 6 | Ads | no ad unit rendered when nothing is live, and no empty container left behind |
| 7 | Contact form | empty submit blocked with a message |
| 8 | Admin gate | `/admin/` redirects or explains; login renders; unconfigured login disables submit and says why; admin pages `noindex` |
| 9 | Accessibility | skip link, `main` landmark, named nav, every image has `alt`, Tab reaches the skip link |
| 10 | Mobile 360px | no horizontal overflow on five routes; menu button visible; menu opens |
| 11 | Crawl files | `sitemap.xml`, `robots.txt`, `site.webmanifest` served |
| 12 | Links | every internal `href` resolves (HTTP 200) |

---

## 5. `test_admin.py` — admin UI (65 checks)

The admin modules are driven against `tools/mock-supabase.js`: an in-memory
query builder with a fake admin session, injected by replacing the
`assets/js/supabase.js` response at request time. It is never shipped to
production. This tests interface wiring — validation, state, modals — not the
backend; the backend is covered by the database suite.

| Screen | Verified |
| --- | --- |
| Dashboard | six stat cards render with real numbers; a non-numeric value shows `—` rather than a fake zero; recent-articles table lists rows |
| Article list | rows render; search filter narrows the list; example rows are labelled; Publish is disabled for an example row; publish/unpublish mutate the record |
| Example-row guard | the editor shows the warning and the checked flag; clearing the flag hides it; saving with the flag set is refused inline; nothing is written; **no success toast is raised for a refused save**; after clearing the flag the same article saves as published |
| Article editor | empty-form validation; auto slug; word count; Markdown preview (heading + bold); save with status; tags created and linked; Arabic pane switching |
| Projects | modal opens; slug generated; save persists; row appears |
| Advertisements | seeded ad listed; preview carries a Sponsored label; end-before-start rejected **and not written**; impressions column reads from the events function (`—` when unavailable); new ads start inactive; activate toggles |
| Categories & tags | list; create with auto slug; both tables render |
| Messages | list; open modal; reply-by-email link |
| Settings | form renders; invalid AdSense ID refused and not written; valid ID stored; verified-role badge reflects the database, not the local session |
| Verified-role gate | a session that claims admin locally but is **not** admin in the database is refused on every admin page, and the editor is unusable in that state |
| Mobile 390px | no overflow; menu button visible; sidebar opens |

### Bugs this suite found

| Bug | Symptom | Fix |
| --- | --- | --- |
| Search filter ignored | typing in the article search box did nothing | `renderList` now renders `filtered()`, not `rows` |
| Dashboard had no view figure | `data-stat="ads"` vs the `advertisements` key; a truthiness path swallowed numbers | stat keys aligned, values coerced with `Number()`, non-numeric renders `—` with a title |
| No server-side role check | a forged local session object passed the UI check | `verifyServerRole()` calls `rpc('is_admin')` before any admin page renders |
| Overlapping toasts | two quick actions stacked in the same corner | single `.toast-group` container, messages stack |

---

## 6. `test_auth.py` — live Supabase (not run here)

```bash
python3 tools/test_auth.py \
  --url https://YOUR-PROJECT.supabase.co \
  --anon "YOUR-ANON-KEY" \
  --email you@example.com --password '…' \
  [--reader-email normal@example.com --reader-password '…']
```

It creates a draft, publishes it, checks that it appears for anonymous readers,
submits a contact message, verifies the 3/hour limit, tries an anonymous storage
upload, and deletes everything it created. **No check in this file passes
silently**: a skip is printed as `[SKIP]` and excluded from the pass count.

This suite cannot be run without your project keys, so nothing here claims it
passed. Run it once after you finish `docs/SUPABASE_SETUP.md`; it is the only
way to confirm that *your* RLS configuration behaves as designed.

---

## 7. Still worth checking by hand after deploy

- [ ] Real sign-in on the live domain, then publish an article and view it in both languages
- [ ] Upload a cover image; confirm the public URL renders and the file is under 5 MB
- [ ] Submit the contact form on the live domain; confirm the message arrives in the inbox
- [ ] Add a direct ad, confirm it renders only inside its date window, and switch it off
- [ ] Open the site on a real phone (not an emulated viewport)
- [ ] Lighthouse or PageSpeed run; compare against the performance notes in `README.md`
- [ ] Enable AdSense only after approval, then add `public/ads.txt` with your own publisher ID
      (`docs/ADS_SETUP.md` explains the exact line — the file is deliberately not shipped)

---

## 8. Known limitations, stated plainly

- **No click tracking on ads.** The browser would be the one counting, so the
  number would be meaningless. Documented in `docs/ADS_SETUP.md`.
- **View counts are estimates.** Deduplicated per visitor per day and rate
  limited; they are not analytics and the UI says so.
- **No end-to-end test against Supabase in this repository.** `test_auth.py`
  exists and is complete, but it needs your project. Until you run it, treat the
  live RLS behaviour as designed-but-unverified.
- **Playwright is not bundled.** `python3 -m playwright install chromium` is
  required before the browser suites can run.
- **The structure and database suites need nothing but Python and Node.** They are the
  two you can run on any machine, including CI, without a browser or an account.
