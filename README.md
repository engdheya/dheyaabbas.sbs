# DHEYA ABBAS — Personal Technical Platform

**dheyaabbas.sbs** — a bilingual (English / العربية) personal publication and portfolio
for Dheya Abbas, Software Engineering student at Taiz University, Sa'eed Faculty of
Engineering and IT.

Built by hand: semantic HTML5, custom CSS3, vanilla JavaScript (ES6+), Supabase for
authentication, database and image storage, deployed as a static site on Netlify.

No React, no Vue, no Next, no Bootstrap, no Tailwind, no page builder, no icon font,
no emoji icons, no UI kit.

---

## 1. What is in the box

One rule governs the layout: **`public/` is the website; everything else is source.**
Netlify publishes `public/` and nothing else, so the SQL, the guides and the tests are
never uploaded.

```
dheyaabbas/
│
├── public/                    ← THE DEPLOY FOLDER — connect this to Netlify
│   ├── index.html             Home (English)
│   ├── articles.html          Article archive with category filters
│   ├── article.html           Article detail — ?slug=…
│   ├── categories.html        Full taxonomy
│   ├── search.html            Search — ?q=…
│   ├── projects.html          Project archive
│   ├── project.html           Project detail — ?slug=…
│   ├── about.html             About the author
│   ├── contact.html           Contact form (Netlify Forms + Supabase RPC)
│   ├── privacy.html  terms.html  cookies.html
│   ├── 404.html               Custom not-found page
│   │
│   ├── ar/                    Complete Arabic mirror (dir="rtl")
│   │   └── index.html … 404.html
│   │
│   ├── admin/                 Administration panel (Supabase Auth protected)
│   │   ├── index.html         Dashboard overview
│   │   ├── login.html         Sign-in (also at login/index.html)
│   │   ├── articles.html      Article list
│   │   ├── article-editor.html  Create / edit article (?id=…)
│   │   ├── projects.html      Project CRUD
│   │   ├── advertisements.html  Direct ad CRUD + AdSense status
│   │   ├── categories.html    Categories and tags
│   │   ├── messages.html      Contact inbox
│   │   └── settings.html      Site identity, SEO, advertising
│   │
│   ├── assets/
│   │   ├── css/   fonts.css · main.css · responsive.css · rtl.css · admin.css
│   │   ├── js/    config.js · i18n.js · supabase.js · markdown.js · ui.js
│   │   │          articles.js · article.js · projects.js · search.js
│   │   │          advertisements.js · contact.js · settings.js · preview-data.js
│   │   │          admin.js · admin-login.js · admin-overview.js · admin-articles.js
│   │   │          admin-projects.js · admin-ads.js · admin-taxonomy.js
│   │   │          admin-messages.js · admin-settings.js
│   │   │          vendor/supabase.js   (supabase-js v2 UMD, MIT, self-hosted)
│   │   ├── fonts/ Inter, Instrument Serif, IBM Plex Sans Arabic (SIL OFL 1.1)
│   │   └── images/ favicon.svg
│   │
│   ├── robots.txt
│   ├── sitemap.xml
│   └── site.webmanifest
│
├── database/                  ← never deployed
│   ├── schema.sql             Tables, indexes, constraints, triggers, RPCs
│   ├── policies.sql           Row Level Security + storage policies
│   ├── seed.sql               10 categories, tags, settings, 3 projects, 3 drafts
│   └── migrate-v1-to-v2.sql   only for a database created before the audit
│
├── build/                     ← never deployed
│   ├── partials.py            Shared header / footer / <head> model
│   ├── generate.py            Public page generator → writes into public/
│   ├── generate_admin.py      Admin page generator → writes into public/
│   └── inject_config.py       Optional: fill config.js from env vars
│
├── tools/                     ← never deployed
│   ├── test_structure.py      Deploy-folder guard (49 checks, no browser)
│   ├── test_database.mjs      Real PostgreSQL test of schema/RLS/RPCs (77 checks)
│   ├── test_site.py           Public site browser tests (88 checks)
│   ├── test_admin.py          Admin UI browser tests (65 checks)
│   ├── test_auth.py           Live Supabase auth/RLS test (needs credentials)
│   ├── mock-supabase.js       In-memory data layer used only by test_admin.py
│   └── generate_sitemap.py    Rebuilds public/sitemap.xml
│
├── docs/                      ← never deployed
│   ├── DEPLOYMENT.md          GitHub → Netlify → domain → HTTPS
│   ├── SUPABASE_SETUP.md      Project, schema, keys, RLS verification
│   ├── ADMIN_SETUP.md         Admin account + app_metadata role
│   ├── ADS_SETUP.md           Direct ads + Google AdSense later
│   ├── TESTING.md             Test report, how to reproduce, bugs fixed
│   ├── AUDIT-v2.md            Pre-release audit: what was wrong, what changed
│   └── FINAL-REVIEW.md        Deploy folder, secrets, exact setup sequence
│
├── package.json               dependency for the database test only
├── netlify.toml               publish = "public"
└── README.md
```

---

## 2. Quick start (5 steps)

```bash
# 1. Serve the site locally — no build step is needed
cd dheyaabbas/public
python3 -m http.server 8080
# open http://localhost:8080  and  http://localhost:8080/ar/
```

Until Supabase is configured the site runs in **preview mode**. It renders the ten
categories, an explicit "preview content" notice, and honest empty states where content
would go — because there is no published content yet. One draft layout sample exists to
show how an article renders; it is labelled, `noindex`, and never listed as published.
The admin panel refuses to operate.

```bash
# 2. Create a Supabase project, then run the SQL in order
#    database/schema.sql → database/policies.sql → database/seed.sql

# 3. Put the project URL and publishable (anon) key in public/assets/js/config.js

# 4. Create the admin user, then run in the SQL editor — docs/ADMIN_SETUP.md
#    update auth.users
#    set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb)
#                            || '{"role":"admin"}'::jsonb
#    where email = 'eng.deay@gmail.com';
#    (there is no role column in public.profiles)

# 5. Run the tests from the repository root — details in docs/TESTING.md
python3 tools/test_structure.py              # 49 deploy-folder checks, no browser
npm install && node tools/test_database.mjs  # 77 database checks, real PostgreSQL,
                                             # no Supabase project required
python3 -m playwright install chromium       # first run only
python3 tools/test_site.py                   # 88 public-site checks
python3 tools/test_admin.py                  # 65 admin-UI checks
python3 tools/test_auth.py --url … --anon … --email … --password …   # live RLS (yours)
```

---

## 3. Design system

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#101827` | page background |
| `--bg-raised` | `#151F30` | panels, cards, media beds |
| `--bg-inset` | `#0C1320` | code blocks, inputs, footer |
| `--violet` | `#A78BFA` | accent — links, rules, primary buttons |
| `--ink` | `#F5F5F7` | primary text |
| `--ink-dim` | `#A7B0BF` | secondary text |
| `--ink-faint` | `#78849A` | meta text |
| `--line` | `#283449` | borders and hairlines |

Type: **Instrument Serif** for English display headlines, **Inter** for interface and
body, **IBM Plex Sans Arabic** for all Arabic text (Latin falls back to Inter inside
Arabic pages for code and URLs). All three are self-hosted with `font-display: swap`,
`unicode-range` subsets and preloaded — no external font request.

Layout principles applied throughout:

- one accent colour, no gradients as decoration (only as a single radial wash in the
  call-to-action band and the portrait placeholders);
- no border radius above 6px, no glassmorphism, no drop shadows on cards;
- hierarchy built from spacing, hairlines and type scale;
- three distinct card shapes (feature, post row, project row) — not one shape repeated;
- every section differs in rhythm so pages read like a publication, not a grid.

Accessibility: semantic landmarks, a visible skip link, `:focus-visible` rings,
44px minimum touch targets, contrast ≥ 4.5:1 for body text, full keyboard operation,
`prefers-reduced-motion` respected (all animation and the reveal effect disabled).

---

## 4. Content model

| Table | Purpose |
| --- | --- |
| `profiles` | author identity mirroring `auth.users` |
| `articles` | bilingual articles, status, scheduling, cover, reading time |
| `categories` | 10 seeded bilingual categories, editable |
| `tags` / `article_tags` | many-to-many tagging |
| `projects` | bilingual project records, stack, features, links |
| `advertisements` | direct sponsorships with placement + validity window |
| `contact_messages` | contact inbox (admin-only reads) |
| `site_settings` | JSONB settings: site, seo, adsense, features |

Arabic and English live in the same row (`title_en` / `title_ar`), so a translation can
never drift out of sync with its counterpart, and the language switch always lands on the
same record instead of a different page.

---

## 4b. Where to start

If you only read one file before deploying, read **`docs/FINAL-REVIEW.md`**. It states
the publish directory (`public`), the exact Supabase SQL order, the admin grant
statement, and which test suites have actually been executed.

## 4c. Audit trail

Every change made in the pre-release audit — the three install-blocking database defects,
the removed invented content, the counter redesign, the server-side role gate — is
recorded with its test evidence in `docs/AUDIT-v2.md`.

---

## 5. Honesty rules followed in this build

These are deliberate product decisions, not omissions:

- **No invented credentials.** No job titles, awards, client logos, testimonials or
  visitor numbers appear anywhere. The only traffic figure is a deduplicated count of
  article-view events, labelled "estimate" in the UI and readable only by an admin.
  It is never presented as analytics, and it starts at zero.
- **No fake project links.** Al-Kashif, Shop Wave and AutoDoctor ship with
  `github_url = null` and `live_url = null` because no public URL was provided. The UI
  prints "Repository not public yet" instead of a dead link. Add the URLs from
  `/admin/projects.html` when they exist.
- **No fake imagery.** Projects and the author portrait use typographic placeholders
  (initials, structural grid, a drawn figure) — not stock photos pretending to be real
  screenshots. Replace them by uploading real images in the admin panel.
- **No AdSense claims.** AdSense is disabled by default, no publisher ID is invented and
  no ad script is loaded until a real `ca-pub-…` value is entered after approval.
- **Preview content is labelled.** Every page rendering sample data shows a visible
  notice, and the admin panel refuses to run in that state. The preview dataset
  contains no published article and no published project, so the honest result of
  browsing it is an empty state — the single sample article is a *draft* layout
  demo, rendered with a warning banner and `noindex`.
- **Example rows can never go live.** Rows seeded for the editor carry
  `is_starter_example = true`. A CHECK constraint refuses to publish them, the list
  disables the Publish button, and the editor shows a warning while the flag is set.

---

## 6. Configuration required before go-live

Everything below ships as a placeholder or is switched off, on purpose:

| Item | File / screen | Action |
| --- | --- | --- |
| Supabase URL + anon key | `public/assets/js/config.js` | paste from the dashboard (`docs/SUPABASE_SETUP.md`) |
| Database + policies + seed | `database/*.sql` | run in the Supabase SQL editor, in order |
| Admin role | Supabase → `app_metadata.role` | `docs/ADMIN_SETUP.md` |
| Project repository / live URLs | `/admin/projects.html` | add when a public repo exists |
| Cover images | `/admin/article-editor.html` | upload real images |
| Google AdSense | `/admin/settings.html` | only after approval (`docs/ADS_SETUP.md`) |
| Domain + HTTPS | Netlify | `docs/DEPLOYMENT.md` |

## 7. Browser support

Chrome/Edge ≥ 100, Firefox ≥ 100, Safari ≥ 15.4, iOS Safari ≥ 15.4. The site is
built on evergreen CSS (`:focus-visible`, logical properties, `clamp()`, grid) and ES6+;
there is no polyfill bundle because none of the target browsers need one.

---

## 8. Regenerating the static pages

The English and Arabic HTML is produced from `build/` so the two trees cannot drift
apart. The generators write into `public/` — that folder is the deploy folder, and the
generators live outside it on purpose:

```bash
python3 build/generate.py        # 26 public pages  → public/
python3 build/generate_admin.py  # 10 admin pages   → public/admin/
python3 tools/generate_sitemap.py  # public/sitemap.xml
```

Edit copy in `build/generate.py` (or `build/partials.py`) and re-run. You do not have to
run them at all: the generated HTML is already in `public/`. They only matter if you want
to change page structure or shared navigation across all pages at once.

Nothing in `build/`, `database/`, `docs/` or `tools/` is deployed — Netlify publishes
`public/` only, which `tools/test_structure.py` verifies.

---

## 9. Licence

- Site code and design: © Dheya Abbas. All rights reserved.
- Fonts: SIL Open Font License 1.1 (Inter, Instrument Serif, IBM Plex Sans Arabic).
- `assets/js/vendor/supabase.js`: MIT, © Supabase Inc.
