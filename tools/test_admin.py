#!/usr/bin/env python3
"""
DHEYA ABBAS — admin UI test (no Supabase project required).

Injects tools/mock-supabase.js before the admin modules load, then drives the
real admin interface in a browser: dashboard counts, article create/edit/
publish/delete, project modal, advertisement lifecycle, taxonomy, messages and
settings — including the AdSense validation rule.

This proves the interface wiring; it does NOT replace tools/test_auth.py, which
verifies the real RLS policies against a live Supabase project.

Usage:  python3 tools/test_admin.py [base_url]
"""
import os
import sys
import urllib.request
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
# Resolve the mock relative to this file, so the suite runs from any directory.
HERE = os.path.dirname(os.path.abspath(__file__))
MOCK = open(os.path.join(HERE, "mock-supabase.js"), encoding="utf-8").read()

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail and not ok else ""))


def open_admin(ctx, path):
    """
    The mock must load *after* assets/js/supabase.js (which builds the real
    client) and *before* the admin modules, so the data layer is intercepted
    by appending the mock to the supabase.js response.
    """
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    def handle(route):
        real = urllib.request.urlopen(BASE + "/assets/js/supabase.js").read().decode()
        route.fulfill(status=200, content_type="application/javascript",
                      body=real + "\n;\n" + MOCK)

    page.route("**/assets/js/supabase.js", handle)
    page.goto(BASE + path, wait_until="load")
    page.wait_for_timeout(1400)
    return page, errors


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000})

        print("\n1. Dashboard")
        page, errors = open_admin(ctx, "/admin/")
        vals = page.eval_on_selector_all(".stat__value", "els => els.map(e => e.textContent.trim())")
        check("six stat cards render", len(vals) == 6, str(vals))
        check("counts are numbers, never invented",
              all(v.isdigit() or v == "—" for v in vals), str(vals))
        check("project count reflects the database",
              page.eval_on_selector_all("[data-stat]", "els => els.map(e => e.dataset.stat + '=' + e.textContent.trim())").index("projects=0") > -1)
        check("recent articles table rendered",
              "Seeded article" in page.inner_text("[data-recent-articles]"))
        check("reading-activity figure is a number",
              page.evaluate("() => { const e=document.querySelector('[data-stat=\"views\"]'); return /^[0-9,]+$/.test(e.textContent.trim()); }"))
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n2. Article list")
        page, errors = open_admin(ctx, "/admin/articles.html")
        check("seeded article listed", "Seeded article" in page.inner_text("[data-articles-table]"))
        page.fill("[data-filter-search]", "zzz-no-match")
        page.wait_for_timeout(300)
        check("search filter narrows the table",
              "No articles match" in page.inner_text("[data-articles-table]"))
        page.fill("[data-filter-search]", "")
        page.wait_for_timeout(300)
        page.click("[data-publish]")
        page.wait_for_timeout(600)
        published = page.evaluate("window.__MOCK_DB__.articles[0].status")
        check("publish button sets status=published", published == "published", published)
        page.click("[data-unpublish]")
        page.wait_for_timeout(600)
        check("unpublish button sets status=draft",
              page.evaluate("window.__MOCK_DB__.articles[0].status") == "draft")
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n3. Article editor — create, validate, save, tag")
        page, errors = open_admin(ctx, "/admin/article-editor.html")
        page.click("[data-save]")
        page.wait_for_timeout(400)
        check("validation blocks an empty article",
              "required" in page.inner_text("[data-form-status]").lower())

        page.fill('[data-title="en"]', "Testing the editor")
        page.click('[data-lang-tab="ar"]')          # the Arabic pane must be open to edit it
        page.wait_for_timeout(200)
        page.fill('[data-title="ar"]', "اختبار المحرر")
        page.click('[data-lang-tab="en"]')
        page.wait_for_timeout(200)
        page.fill('[data-excerpt="en"]', "A short summary.")
        page.fill('[data-content="en"]', "## Heading\n\nSome **bold** text and `code`.")
        page.select_option("#status", "published")
        page.fill("#published_at", "2026-01-01T10:00")
        page.fill("[data-tags]", "architecture, security")
        page.wait_for_timeout(200)
        check("slug auto-generated from the title",
              page.input_value("#slug") == "testing-the-editor", page.input_value("#slug"))
        check("word count updates", "7" in page.inner_text("[data-wordcount]"),
              page.inner_text("[data-wordcount]"))

        page.click("[data-toggle-preview]")
        page.wait_for_timeout(400)
        check("markdown preview renders a heading",
              page.locator("[data-preview] h3, [data-preview] h2").count() == 1)
        check("markdown preview renders bold",
              page.locator("[data-preview] strong").count() == 1)

        page.click("[data-save]")
        page.wait_for_timeout(900)
        saved = page.evaluate("""() => {
          const a = window.__MOCK_DB__.articles.filter(x => x.slug === 'testing-the-editor')[0];
          return a ? {status: a.status, featured: a.is_featured, tags: window.__MOCK_DB__.tags.length,
                      linked: window.__MOCK_DB__.article_tags.length} : null;
        }""")
        check("article saved with the chosen status", saved and saved["status"] == "published", str(saved))
        check("tags created and linked", saved and saved["tags"] == 2 and saved["linked"] == 2, str(saved))
        check("editor reports success", "saved" in page.inner_text("[data-form-status]").lower(),
              page.inner_text("[data-form-status]"))
        page.click('[data-lang-tab="ar"]')
        page.wait_for_timeout(250)
        check("arabic tab switches panes",
              page.is_visible('[data-lang-pane="ar"]') and not page.is_visible('[data-lang-pane="en"]'))
        page.click('[data-lang-tab="en"]')
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n3b. Example-row guard")

        page, errors = open_admin(ctx, "/admin/articles.html")
        # The seeded example article must be visibly flagged in the list.
        check("example rows are labelled in the list",
              "example" in page.inner_text("[data-articles-table]").lower())

        # Its Publish button is disabled: the database CHECK would refuse it, and
        # the UI must not offer an action that cannot succeed.
        check("an example row cannot be published from the list",
              page.locator('[data-publish]:not([disabled])').count() == 1)

        # Opening it shows the warning banner and the checked flag.
        page.click('a[href="/admin/article-editor.html?id=a-example"]')
        page.wait_for_timeout(1100)
        check("the editor shows the example notice",
              page.locator("[data-example-notice]").is_visible())
        check("the example flag is checked in the editor",
              page.is_checked("#is_starter_example"))
        check("no console errors", not errors, "; ".join(errors[:3]))

        # Clearing the flag hides the notice and re-enables publishing.
        page.uncheck("#is_starter_example")
        page.wait_for_timeout(200)
        check("clearing the flag hides the notice",
              not page.locator("[data-example-notice]").is_visible())

        # Saving with the flag still set and status=published must be refused.
        page.check("#is_starter_example")
        page.select_option("#status", "published")
        page.fill("#published_at", "2025-01-01T00:00")
        page.click("[data-save]")
        page.wait_for_timeout(600)
        # Validation failures are reported inline in [data-form-status], not as
        # a toast — assert on the surface the user actually sees.
        inline = page.inner_text("[data-form-status]") if page.locator("[data-form-status]").count() else ""
        check("publishing an example row is refused in the editor",
              "example" in inline.lower(), inline or "no message shown")
        check("nothing was written for the refused save",
              page.evaluate("window.__MOCK_DB__.articles.filter(a => a.slug === 'example-row')[0].status") == "draft")
        check("no success toast is raised for a refused save",
              page.locator(".toast").count() == 0,
              page.inner_text(".toast") if page.locator(".toast").count() else "")

        # And the honest path works: clearing the flag lets the same article publish.
        page.uncheck("#is_starter_example")
        page.click("[data-save]")
        page.wait_for_timeout(900)
        check("once the flag is cleared the article can be saved as published",
              page.evaluate("window.__MOCK_DB__.articles.filter(a => a.slug === 'example-row')[0].status") == "published")
        check("a success toast is raised",
              page.locator(".toast").count() > 0 and
              "saved" in page.inner_text(".toast").lower())

        print("\n4. Projects")
        page, errors = open_admin(ctx, "/admin/projects.html")
        page.click("[data-new-project]")
        page.wait_for_timeout(400)
        check("project modal opens", page.locator("[data-project-form]").count() == 1)
        page.fill("#p-name", "Mock Project")
        page.fill("#p-tagline-en", "Created by the test suite")
        page.fill("#p-tech", "HTML, CSS")
        page.fill("#p-features-en", "First feature\nSecond feature")
        page.wait_for_timeout(150)
        check("project slug auto-generated", page.input_value("#p-slug") == "mock-project")
        page.click("[data-save]")
        page.wait_for_timeout(800)
        check("project saved",
              page.evaluate("window.__MOCK_DB__.projects.length") == 1)
        check("project listed", "Mock Project" in page.inner_text("[data-projects-table]"))
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n5. Advertisements")
        page, errors = open_admin(ctx, "/admin/advertisements.html")
        check("seeded ad listed", "Seeded ad" in page.inner_text("[data-ads-table]"))
        page.click("[data-new-ad]")
        page.wait_for_timeout(400)
        page.fill("#a-advertiser", "Test Brand")
        page.fill("#a-title", "Test campaign")
        page.fill("#a-url", "https://example.com/landing")
        page.select_option("#a-placement", "article_inline")
        page.select_option("#a-language", "ar")
        page.wait_for_timeout(500)
        check("ad preview renders a Sponsored label",
              page.locator("[data-ad-preview] .ad__label").count() == 1,
              page.inner_text("[data-ad-preview]")[:80])

        page.fill("#a-end", "2020-01-01T00:00")   # before the start date
        page.click("[data-save]")                  # validation runs on save
        page.wait_for_timeout(700)
        check("end date before start date is rejected",
              page.locator(".toast").count() > 0 and
              "after the start" in page.inner_text(".toast"),
              page.inner_text(".toast") if page.locator(".toast").count() else "no toast shown")
        check("the invalid advertisement was not written",
              page.evaluate("window.__MOCK_DB__.advertisements.length") == 1)

        page.fill("#a-end", "2027-01-01T00:00")
        page.click("[data-save]")
        page.wait_for_timeout(800)
        ads = page.evaluate("window.__MOCK_DB__.advertisements.length")
        check("advertisement saved", ads == 2, str(ads))
        check("new ad is inactive until activated",
              page.evaluate("window.__MOCK_DB__.advertisements[1].is_active") is False)

        created_ad = page.evaluate("""() => {
          const ad = window.__MOCK_DB__.advertisements.filter(a => a.title === 'Test campaign')[0];
          return ad ? ad.id : null;
        }""")
        check("created ad present", bool(created_ad))
        page.click('[data-toggle="' + created_ad + '"]')
        page.wait_for_timeout(800)
        check("activate toggles is_active",
              page.evaluate("""(id) => window.__MOCK_DB__.advertisements
                  .filter(a => a.id === id)[0].is_active""", created_ad) is True)
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n6. Categories and tags")
        page, errors = open_admin(ctx, "/admin/categories.html")
        check("categories listed", "Software Engineering" in page.inner_text("[data-categories-table]"))
        page.click("[data-new-category]")
        page.wait_for_timeout(300)
        page.fill("#c-en", "Testing")
        page.fill("#c-ar", "اختبار")
        page.fill("#c-order", "55")
        page.wait_for_timeout(150)
        check("category slug auto-generated", page.input_value("#c-slug") == "testing")
        page.click("[data-save]")
        page.wait_for_timeout(700)
        check("category created", page.evaluate("window.__MOCK_DB__.categories.length") == 3)
        check("tags table renders", page.locator("[data-tags-table] table").count() == 1)
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n7. Messages")
        page, errors = open_admin(ctx, "/admin/messages.html")
        check("seeded message listed", "Test Sender" in page.inner_text("[data-messages-table]"))
        page.click("[data-view]")
        page.wait_for_timeout(600)
        check("message opens in a modal", "A seeded message body." in page.inner_text(".modal"))
        check("reply-by-email link present",
              page.locator('.modal a[href^="mailto:"]').count() == 1)
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n8. Settings and AdSense validation")
        page, errors = open_admin(ctx, "/admin/settings.html")
        check("settings form rendered", page.locator("[data-setting-key]").count() >= 10)
        page.uncheck("[data-setting-key='adsense.enabled']") if page.is_checked("[data-setting-key='adsense.enabled']") else None
        page.check("[data-setting-key='adsense.enabled']")
        page.fill("#publisher", "ca-pub-0000")
        page.click("[data-settings-form] [type=submit]")
        page.wait_for_timeout(600)
        msg = page.inner_text("[data-form-status]")
        check("an invalid AdSense publisher id is refused", "publisher ID" in msg, msg)
        check("nothing was written for the refused save",
              page.evaluate("window.__MOCK_DB__.site_settings.length") == 0)

        page.fill("#publisher", "ca-pub-1234567890123456")
        page.click("[data-settings-form] [type=submit]")
        page.wait_for_timeout(800)
        saved_ads = page.evaluate("""() => {
          const row = window.__MOCK_DB__.site_settings.filter(s => s.key === 'adsense')[0];
          return row ? row.value : null;
        }""")
        check("a valid AdSense id is stored", saved_ads and saved_ads["publisher_id"] == "ca-pub-1234567890123456",
              str(saved_ads))
        check("no console errors", not errors, "; ".join(errors[:3]))
        page.close()

        print("\n8b. Verified-role gate")

        # A session that looks like an admin locally but is NOT an admin in the
        # database must be refused. The database is the authority, not the
        # browser's copy of the session object.
        # Set the flag on the context so it survives navigation (add_init_script
        # runs before any page script on every page in this context).
        ctx.add_init_script("window.__MOCK_SERVER_ADMIN__ = false")
        page, errors = open_admin(ctx, "/admin/articles.html")
        page.wait_for_timeout(400)
        body = page.inner_text("body").lower()
        check("the database role check blocks a locally-forged admin session",
              "does not have administrator access" in body,
              body[:160])
        check("the editor is not usable in that state",
              page.locator("[data-save]").count() == 0)
        page.close()
        ctx.add_init_script("window.__MOCK_SERVER_ADMIN__ = true")

        print("\n9. Mobile admin layout (390px)")
        mobile = browser.new_context(viewport={"width": 390, "height": 844})
        page, errors = open_admin(mobile, "/admin/articles.html")
        overflow = page.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
        check("admin list has no horizontal overflow at 390px", not overflow)
        check("menu toggle visible on mobile", page.is_visible("[data-admin-menu]"))
        page.click("[data-admin-menu]")
        page.wait_for_timeout(300)
        check("sidebar opens", page.locator(".admin-sidebar.is-open").count() == 1)
        mobile.close()

        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\n{'=' * 60}\n{passed}/{total} admin checks passed")
    for name, ok, detail in results:
        if not ok:
            print(f"  · FAILED: {name} {('— ' + detail) if detail else ''}")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
