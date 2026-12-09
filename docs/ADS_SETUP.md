# Advertising setup

Two independent systems, both controlled from `/admin/advertisements.html` and
`/admin/settings.html`. **No advertising is enabled in this build, and the site makes no
claim to be approved by Google.**

---

## A. Direct sponsorships (works today, no approval needed)

### Placement slots

| Key | Where it appears | Notes |
| --- | --- | --- |
| `home_mid` | home page, between "Latest writing" and "Topics" | wide unit |
| `home_footer` | home page, above the footer | wide unit |
| `article_inline` | inside an article, after the third paragraph | moved into the prose automatically |
| `article_bottom` | after the article body, before the tags | wide unit |
| `sidebar` | article sidebar on screens ≥ 900px | empty below that breakpoint |
| `partners` | partners / sponsors band | reserved for the home page rail |

### Creating an advertisement

1. `/admin/advertisements.html` → **New advertisement**.
2. Fill in advertiser name, title, optional one-line description, destination URL and a
   creative (upload to the `ad-creatives` bucket, max 5 MB, JPEG/PNG/WebP/AVIF).
3. Choose placement, target language (`all` / `en` / `ar`), priority, start and end.
4. The preview panel shows exactly what a visitor will see.
5. **Activate** when ready.

### Rendering rules (enforced twice)

`assets/js/advertisements.js` renders a unit only when **all** of these hold:

```js
ad.is_active === true
ad.starts_at <= now
(ad.ends_at === null || ad.ends_at > now)
ad.language === 'all' || ad.language === pageLanguage
```

The SQL query applies the same predicates, and the JavaScript re-checks them on the
returned object — so a stale cache, a timezone mistake or a manual database edit cannot
put an expired ad on the page. When no unit qualifies the slot stays `hidden` and no
empty box, border or gap remains.

Every unit carries a visible label (`Sponsored` / `إعلان ممول`), the advertiser name, and
`rel="sponsored noopener noreferrer"` on the link. Ads never appear inside the reading
column above the fold, and there is at most one unit per page.

### Editing without touching files

Everything is a database row: creating, editing, activating, deactivating and deleting
all happen in the panel. Changing a campaign does not require a redeploy — the next page
load picks it up.

---

## B. Google AdSense (later, after approval)

AdSense requires an approved account and a site that meets Google's content policies.
**This project does not assume you have one.** The structure is ready; the switch is off.

### Steps, in order

1. **Apply** at <https://adsense.google.com> using `https://dheyaabbas.sbs`.
2. Google will ask you to verify ownership. Two supported ways:
   - **Meta tag:** add it inside `build/partials.py → head()` and re-run
     `python3 build/generate.py` (it writes into `public/`), or
   - **HTML file:** drop Google's verification file into `public/` — the deploy
     folder, which becomes your site root.

   Do not put it in the repository root: only `public/` is published.
3. Ensure the required pages exist and are linked — they do:
   `/privacy.html`, `/terms.html`, `/cookies.html`, `/about.html`, `/contact.html`.
4. **Wait for approval.** This can take days or weeks and may be refused.
5. Only after you receive a publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`), open
   `/admin/settings.html` → **Advertising**:
   - tick *Enable Google AdSense*,
   - paste the publisher ID,
   - optionally paste a default ad slot ID.
   
   A malformed or placeholder ID is rejected by the form **and** ignored by the
   renderer, so an unapproved script is never loaded.
6. Re-check `/privacy.html` and `/cookies.html` — the honest statement "advertising is
   not currently enabled" should be updated at the same time, and the cookie list
   extended with Google's cookies.
7. Enable `Mediapartners-Google` in `robots.txt` (the line is already there, commented).

### What happens at runtime

```
site_settings.adsense.enabled === true
   AND publisher_id matches /^ca-pub-\d{10,20}$/
        ↓
public/assets/js/advertisements.js injects adsbygoogle.js ONCE
        ↓
an <ins class="adsbygoogle"> unit renders in the slot
        ↓
if no direct campaign is live for that placement
```

If either condition fails, nothing is injected — not a placeholder, not an empty
iframe. Google's own policy consideration aside, this keeps the page fast and honest.

### ads.txt (after approval only)

`ads.txt` must contain your own publisher ID, so it is **not** included in this build —
shipping one with a placeholder would be a false declaration. Once you have the ID,
create the file at `public/ads.txt` (so it lands at `https://dheyaabbas.sbs/ads.txt`)
with a single line:

```
google.com, ca-pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
```

Use your real publisher ID; the last value is Google's fixed certification authority ID.

### Consent

Google requires consent for ad cookies in the EEA/UK. Before enabling AdSense in those
regions, add a consent banner (any CMP, or a small first-party one) and update
`/cookies.html`. The current build states plainly that advertising is off, which is
accurate today.

---

## C. What is deliberately *not* here

- No invented `ca-pub` ID, no sample ad unit with a fake slot number.
- No "advertisement" empty placeholder boxes.
- No automatic ad injection into article text — placements are explicit.
- No analytics or tracking pixel. The only numbers stored are deduplicated
  impression events, and they are described honestly in the admin table as an
  estimate — not as audience data you can sell against.

## D. Reporting (and its limits)

Impressions are **events**, not a writable counter:

- Each ad render calls `register_ad_impression(p_ad_id, p_client_id)`.
- The function hashes the client id (SHA-256, no raw id stored), refuses any ad
  that is not live right now, and stores at most one event per
  `(ad, visitor_hash, day)`.
- It is rate-limited per visitor, so a reload loop cannot inflate the number.
- The admin table reads totals through `ad_impression_totals()`, which refuses
  non-admins. A dash (`—`) means the number could not be read — it is never
  reported as a confident zero.

There is **no click tracking**. A click counter on a static site is easy to
write and impossible to trust: the browser increments it, so anyone can inflate
it. `click_count` is therefore not a column, and nothing in the UI claims click
reporting exists. If you later add a redirect endpoint (Netlify Function), record
clicks server-side and add the column then.
