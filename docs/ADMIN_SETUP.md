# Admin account setup

The admin panel is protected by two independent things:

1. **Authentication** — Supabase Auth issues a session; no session means no panel.
2. **Authorisation** — every table is guarded by RLS, which allows administration only
   when the JWT carries `app_metadata.role = "admin"`.

Hiding buttons in the interface is *not* part of the security model. If a visitor edits
the page in devtools and removes the auth gate, the database still returns nothing and
refuses every write. The panel additionally asks the database (`rpc('is_admin')`) before
it renders any admin screen.

> **There is no `role` column in `public.profiles`.** The schema deliberately has none.
> Authorisation is read from `auth.users.raw_app_meta_data->>'role'` only. If you have a
> document or an older build telling you to `update public.profiles set role = …`, it is
> wrong — that statement will fail with *column "role" does not exist*, and nothing in
> this project depends on it.

---

## 1. Create the user

**Supabase Dashboard → Authentication → Users → Add user**

| Field | Value |
| --- | --- |
| Email | `eng.deay@gmail.com` (or a dedicated admin address) |
| Password | a long, unique passphrase — store it in a password manager |
| Auto-confirm | ✅ enabled (otherwise the first sign-in fails) |

## 2. Grant the admin claim

The role lives in `raw_app_meta_data`, which **only the service role, the dashboard, or
the SQL editor can write** — never the browser. That is precisely why it is safe to
trust inside RLS.

**Option A — SQL editor (recommended)**

```sql
-- Replace the email with your admin address. This is the ONLY statement needed.
update auth.users
set raw_app_meta_data =
      coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
where email = 'eng.deay@gmail.com';

-- Verify: one row, with role = admin
select email, raw_app_meta_data ->> 'role' as role
from auth.users
where email = 'eng.deay@gmail.com';
```

That is the whole grant. Nothing else has to be written — not `public.profiles`, not
`public.site_settings`, not an environment variable.

**Option B — Dashboard UI**

Authentication → Users → row menu → *Edit user* → **App metadata**:

```json
{ "role": "admin" }
```

The first `profiles` row is created automatically by a trigger in `schema.sql` when the
user is inserted; it holds the display name only.

## 3. Verify the claim is in the JWT

`app_metadata` is copied into the access token, so a claim changed in the database only
takes effect **after the user signs out and back in** (tokens are cached client-side).

In the browser console, after signing in at `/admin/login/`:

```js
const { data } = await DHEYA.db.client.auth.getSession();
data.session.user.app_metadata;          // → { role: "admin", provider: "email", … }
DHEYA.db.isAdminUser(data.session.user); // → true
await DHEYA.db.client.rpc('is_admin');   // → { data: true, error: null }
```

The last line is the authoritative check: it runs the same function RLS uses.

## 4. First sign-in checklist

1. Open `/admin/login/` and sign in. **Settings** shows an
   *admin (verified by database)* badge — that is the server confirming your
   `app_metadata.role`, not the browser trusting itself.
2. The dashboard shows real counts. On the shipped seed they are: **0 published
   articles, 3 drafts, 3 unpublished projects, 10 categories, 0 views**. Nothing is
   published because nothing has been written yet — that is correct, not a bug.
3. The three seeded articles are **template drafts** flagged `is_starter_example`.
   They are labelled `example` in the list and **cannot be published** (a database
   CHECK refuses it). Deal with them one of two ways:

   ```sql
   -- a) delete all three now and write your own from scratch
   delete from public.articles where is_starter_example;
   ```

   or open each one, replace the title and body in both languages, **untick
   "Example row"**, then publish. The flag exists so this project never ships
   placeholder text that looks like your writing.

4. Attach your own articles to your account. The editor does this automatically;
   run this only for articles created directly in SQL:

   ```sql
   update public.articles
   set author_id = (select id from auth.users where email = 'eng.deay@gmail.com')
   where author_id is null;
   ```

5. Open **Articles → New article**, write both titles and both bodies, save a draft,
   publish it, then check it appears on `/` and `/ar/` — delete it afterwards if it
   was only a test.
6. Open **Projects**. Al-Kashif, Shop Wave and AutoDoctor exist as names only: no
   tagline, description, stack, features, date or links. Fill in what is true, publish
   the project, and the public page fills out. The UI prints "Repository not public
   yet" rather than a dead link, so an empty `github_url` is safe.
7. Open **Messages**, then send yourself a test message from `/contact.html`.

## 5. Rotating or removing access

```sql
-- Confirm the current state first
select email, raw_app_meta_data ->> 'role' as role from auth.users
where email = 'eng.deay@gmail.com';

-- a) Move the admin role to a different account
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
where email = 'old-admin@example.com';

update auth.users
set raw_app_meta_data =
      coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
where email = 'new-admin@example.com';

-- b) Remove admin rights entirely (the account stays a normal user)
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
where email = 'eng.deay@gmail.com';

-- Verify: role is now empty/NULL, and is_admin() returns false after re-login
select email, raw_app_meta_data ->> 'role' as role from auth.users
where email = 'eng.deay@gmail.com';
```

No statement touching `public.profiles` is required or valid for this: the profile row
holds presentation data only and is left untouched by every role change.

To delete the account entirely: **Authentication → Users → delete**. The `profiles` row
is removed automatically by `on delete cascade`.

## 6. Password reset

There is no public "forgot password" flow, deliberately — the admin is one person and an
email round-trip is an unnecessary attack surface. Reset from the dashboard:

Authentication → Users → row menu → **Send password recovery**, or set a new password
directly in *Edit user*.

## 7. Session behaviour

- Sessions persist in the browser's local storage and refresh automatically.
- Signing out clears the session in that browser only.
- Admin pages send `Cache-Control: no-store` and `X-Robots-Tag: noindex` via
  `netlify.toml`, so they are never cached by a proxy or indexed.
- If a session expires mid-edit the save fails with `JWT expired`; reload and sign in.
  Unsaved editor content is protected by a "leave page?" prompt.

## 8. Security notes

- **Never** put the private/superuser (`service_role`) key in
  `public/assets/js/config.js`, a Netlify environment variable, or any file that ships
  to the browser. It bypasses every policy. Nothing in this project uses it.
- The admin panel loads `supabase-js` from the local
  `public/assets/js/vendor/supabase.js` copy, so the login page has no third-party
  script dependency.
- Contact submissions are written by a `SECURITY DEFINER` function with its own
  validation and a 3-per-hour rate limit per email address. The anon role has no table
  privilege on `contact_messages`.
- If you ever suspect the admin password leaked: change it in the dashboard, then sign
  out every device (Authentication → Users → *Sign out all sessions*).
