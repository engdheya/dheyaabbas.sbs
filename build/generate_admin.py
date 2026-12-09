#!/usr/bin/env python3
"""
DHEYA ABBAS — admin panel generator.

Produces /admin/*.html. The admin UI is in English with Arabic secondary
labels, which matches how the owner works and keeps the panel dense.

Note: these pages are gated client-side for usability only. The real access
control is Supabase Auth + RLS (see database/policies.sql).
"""
import os

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")
# ROOT is public/ : only the publishable site lives there. database/, docs/,
# tools/ and build/ sit beside it and are never deployed.

NAV = [
    ("overview",  "/admin/", "Dashboard", "لوحة المعاينة"),
    ("articles",  "/admin/articles.html", "Articles", "المقالات"),
    ("projects",  "/admin/projects.html", "Projects", "المشاريع"),
    ("advertisements",       "/admin/advertisements.html", "Advertisements", "الإعلانات"),
    ("categories",  "/admin/categories.html", "Categories & tags", "التصنيفات"),
    ("messages",  "/admin/messages.html", "Messages", "الرسائل"),
    ("settings",  "/admin/settings.html", "Settings & SEO", "الإعدادات"),
]

PAGES = [
    ("overview",  "Dashboard"),
    ("articles",  "Articles"),
    ("projects",  "Projects"),
    ("advertisements",       "Advertisements"),
    ("categories",  "Categories & tags"),
    ("messages",  "Messages"),
    ("settings",  "Settings & SEO"),
]


def admin_head(title, description="Administration area for dheyaabbas.sbs."):
    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} — DHEYA ABBAS Admin</title>
  <meta name="description" content="{description}">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <meta name="theme-color" content="#0C1320">

  <link rel="icon" href="/assets/images/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/fonts.css">
  <link rel="stylesheet" href="/assets/css/main.css">
  <link rel="stylesheet" href="/assets/css/admin.css">
</head>
<body class="admin-body">
"""


def admin_scripts(extra):
    base = """  <script src="/assets/js/config.js"></script>
  <script src="/assets/js/i18n.js"></script>
  <script src="/assets/js/markdown.js"></script>
  <script src="/assets/js/ui.js"></script>
  <script src="/assets/js/vendor/supabase.js"></script>
  <script src="/assets/js/supabase.js"></script>
  <script src="/assets/js/admin.js"></script>"""
    for e in extra:
        base += f'\n  <script src="{e}" defer></script>'
    return base + "\n</body>\n</html>\n"


def sidebar(active):
    items = []
    for key, href, en, ar in NAV:
        cur = ' aria-current="page"' if key == active else ""
        items.append(f'''        <a class="admin-nav-link" href="{href}"{cur}>
          <span>{en} <span class="faint" style="font-family:var(--font-arabic);font-size:.8em">· {ar}</span></span>
        </a>''')
    nav = "\n".join(items)
    return f"""    <aside class="admin-sidebar">
      <div>
        <a class="brand" href="/" aria-label="Dheya Abbas — site">
          <svg class="brand__mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <line x1="12" y1="2.5" x2="12" y2="21.5" stroke-width="1.2"/>
            <path d="M12 5.5 20.5 21.5M12 5.5 3.5 21.5" stroke-width="1.2" stroke-linecap="square"/>
            <circle cx="12" cy="9.5" r="2.4" stroke-width="1.2"/>
          </svg>
          <span>DHEYA ABBAS</span>
        </a>
        <p class="tiny faint" style="margin:.6rem 0 0;font-size:.6875rem;letter-spacing:.14em;text-transform:uppercase">Control room</p>
      </div>

      <nav class="admin-sidebar__section" aria-label="Admin sections">
        <p class="admin-sidebar__label">Manage</p>
{nav}
      </nav>

      <div class="admin-sidebar__section">
        <p class="admin-sidebar__label">Site</p>
        <a class="admin-nav-link" href="/" target="_blank" rel="noopener">
          <span>View website <span class="faint">↗</span></span>
        </a>
        <a class="admin-nav-link" href="/ar/" target="_blank" rel="noopener">
          <span>View Arabic site <span class="faint">↗</span></span>
        </a>
      </div>

      <div class="admin-sidebar__foot">
        <p class="tiny faint" style="margin:0 0 .6rem">Signed in as<br><span data-user-email>—</span></p>
        <button class="btn btn--sm btn--block" type="button" data-signout>Sign out</button>
      </div>
    </aside>"""


def shell(active, page_title, body, extra_scripts=(), subtitle=""):
    return admin_head(page_title) + f"""
  <div class="admin-shell">
{sidebar(active)}

    <div class="admin-main">
      <header class="admin-topbar">
        <div class="cluster" style="gap:.75rem">
          <button class="icon-btn admin-mobile-toggle" type="button" data-admin-menu aria-label="Open menu">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
            </svg>
          </button>
          <div>
            <h1>{page_title}</h1>
            {f'<p class="tiny faint" style="margin:0">{subtitle}</p>' if subtitle else ''}
          </div>
        </div>
        <div class="admin-topbar__right">
          <span class="admin-user"><span class="admin-user__dot" aria-hidden="true"></span>
            <span data-user-email>—</span></span>
        </div>
      </header>

      <main class="admin-content">
{body}
      </main>
    </div>
  </div>

""" + admin_scripts(extra_scripts)


def write(path, html):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("  wrote", path)


# ===========================================================================
# LOGIN
# ===========================================================================
LOGIN = admin_head("Sign in") + """
  <div class="login-shell">
    <aside class="login-aside">
      <div>
        <a class="brand" href="/">
          <svg class="brand__mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <line x1="12" y1="2.5" x2="12" y2="21.5" stroke-width="1.2"/>
            <path d="M12 5.5 20.5 21.5M12 5.5 3.5 21.5" stroke-width="1.2"/>
            <circle cx="12" cy="9.5" r="2.4" stroke-width="1.2"/>
          </svg>
          <span>DHEYA ABBAS</span>
        </a>
      </div>

      <div>
        <p class="eyebrow">Administration</p>
        <h1 class="mt-4">The publishing desk.</h1>
        <p>This area manages articles, projects, advertisements and messages for
          dheyaabbas.sbs. Access is restricted to the site owner's authenticated
          account, enforced by Supabase Auth and database row-level security.</p>
      </div>

      <p class="tiny faint" style="margin:0">
        Not the owner? <a href="/" style="color:var(--violet)">Return to the website</a>.
      </p>
    </aside>

    <main class="login-main">
      <div class="login-box">
        <h2>Sign in</h2>
        <p>Use the administrator account created in Supabase.</p>

        <form class="form" data-login-form novalidate>
          <div class="field">
            <label for="email">Email</label>
            <input class="input" id="email" name="email" type="email" autocomplete="username"
                   required inputmode="email" spellcheck="false">
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input class="input" id="password" name="password" type="password"
                   autocomplete="current-password" required minlength="8">
          </div>

          <button class="btn btn--primary btn--block" type="submit">Sign in</button>
          <p class="form-status" data-form-status role="status" hidden></p>
        </form>

        <p class="login-foot">
          Sessions are stored in this browser only. If you have forgotten the password,
          reset it from the Supabase dashboard (Authentication → Users) — see
          <code>docs/ADMIN_SETUP.md</code> in the project files.
        </p>
      </div>
    </main>
  </div>

  <script src="/assets/js/config.js"></script>
  <script src="/assets/js/i18n.js"></script>
  <script src="/assets/js/markdown.js"></script>
  <script src="/assets/js/ui.js"></script>
  <script src="/assets/js/vendor/supabase.js"></script>
  <script src="/assets/js/supabase.js"></script>
  <script src="/assets/js/admin.js"></script>
  <script src="/assets/js/admin-login.js" defer></script>
</body>
</html>
"""


# ===========================================================================
# OVERVIEW
# ===========================================================================
OVERVIEW = shell("overview", "Dashboard",
    subtitle="Live counts from the database — nothing is estimated.", body="""
        <div class="notice notice--warn" data-setup-notice hidden>
          <div><strong>Supabase is not configured yet.</strong>
            Counts below will stay at zero until <code>assets/js/config.js</code> holds a project URL and
            publishable key. See <code>docs/SUPABASE_SETUP.md</code> in the project files.</div>
        </div>

        <section aria-labelledby="stats-heading">
          <h2 id="stats-heading" class="sr-only">Key figures</h2>
          <div class="stat-grid">
            <div class="stat">
              <span class="stat__label">Published articles</span>
              <span class="stat__value" data-stat="published">—</span>
              <span class="stat__note">Visible to visitors</span>
            </div>
            <div class="stat">
              <span class="stat__label">Drafts</span>
              <span class="stat__value" data-stat="drafts">—</span>
              <span class="stat__note">Not public</span>
            </div>
            <div class="stat">
              <span class="stat__label">Scheduled</span>
              <span class="stat__value" data-stat="scheduled">—</span>
              <span class="stat__note">Published in the future</span>
            </div>
            <div class="stat">
              <span class="stat__label">Projects</span>
              <span class="stat__value" data-stat="projects">—</span>
              <span class="stat__note">All records</span>
            </div>
            <div class="stat">
              <span class="stat__label">Unread messages</span>
              <span class="stat__value" data-stat="messages">—</span>
              <span class="stat__note">Status: new</span>
            </div>
            <div class="stat">
              <span class="stat__label">Live ads</span>
              <span class="stat__value" data-stat="advertisements">—</span>
              <span class="stat__note">Active and in date</span>
            </div>
          </div>
        </section>

        <div class="editor-grid" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)">
          <section class="panel">
            <div class="panel__head">
              <h2>Recent articles</h2>
              <a class="arrow-link" href="/admin/articles.html" style="font-size:var(--fs-200)">Manage all</a>
            </div>
            <div class="panel__body panel__body--flush" data-recent-articles>
              <p class="muted" style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
            </div>
          </section>

          <div style="display:grid;gap:1rem;align-content:start">
            <section class="panel">
              <div class="panel__head"><h2>Quick actions</h2></div>
              <div class="panel__body" style="display:grid;gap:.5rem">
                <a class="btn btn--sm btn--primary btn--block" href="/admin/article-editor.html">New article</a>
                <a class="btn btn--sm btn--block" href="/admin/projects.html">Manage projects</a>
                <a class="btn btn--sm btn--block" href="/admin/advertisements.html">Manage advertisements</a>
                <a class="btn btn--sm btn--block" href="/admin/settings.html">Site settings &amp; SEO</a>
              </div>
            </section>

            <section class="panel">
              <div class="panel__head"><h2>Reading activity</h2></div>
              <div class="panel__body">
                <p class="tiny faint" style="margin:0 0 .6rem">
                  Total article views recorded by the database counter.
                  <strong>No analytics service is installed</strong> — this is the only traffic figure the
                  site can honestly report.
                </p>
                <p style="font-size:1.6rem;margin:0;font-variant-numeric:tabular-nums" data-stat="views">—</p>
              </div>
            </section>
          </div>
        </div>
    """,
    extra_scripts=["/assets/js/admin-overview.js"])


# ===========================================================================
# ARTICLES
# ===========================================================================
ARTICLES = shell("articles", "Articles",
    subtitle="Create, edit, publish, schedule and remove articles.", body="""
        <section class="panel">
          <div class="toolbar">
            <div class="field" style="min-width:220px;flex:1 1 240px">
              <label class="sr-only" for="filter-search">Search articles</label>
              <input class="input" id="filter-search" type="search" placeholder="Search title or slug" data-filter-search>
            </div>
            <div class="field" style="min-width:150px">
              <label class="sr-only" for="filter-status">Status</label>
              <select class="select" id="filter-status" data-filter-status>
                <option value="">All statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div class="field" style="min-width:170px">
              <label class="sr-only" for="filter-category">Category</label>
              <select class="select" id="filter-category" data-filter-category>
                <option value="">All categories</option>
              </select>
            </div>
            <span class="toolbar__spacer"></span>
            <a class="btn btn--sm btn--primary" href="/admin/article-editor.html">New article</a>
          </div>
          <div class="panel__body panel__body--flush" data-articles-table>
            <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
          </div>
        </section>
    """,
    extra_scripts=["/assets/js/admin-articles.js"])


# ===========================================================================
# ARTICLE EDITOR
# ===========================================================================
EDITOR = shell("articles", "Article editor",
    subtitle="Bilingual content, Markdown, publishing state.", body="""
        <form data-article-form novalidate>
          <div class="editor-grid">
            <div class="editor-main">

              <section class="panel">
                <div class="panel__head">
                  <h2>Content</h2>
                  <div class="editor-stats">
                    <span data-wordcount>0 words</span>
                    <span data-readtime>1 min read</span>
                  </div>
                </div>
                <div class="panel__body">
                  <div class="lang-tabs" role="tablist" aria-label="Content language">
                    <button class="lang-tab" type="button" role="tab" id="tab-en" aria-selected="true"
                            aria-controls="pane-en" data-lang-tab="en">English</button>
                    <button class="lang-tab" type="button" role="tab" id="tab-ar" aria-selected="false"
                            aria-controls="pane-ar" data-lang-tab="ar" style="font-family:var(--font-arabic)">العربية</button>
                  </div>

                  <div class="lang-pane" id="pane-en" role="tabpanel" aria-labelledby="tab-en" data-lang-pane="en" dir="ltr">
                    <div class="field">
                      <label for="title_en">Title (English) <span class="req">*</span></label>
                      <input class="editor-title-input" id="title_en" name="title_en" type="text"
                             required maxlength="140" data-title="en" placeholder="Article title">
                    </div>
                    <div class="field mt-5">
                      <label for="excerpt_en">Summary (English)</label>
                      <textarea class="textarea" id="excerpt_en" name="excerpt_en" rows="2" maxlength="400"
                                data-excerpt="en" placeholder="One or two sentences shown in listings."></textarea>
                      <p class="field__hint">Up to 400 characters. Used in cards and meta descriptions.</p>
                    </div>
                    <div class="field mt-5">
                      <label for="content_en">Body (English, Markdown)</label>
                      <div class="markdown-bar" data-mdbar="en">
                        <button type="button" data-md="h2" title="Heading">H2</button>
                        <button type="button" data-md="bold" title="Bold"><strong>B</strong></button>
                        <button type="button" data-md="italic" title="Italic"><em>I</em></button>
                        <button type="button" data-md="link" title="Link">link</button>
                        <button type="button" data-md="code" title="Inline code">code</button>
                        <button type="button" data-md="pre" title="Code block">```</button>
                        <button type="button" data-md="ul" title="Bullet list">list</button>
                        <button type="button" data-md="quote" title="Quote">quote</button>
                        <button type="button" data-md="table" title="Table">table</button>
                      </div>
                      <textarea class="editor-textarea" id="content_en" name="content_en" data-content="en"
                                spellcheck="true" placeholder="## Section heading&#10;&#10;Paragraph text…"></textarea>
                    </div>
                  </div>

                  <div class="lang-pane" id="pane-ar" role="tabpanel" aria-labelledby="tab-ar" data-lang-pane="ar" dir="rtl" hidden>
                    <div class="field">
                      <label for="title_ar">العنوان (بالعربية) <span class="req">*</span></label>
                      <input class="editor-title-input" id="title_ar" name="title_ar" type="text"
                             required maxlength="140" data-title="ar" placeholder="عنوان المقال" dir="rtl">
                    </div>
                    <div class="field mt-5">
                      <label for="excerpt_ar">ملخص (بالعربية)</label>
                      <textarea class="textarea" id="excerpt_ar" name="excerpt_ar" rows="2" maxlength="400"
                                data-excerpt="ar" placeholder="جملة أو جملتان تظهران في القوائم." dir="rtl"></textarea>
                    </div>
                    <div class="field mt-5">
                      <label for="content_ar">المحتوى (بالعربية، Markdown)</label>
                      <div class="markdown-bar" data-mdbar="ar">
                        <button type="button" data-md="h2">H2</button>
                        <button type="button" data-md="bold"><strong>B</strong></button>
                        <button type="button" data-md="italic"><em>I</em></button>
                        <button type="button" data-md="link">link</button>
                        <button type="button" data-md="code">code</button>
                        <button type="button" data-md="pre">```</button>
                        <button type="button" data-md="ul">list</button>
                        <button type="button" data-md="quote">quote</button>
                      </div>
                      <textarea class="editor-textarea" id="content_ar" name="content_ar" data-content="ar"
                                dir="rtl" placeholder="## عنوان فرعي&#10;&#10;نص الفقرة…"></textarea>
                    </div>
                  </div>
                </div>
              </section>

              <section class="panel">
                <div class="panel__head">
                  <h2>Preview</h2>
                  <div class="cluster">
                    <button class="btn btn--sm" type="button" data-toggle-preview aria-expanded="false">Show preview</button>
                  </div>
                </div>
                <div class="panel__body" data-preview-wrap hidden>
                  <div class="preview-panel prose" data-preview></div>
                </div>
              </section>

            </div>

            <aside class="editor-side">
              <section class="panel">
                <div class="panel__head"><h2>Publishing</h2></div>
                <div class="panel__body" style="display:grid;gap:1rem">
                  <div class="field">
                    <label for="status">Status</label>
                    <select class="select" id="status" name="status" data-status-select>
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                    <p class="field__hint">A future publish date keeps it scheduled until that moment.</p>
                  </div>
                  <div class="field">
                    <label for="published_at">Publish date &amp; time</label>
                    <input class="input" id="published_at" name="published_at" type="datetime-local">
                    <p class="field__hint">Leave empty for drafts. Required when publishing.</p>
                  </div>
                  <label class="cluster" style="gap:.6rem;cursor:pointer">
                    <input type="checkbox" id="is_featured" name="is_featured" style="width:16px;height:16px;accent-color:var(--violet)">
                    <span style="font-size:var(--fs-300)">Feature on the home page</span>
                  </label>
                  <label class="cluster" style="gap:.6rem;cursor:pointer">
                    <input type="checkbox" id="is_starter_example" name="is_starter_example" style="width:16px;height:16px;accent-color:var(--violet)">
                    <span style="font-size:var(--fs-300)">Example row (must stay a draft)</span>
                  </label>
                  <p class="notice notice--warn tiny" data-example-notice hidden>
                    <span>This row is flagged as an example. It cannot be published until the flag is
                      cleared — edit it into a real article, or delete it.</span>
                  </p>
                  <div class="field">
                    <label for="slug">URL slug</label>
                    <input class="input" id="slug" name="slug" type="text" pattern="[a-z0-9-]+"
                           placeholder="auto-generated" data-slug>
                    <p class="field__hint">Lowercase, hyphens only. Must be unique.</p>
                  </div>
                </div>
              </section>

              <section class="panel">
                <div class="panel__head"><h2>Classification</h2></div>
                <div class="panel__body" style="display:grid;gap:1rem">
                  <div class="field">
                    <label for="category_id">Category</label>
                    <select class="select" id="category_id" name="category_id" data-category-select>
                      <option value="">—</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="tags">Tags</label>
                    <input class="input" id="tags" name="tags" type="text" placeholder="architecture, security"
                           data-tags>
                    <p class="field__hint">Comma separated. Existing tags are matched; new ones are created.</p>
                  </div>
                  <div class="field">
                    <label for="reading_time">Reading time (minutes)</label>
                    <input class="input" id="reading_time" name="reading_time" type="number" min="1" max="120"
                           value="1" data-reading-time>
                    <p class="field__hint">Suggested automatically from the longer language version; adjust if needed.</p>
                  </div>
                </div>
              </section>

              <section class="panel">
                <div class="panel__head"><h2>Cover image</h2></div>
                <div class="panel__body" style="display:grid;gap:.75rem">
                  <div class="dropzone" tabindex="0" role="button" data-dropzone
                       data-bucket="article-covers" data-prefix="covers"
                       aria-label="Upload cover image">
                    <img data-preview alt="" hidden>
                    <span data-label>Drop an image, or click to choose (max 5 MB)</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden>
                  </div>
                  <div class="field">
                    <label for="cover_image_url">Or paste an image URL</label>
                    <input class="input" id="cover_image_url" name="cover_image_url" type="url" data-cover-url>
                  </div>
                  <div class="form-row" style="grid-template-columns:1fr">
                    <div class="field">
                      <label for="cover_alt_en">Alt text (English)</label>
                      <input class="input" id="cover_alt_en" name="cover_alt_en" type="text" maxlength="160">
                    </div>
                    <div class="field">
                      <label for="cover_alt_ar">Alt text (Arabic)</label>
                      <input class="input" id="cover_alt_ar" name="cover_alt_ar" type="text" maxlength="160" dir="rtl">
                    </div>
                  </div>
                </div>
              </section>

              <div style="display:grid;gap:.5rem">
                <button class="btn btn--primary btn--block" type="submit" data-save>Save article</button>
                <a class="btn btn--block" href="/admin/articles.html">Back to list</a>
                <p class="form-status" data-form-status role="status" hidden></p>
              </div>
            </aside>
          </div>
        </form>
    """,
    extra_scripts=["/assets/js/admin-articles.js"])


# ===========================================================================
# PROJECTS
# ===========================================================================
PROJECTS = shell("projects", "Projects",
    subtitle="Al-Kashif, Shop Wave, AutoDoctor and any future work.", body="""
        <section class="panel">
          <div class="toolbar">
            <p class="tiny faint" style="margin:0">Links are optional — a project without a public repository simply says so.</p>
            <span class="toolbar__spacer"></span>
            <button class="btn btn--sm btn--primary" type="button" data-new-project>New project</button>
          </div>
          <div class="panel__body panel__body--flush" data-projects-table>
            <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
          </div>
        </section>
    """,
    extra_scripts=["/assets/js/admin-projects.js"])


# ===========================================================================
# ADVERTISEMENTS
# ===========================================================================
ADS = shell("advertisements", "Advertisements",
    subtitle="Direct sponsorships and the AdSense bridge. Expired and inactive ads never render.", body="""
        <div class="notice">
          <div><strong>How rendering works.</strong>
            A unit appears on the site only when it is <em>active</em>, the current time is inside its
            start/end window, and its language matches the page. Every unit is labelled
            <code>Sponsored</code> / <code>إعلان ممول</code>. Empty placements render nothing at all.
          </div>
        </div>

        <section class="panel">
          <div class="toolbar">
            <div class="field" style="min-width:180px">
              <label class="sr-only" for="ad-placement">Placement</label>
              <select class="select" id="ad-placement" data-ad-filter>
                <option value="">All placements</option>
                <option value="home_mid">Home — middle</option>
                <option value="home_footer">Home — bottom</option>
                <option value="article_inline">Article — inline</option>
                <option value="article_bottom">Article — bottom</option>
                <option value="sidebar">Sidebar (large screens)</option>
                <option value="partners">Partners &amp; sponsors</option>
              </select>
            </div>
            <span class="toolbar__spacer"></span>
            <button class="btn btn--sm btn--primary" type="button" data-new-ad>New advertisement</button>
          </div>
          <div class="panel__body panel__body--flush" data-ads-table>
            <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2>Google AdSense</h2></div>
          <div class="panel__body">
            <p class="small dim" style="margin-top:0">
              AdSense is <strong>not</strong> enabled by default and no AdSense script is loaded until a
              real, approved publisher ID is stored. Configure it in
              <a class="text-link" href="/admin/settings.html#adsense">Settings → Advertising</a>.
              Full instructions: <code>docs/ADS_SETUP.md</code> in the project files.
            </p>
            <dl class="fact-list" style="margin:0">
              <li><span>Publisher ID</span><span data-adsense-state>not configured</span></li>
              <li><span>Status</span><span class="badge badge--off">Inactive</span></li>
            </dl>
          </div>
        </section>
    """,
    extra_scripts=["/assets/js/admin-ads.js"])


# ===========================================================================
# CATEGORIES & TAGS
# ===========================================================================
TAXONOMY = shell("categories", "Categories & tags",
    subtitle="The taxonomy behind every article. Rename freely — slugs are stable links.", body="""
        <div class="editor-grid" style="grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)">
          <section class="panel">
            <div class="panel__head">
              <h2>Categories</h2>
              <button class="btn btn--sm" type="button" data-new-category>Add category</button>
            </div>
            <div class="panel__body panel__body--flush" data-categories-table>
              <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
            </div>
          </section>

          <section class="panel">
            <div class="panel__head">
              <h2>Tags</h2>
              <button class="btn btn--sm" type="button" data-new-tag>Add tag</button>
            </div>
            <div class="panel__body panel__body--flush" data-tags-table>
              <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
            </div>
          </section>
        </div>
    """,
    extra_scripts=["/assets/js/admin-taxonomy.js"])


# ===========================================================================
# MESSAGES
# ===========================================================================
MESSAGES = shell("messages", "Messages",
    subtitle="Contact-form submissions. No visitor can read this table.", body="""
        <section class="panel">
          <div class="toolbar">
            <div class="field" style="min-width:150px">
              <label class="sr-only" for="msg-status">Status</label>
              <select class="select" id="msg-status" data-msg-filter>
                <option value="">All messages</option>
                <option value="new">New</option>
                <option value="read">Read</option>
                <option value="replied">Replied</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <span class="toolbar__spacer"></span>
            <p class="tiny faint" style="margin:0" data-msg-count></p>
          </div>
          <div class="panel__body panel__body--flush" data-messages-table>
            <p style="padding:1.5rem;color:var(--ink-dim)">Loading…</p>
          </div>
        </section>
    """,
    extra_scripts=["/assets/js/admin-messages.js"])


# ===========================================================================
# SETTINGS
# ===========================================================================
SETTINGS = shell("settings", "Settings & SEO",
    subtitle="Site identity, search data and advertising configuration.", body="""
        <form data-settings-form novalidate>
          <div class="editor-grid">
            <div class="editor-main">

              <section class="panel">
                <div class="panel__head"><h2>Site identity</h2></div>
                <div class="panel__body" style="display:grid;gap:1rem">
                  <div class="form-row">
                    <div class="field">
                      <label for="owner_en">Owner name (English)</label>
                      <input class="input" id="owner_en" data-setting-key="site.owner_en" type="text">
                    </div>
                    <div class="field">
                      <label for="owner_ar">Owner name (Arabic)</label>
                      <input class="input" id="owner_ar" data-setting-key="site.owner_ar" type="text" dir="rtl">
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="field">
                      <label for="email">Public email</label>
                      <input class="input" id="email" data-setting-key="site.email" type="email">
                      <p class="field__hint">Shown in the footer and on the contact page.</p>
                    </div>
                    <div class="field">
                      <label for="github">GitHub profile URL</label>
                      <input class="input" id="github" data-setting-key="site.github" type="url">
                    </div>
                  </div>
                  <div class="field">
                    <label for="domain">Canonical domain</label>
                    <input class="input" id="domain" data-setting-key="site.domain" type="url">
                    <p class="field__hint">Used to build canonical URLs and sitemap entries.</p>
                  </div>
                </div>
              </section>

              <section class="panel">
                <div class="panel__head">
                  <h2>SEO defaults</h2>
                  <a class="arrow-link" href="/sitemap.xml" target="_blank" style="font-size:var(--fs-200)">Open sitemap.xml</a>
                </div>
                <div class="panel__body" style="display:grid;gap:1rem">
                  <div class="field">
                    <label for="title_en">Default title (English)</label>
                    <input class="input" id="title_en" data-setting-key="seo.default_title_en" type="text" maxlength="70">
                    <p class="field__hint">Per-page titles override this. Aim for under 60 characters.</p>
                  </div>
                  <div class="field">
                    <label for="title_ar">Default title (Arabic)</label>
                    <input class="input" id="title_ar" data-setting-key="seo.default_title_ar" type="text" maxlength="70" dir="rtl">
                  </div>
                  <div class="field">
                    <label for="desc_en">Default description (English)</label>
                    <textarea class="textarea" id="desc_en" data-setting-key="seo.default_description_en" rows="3" maxlength="180"></textarea>
                  </div>
                  <div class="field">
                    <label for="desc_ar">Default description (Arabic)</label>
                    <textarea class="textarea" id="desc_ar" data-setting-key="seo.default_description_ar" rows="3" maxlength="180" dir="rtl"></textarea>
                  </div>
                  <div class="notice">
                    <div>Structured data (<code>Person</code>, <code>WebSite</code>, <code>BlogPosting</code>),
                      <code>hreflang</code> pairs and canonical URLs are generated per page and do not need
                      manual entry. Only copy lives here.</div>
                  </div>
                </div>
              </section>

              <section class="panel" id="adsense">
                <div class="panel__head"><h2>Advertising</h2></div>
                <div class="panel__body" style="display:grid;gap:1rem">
                  <label class="cluster" style="gap:.6rem;cursor:pointer">
                    <input type="checkbox" data-setting-key="adsense.enabled" style="width:16px;height:16px;accent-color:var(--violet)">
                    <span>Enable Google AdSense</span>
                  </label>
                  <div class="field">
                    <label for="publisher">Publisher ID</label>
                    <input class="input" id="publisher" data-setting-key="adsense.publisher_id"
                           type="text" placeholder="ca-pub-XXXXXXXXXXXXXXXX" spellcheck="false">
                    <p class="field__hint">
                      Only enter the ID Google issued after approval. A malformed value or a
                      placeholder will keep AdSense disabled — the site never loads an unapproved
                      ad script.
                    </p>
                  </div>
                  <div class="field">
                    <label for="slot">Default ad slot ID (optional)</label>
                    <input class="input" id="slot" data-setting-key="adsense.slot_article" type="text"
                           placeholder="1234567890" spellcheck="false">
                  </div>
                  <label class="cluster" style="gap:.6rem;cursor:pointer">
                    <input type="checkbox" data-setting-key="adsense.auto_ads" style="width:16px;height:16px;accent-color:var(--violet)">
                    <span>Allow Google auto ads (requires approved account)</span>
                  </label>
                  <div class="notice notice--warn">
                    <div>This site is <strong>not</strong> claimed to be approved by Google. Direct
                      sponsorships work without any approval and are managed under Advertisements.</div>
                  </div>
                </div>
              </section>

            </div>

            <aside class="editor-side">
              <section class="panel">
                <div class="panel__head"><h2>Save</h2></div>
                <div class="panel__body" style="display:grid;gap:.75rem">
                  <button class="btn btn--primary btn--block" type="submit">Save settings</button>
                  <p class="form-status" data-form-status role="status" hidden></p>
                  <p class="tiny faint" style="margin:0">
                    Settings are stored as JSON rows in <code>site_settings</code>. Changing them
                    takes effect on the next page load — no redeploy needed.
                  </p>
                </div>
              </section>

              <section class="panel">
                <div class="panel__head"><h2>Status</h2></div>
                <div class="panel__body">
                  <dl class="fact-list" style="margin:0">
                    <li><span>Database</span><span data-db-state>checking…</span></li>
                    <li><span>Admin role</span><span data-role-state>—</span></li>
                    <li><span>Storage buckets</span><span>article-covers, project-images, ad-creatives</span></li>
                  </dl>
                </div>
              </section>
            </aside>
          </div>
        </form>
    """,
    extra_scripts=["/assets/js/admin-settings.js"])


def main():
    print("Generating admin pages…")
    write("admin/login.html", LOGIN)
    # Directory index so both /admin/login and /admin/login/ resolve on any host
    # (Netlify additionally has a redirect for the extensionless form).
    write("admin/login/index.html", LOGIN)
    for key, title in PAGES:
        if key == "overview":
            html = OVERVIEW
        elif key == "articles":
            html = ARTICLES
        elif key == "projects":
            html = PROJECTS
        elif key == "advertisements":
            html = ADS
        elif key == "categories":
            html = TAXONOMY
        elif key == "messages":
            html = MESSAGES
        elif key == "settings":
            html = SETTINGS
        else:
            continue
        write(f"admin/{key}.html" if key != "overview" else "admin/index.html", html)

    # Pretty URL for the login page: /admin/login/ serves login.html
    write("admin/article-editor.html", EDITOR)
    print("Done.")


if __name__ == "__main__":
    main()
