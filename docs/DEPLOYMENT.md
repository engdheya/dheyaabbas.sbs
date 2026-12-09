# Deployment — GitHub → Netlify → dheyaabbas.sbs

The site is static HTML, hand-written CSS and vanilla JavaScript: **no React, no
Next.js, no build command, no serverless functions.**

The repository has one deployable folder:

```
dheyaabbas/
├── public/          ← THIS is what Netlify publishes
├── database/        ← SQL, never published
├── docs/            ← these guides, never published
├── tools/           ← test suites, never published
├── build/           ← Python page generators, never published
├── netlify.toml     ← read by Netlify from the repository root
├── package.json     ← only for the database test
└── README.md
```

---

## 1. Push to GitHub

```bash
cd dheyaabbas
git init
git add .
git commit -m "DHEYA ABBAS platform — initial build"

# create an empty repository named dheyaabbas on github.com first, then:
git remote add origin https://github.com/engdheya/dheyaabbas.git
git branch -M main
git push -u origin main
```

Before the first push, confirm no secret slipped in:

```bash
grep -rn "service_role" public/     # must return nothing
grep -rn "YOUR-PROJECT-REF" public/assets/js/config.js   # placeholders still there
```

Committing the anon key is acceptable — it is public and RLS-guarded. If you prefer it
out of git, edit `config.js` on the machine you deploy from, or use Netlify's
config-injection snippet (`build/inject_config.py`, described in §6). Either way the key
is visible in the browser; this only keeps it out of the repository.

---

## 2. Connect Netlify

1. <https://app.netlify.com> → **Add new site → Import an existing project** → GitHub →
   choose `dheyaabbas`.
2. Build settings:

   | Field | Value |
   | --- | --- |
   | Build command | *(empty — leave blank)* |
   | Publish directory | `public` |

   `netlify.toml` already declares `publish = "public"` and `command = ""`, so the UI
   should fill both in automatically. If it shows `.` instead, correct it to `public`.
3. **Deploy site**. The first deploy takes a few seconds.
4. Open the generated `*.netlify.app` URL and check `/`, `/ar/`, `/admin/login/` and
   `/this-page-does-not-exist` (should serve the custom 404 with a 404 status).

Every push to `main` redeploys automatically. Pull requests get deploy previews.

---

## 3. Custom domain — dheyaabbas.sbs

1. Netlify → **Domain management → Add a domain** → `dheyaabbas.sbs`.
2. Add both the apex and `www.dheyaabbas.sbs`, then choose the primary. Recommended:
   **apex as primary**, `www` redirected to it.
3. At your registrar, set DNS:

   | Type | Name | Value |
   | --- | --- | --- |
   | `A` | `@` | `75.2.60.5` (confirm the current value in Netlify's domain panel) |
   | `CNAME` | `www` | `your-site-name.netlify.app` |

   Or, simpler: change the nameservers to Netlify DNS and let Netlify manage the zone.
4. Wait for propagation (minutes to a few hours). Netlify shows the verification state.

## 4. HTTPS

1. Netlify provisions a Let's Encrypt certificate automatically once DNS points at it.
2. Domain management → **HTTPS → Verify DNS configuration → Provision certificate**.
3. Enable **Force HTTPS** so `http://` redirects to `https://`.
4. `netlify.toml` sends HSTS as:

   ```
   Strict-Transport-Security: max-age=31536000
   ```

   **`includeSubDomains` and `preload` are deliberately absent.** Both are hard to undo —
   `preload` is baked into browsers for months — and both affect *every* subdomain of
   `dheyaabbas.sbs`. Add them only when you are certain every subdomain is served over
   HTTPS permanently. To enable later, edit the one line in `netlify.toml`:

   ```toml
   Strict-Transport-Security = "max-age=31536000; includeSubDomains"
   ```

   and add `; preload` only if you intend to submit the domain to the preload list.

### After the domain resolves

The canonical host is already `https://dheyaabbas.sbs` throughout the HTML. If you ever
change it, edit the `SITE_URL` value in `public/assets/js/config.js` and the canonical
base in `build/partials.py`, then regenerate:

```bash
python3 build/generate.py
python3 build/generate_admin.py
```

Search engines and share cards read `canonical`, `og:url` and `hreflang` from the
generated HTML, so they must all agree on the final domain.

---

## 5. What is published, and what is not

Because Netlify publishes `public/` only, these four folders are **not uploaded at all**:

| Folder | Contains | Status on the live domain |
| --- | --- | --- |
| `database/` | `schema.sql`, `policies.sql`, `seed.sql`, migration | not deployed |
| `docs/` | these guides | not deployed |
| `tools/` | test suites, mock backend | not deployed |
| `build/` | Python page generators | not deployed |

`public/robots.txt` therefore disallows only `/admin/`, because that is the only
non-public path that exists on the domain. This is verified automatically:

```bash
python3 tools/test_structure.py
```

It checks that `public/` contains no `.sql`, `.py`, `.md` or `.mjs` file, that every
referenced asset resolves, that `netlify.toml` publishes `public`, and that the HSTS
header does not carry `preload` or `includeSubDomains`.

## 6. Environment variables

Not required. The site reads its configuration from
`public/assets/js/config.js`, which you edit by hand.

Optional, only if you would rather not commit the anon key:

| Variable | Used by | Scope |
| --- | --- | --- |
| `SUPABASE_URL` | `build/inject_config.py` | build step only |
| `SUPABASE_ANON_KEY` | `build/inject_config.py` | build step only |

To use it, set `command = "python3 build/inject_config.py"` in the `[build]` section of
`netlify.toml` and add both variables in Netlify → Site settings → Environment. Remember
these are public values: this keeps them out of git, not out of the browser.

Never create a superuser / `service_role` variable for this project — nothing should
consume it.

---

## 7. Forms

`public/contact.html` contains `data-netlify="true"` and a honeypot field. Netlify
detects the form at deploy time:

1. Deploy once, then go to **Forms** in the Netlify UI — `contact` should be listed.
2. Add a notification: *Form submission → Email → eng.deay@gmail.com*.
3. Netlify's own spam filtering plus the honeypot handle most junk.

When Supabase is configured, the form submits through the `submit_contact_message` RPC
instead and the submission lands in `/admin/messages.html`. Netlify Forms remains the
fallback for the no-JavaScript path.

---

## 8. Sitemap maintenance

`public/sitemap.xml` ships with the ten static page pairs and their hreflang pairs — 20
URLs. Article and project URLs are dynamic (`?slug=`), so add them after publishing:

```bash
python3 tools/generate_sitemap.py \
  --url https://xxxx.supabase.co --anon "eyJ…"
```

The default output path is `public/sitemap.xml`, so the command writes straight into the
publish folder. Then commit and push; Netlify redeploys. Submit
`https://dheyaabbas.sbs/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

Without credentials the script still rewrites the static list, which is harmless.

---

## 9. Post-deploy checklist

- [ ] `/` and `/ar/` load and the language switch lands on the counterpart page
- [ ] `/about` (clean URL) resolves to `about.html` via the redirect
- [ ] Unknown URL serves the custom 404 with a real 404 status
- [ ] `https://` is forced and the certificate is valid
- [ ] `https://dheyaabbas.sbs/database/schema.sql` returns 404 (the folder is not deployed)
- [ ] `https://dheyaabbas.sbs/docs/SUPABASE_SETUP.md` returns 404
- [ ] `/admin/login/` signs in, `/admin/` shows real counts
- [ ] A signed-out visit to `/admin/` redirects to the login page
- [ ] Publishing an article makes it appear on both language versions
- [ ] Contact form delivers to the inbox (Netlify notification or admin messages)
- [ ] Lighthouse: Performance ≥ 95, Accessibility ≥ 95 on mobile
- [ ] Share a page on X/WhatsApp — title, description and image appear

## 10. Rolling back

Netlify keeps every deploy. **Deploys → select a previous build → Publish deploy**.
Instant, and it does not touch the repository.

## 11. Cost

Free tier is sufficient: 100 GB bandwidth/month, 300 build minutes, automatic HTTPS,
form notifications. Supabase free tier covers the database, auth and 1 GB of storage for
this content volume.
