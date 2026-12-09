# Final review — what changed, and how to deploy this version

Scope: **consistency only.** No feature was removed and the design is untouched. Every
change below fixes something that contradicted the actual files.

---

## 1. The deploy folder is now `public/`

This was the one structural change, and it is what you asked for in point 3.

```
dheyaabbas/
├── public/          ← CONNECT THIS TO NETLIFY
├── database/        ← SQL, not published
├── docs/            ← guides, not published
├── tools/           ← tests, not published
├── build/           ← Python generators, not published
├── netlify.toml     ← publish = "public"
├── package.json
├── .gitignore
└── README.md
```

| Field | Value |
| --- | --- |
| Repository root | `dheyaabbas/` |
| **Publish directory** | **`public`** |
| Build command | *(empty — nothing to build)* |
| Framework preset | None |

Why it matters: previously `publish = "."`, so `/database/schema.sql`,
`/tools/mock-supabase.js` and `/docs/*.md` were reachable on the live domain. Only
`robots.txt` and a `noindex` header discouraged that — neither stops a direct request.
Now those folders are not uploaded at all.

`tools/test_structure.py` enforces this: 49 checks including "no `.sql`, `.py`, `.md`,
`.mjs`, `.zip` inside `public/`".

## 2. HSTS reduced

```toml
# before
Strict-Transport-Security = "max-age=31536000; includeSubDomains; preload"
# now
Strict-Transport-Security = "max-age=31536000"
```

`preload` is effectively permanent once browsers cache it, and both directives apply to
every subdomain of `dheyaabbas.sbs`. `docs/DEPLOYMENT.md §4` shows how to add them back
when you are ready.

## 3. Admin instructions corrected

`docs/ADMIN_SETUP.md` no longer contains any statement touching `public.profiles.role` —
that column does not exist in the schema. Grant, rotate and revoke now use only:

```sql
update auth.users
set raw_app_meta_data =
      coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
where email = 'eng.deay@gmail.com';
```

Each step is followed by a verification query, and removing access is
`raw_app_meta_data - 'role'`. `docs/SUPABASE_SETUP.md` gained a troubleshooting row for
the `column "role" does not exist` error so the old instruction cannot mislead you again.

## 4. Every path checked against the files that exist

| File | Was | Now |
| --- | --- | --- |
| `build/generate.py` | wrote to the repository root | writes to `public/` |
| `build/generate_admin.py` | wrote to the repository root | writes to `public/` |
| `build/inject_config.py` | `assets/js/config.js` | `public/assets/js/config.js` |
| `tools/generate_sitemap.py` | `sitemap.xml` (root) | `public/sitemap.xml` (default) |
| `tools/test_admin.py` | read `tools/mock-supabase.js` relative to the cwd | relative to the script |
| `public/assets/js/config.js` | comments named a root path | names the real path, and contains no superuser-key token |
| admin panel notices | pointed at `/docs/…` URLs | say "in the project files" |

## 5. Secrets and credentials

- `config.js` ships with placeholders: `YOUR-PROJECT-REF` / `YOUR-PUBLISHABLE-ANON-KEY`.
  The site stays in preview mode and the admin panel refuses to operate until you replace
  them.
- No `service_role` key exists anywhere in the project — checked by the structure suite.
- No password, token or project reference is committed.
- Nothing is injected at build time by default; there is no build.

## 6. Tests — executed vs. not executed

**Executed on this exact build**, from the repository root unless noted:

| Suite | Command | Result |
| --- | --- | --- |
| Structure | `python3 tools/test_structure.py` | **49/49** |
| Database (real PostgreSQL 17 via PGlite) | `node tools/test_database.mjs` | **77/77** |
| Public site (Chromium, served from `public/`) | `python3 tools/test_site.py` | **88/88** |
| Admin UI (Chromium, mock data layer) | `python3 tools/test_admin.py` | **65/65** |

**Not executed, and not claimed:**

| Suite | Needs | Why it has not run |
| --- | --- | --- |
| `tools/test_auth.py` | your Supabase URL, anon key, admin email + password | the project is deliberately unconfigured — no keys exist yet |

Run order after you configure Supabase: `test_auth.py` first, then the browser suites
again if you changed anything.

---

## 7. Supabase setup — the correct sequence for this version

1. Create a project at <https://supabase.com/dashboard>.
2. SQL Editor, in order, running each file completely:
   1. `database/schema.sql`
   2. `database/policies.sql`
   3. `database/seed.sql`
   (`database/migrate-v1-to-v2.sql` is **not** needed for a new project.)
3. Project Settings → API: copy the **Project URL** and the **anon / publishable** key.
4. Paste them into `public/assets/js/config.js`.
5. Authentication → Users → **Add user** (auto-confirm on) for your admin account.
6. SQL Editor:

   ```sql
   update auth.users
   set raw_app_meta_data =
         coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
   where email = 'eng.deay@gmail.com';
   ```

7. Sign out and back in (the JWT must be reissued), open `/admin/login/`, and confirm
   **Settings** shows *admin (verified by database)*.
8. Optional but recommended: run `python3 tools/test_auth.py` with your values.
9. Optional: `python3 tools/generate_sitemap.py --url … --anon …` once articles exist.

Full detail: `docs/SUPABASE_SETUP.md` and `docs/ADMIN_SETUP.md`.

## 8. GitHub and Netlify — for this version

```bash
cd dheyaabbas
git init
git add .
git commit -m "DHEYA ABBAS platform"
git remote add origin https://github.com/engdheya/dheyaabbas.git
git branch -M main
git push -u origin main
```

Netlify → **Add new site → Import an existing project → GitHub → dheyaabbas**:

| Field | Value |
| --- | --- |
| Build command | *(blank)* |
| Publish directory | `public` |

`netlify.toml` already declares both, so Netlify should prefill them. Deploy, then check:

- `https://your-site.netlify.app/` and `/ar/`
- `/admin/login/`
- `/database/schema.sql` → **must return 404** (proof the folder is not published)
- `/docs/SUPABASE_SETUP.md` → **must return 404**
- an unknown URL → custom 404 page with a 404 status

Then add the custom domain and enable **Force HTTPS** (`docs/DEPLOYMENT.md §3–4`).

Full detail: `docs/DEPLOYMENT.md`.
