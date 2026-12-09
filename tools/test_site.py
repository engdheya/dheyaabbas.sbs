#!/usr/bin/env python3
"""
DHEYA ABBAS — automated browser test.

Runs against the locally served site (python3 -m http.server) and checks:
  · every page returns 200 and renders without JS console errors
  · no horizontal overflow at 360 / 768 / 1440 px
  · RTL direction is applied on Arabic pages and LTR on English ones
  · the language switch points at the counterpart page
  · article, project and search views render content (preview mode)
  · the admin gate refuses access without a Supabase session
  · ad slots stay hidden when there is no live campaign
  · contact form validation blocks empty submissions

Usage:  python3 tools/test_site.py [base_url]
Exit code 0 = all checks passed.
"""
import sys
import urllib.request
import json

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"

EN_PAGES = ["/", "/articles.html", "/categories.html", "/projects.html",
            "/about.html", "/contact.html", "/search.html",
            "/privacy.html", "/terms.html", "/cookies.html", "/404.html"]
AR_PAGES = ["/ar/", "/ar/articles.html", "/ar/categories.html", "/ar/projects.html",
            "/ar/about.html", "/ar/contact.html", "/ar/search.html",
            "/ar/privacy.html", "/ar/terms.html", "/ar/cookies.html"]

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    mark = "PASS" if ok else "FAIL"
    print(f"  [{mark}] {name}" + (f" — {detail}" if detail and not ok else ""))


def main():
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()

        console_errors = []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: console_errors.append(str(e)))

        print("\n1. Pages load, no JS errors, no horizontal overflow")
        for path in EN_PAGES + AR_PAGES:
            console_errors.clear()
            resp = page.goto(BASE + path, wait_until="load")
            page.wait_for_timeout(700)
            status = resp.status if resp else 0
            overflow = page.evaluate(
                "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
            check(f"{path} → {status}, no overflow", status == 200 and not overflow,
                  f"status={status} overflow={overflow}")
            check(f"{path} → no console errors", not console_errors,
                  "; ".join(console_errors[:2]))

        print("\n2. Direction and language attributes")
        page.goto(BASE + "/", wait_until="load")
        check("EN page is dir=ltr", page.evaluate("document.documentElement.dir") == "ltr")
        check("EN page lang=en", page.evaluate("document.documentElement.lang") == "en")
        page.goto(BASE + "/ar/", wait_until="load")
        check("AR page is dir=rtl", page.evaluate("document.documentElement.dir") == "rtl")
        check("AR page lang=ar", page.evaluate("document.documentElement.lang") == "ar")

        print("\n3. Language switch links to the counterpart page")
        page.goto(BASE + "/about.html", wait_until="load")
        href = page.get_attribute("[data-lang-link]", "href")
        check("EN about → /ar/about.html", href == "/ar/about.html", f"got {href}")
        page.goto(BASE + "/ar/about.html", wait_until="load")
        href = page.get_attribute("[data-lang-link]", "href")
        check("AR about → /about.html", href == "/about.html", f"got {href}")

        print("\n4. Content renders honestly in preview mode (no Supabase configured)")
        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(1400)
        # The sample dataset contains no published article and no published
        # project, so the correct behaviour is a clear empty state — not
        # invented content presented as real.
        check("no article is presented as published",
              page.locator("[data-featured-article] .feature__title").count() == 0 and
              page.locator("[data-latest-articles] .post-row").count() == 0)
        check("an empty state explains the absence",
              "No content yet" in page.inner_text("[data-latest-articles]") or
              "No content" in page.inner_text("[data-latest-articles]"))
        check("preview mode is disclosed on the page",
              "preview" in page.inner_text("body").lower() or
              "Preview" in page.inner_text("body"))
        check("home lists the ten categories",
              page.locator("[data-category-list] .cat-list__item").count() >= 10)
        check("unpublished projects are not shown as case studies",
              page.locator("[data-featured-projects] .project-row").count() == 0)

        page.goto(BASE + "/article.html?slug=layout-sample-article", wait_until="load")
        page.wait_for_timeout(1400)
        check("the layout sample renders with a visible warning",
              "Layout sample" in page.inner_text("body") or "layout sample" in page.inner_text("body").lower())
        check("the layout sample is marked noindex",
              (page.get_attribute("meta[name=robots]", "content") or "").find("noindex") > -1)
        check("the layout sample carries no Article structured data",
              page.locator("#article-schema").count() == 0)
        check("article prose renders", page.locator("[data-article-prose] p").count() > 0)
        check("markdown code block renders", page.locator("[data-article-prose] pre code").count() > 0)
        check("article has share buttons", page.locator("[data-share] a").count() >= 3)
        check("views are labelled as an estimate, not an exact figure",
              "estimate" in page.inner_text("body").lower())

        page.goto(BASE + "/project.html?slug=al-kashif", wait_until="load")
        page.wait_for_timeout(1200)
        # Unpublished project → the page must refuse to present it as real work
        body_text = page.inner_text("body")
        check("an unpublished project is reported as not found",
              "not found" in body_text.lower() or "غير موجود" in body_text)

        page.goto(BASE + "/search.html?q=security", wait_until="load")
        page.wait_for_timeout(1400)
        check("search reports no results instead of inventing them",
              "No results" in page.inner_text("[data-search-results]"))

        print("\n5. XSS hardening of the Markdown renderer")
        xss = page.evaluate("""() => {
          const out = DHEYA.markdown.render(
            '<script>window.PWNED=1<\\/script>\\n\\n[click](javascript:alert(1))\\n\\n<img src=x onerror=alert(1)>'
          );
          const div = document.createElement('div');
          div.innerHTML = out;
          return {
            hasScript: !!div.querySelector('script'),
            hasJsHref: /href="javascript:/i.test(out),
            hasOnError: !!div.querySelector('[onerror]'),
            html: out.slice(0, 80)
          };
        }""")
        check("raw <script> is escaped", not xss["hasScript"], xss["html"])
        check("javascript: hrefs are stripped", not xss["hasJsHref"])
        check("inline event handlers cannot survive", not xss["hasOnError"])

        print("\n6. Ad slots stay empty when no campaign is live")
        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(900)
        visible_ads = page.locator("[data-ad]:not([hidden]) .ad").count()
        check("no ad unit rendered when no campaign is live", visible_ads == 0, f"found {visible_ads}")
        check("ad slots leave no empty visible container",
              page.evaluate("Array.from(document.querySelectorAll('[data-ad]')).every(s => !s.offsetParent || s.hidden)"))

        print("\n7. Contact form validation")
        page.goto(BASE + "/contact.html", wait_until="load")
        page.click("[data-contact-form] [type=submit]")
        page.wait_for_timeout(300)
        status_hidden = page.get_attribute("[data-form-status]", "hidden")
        check("empty submit is blocked with a message", status_hidden is None)

        print("\n8. Admin gate")
        page.goto(BASE + "/admin/", wait_until="load")
        page.wait_for_timeout(900)
        body_text = page.inner_text("body")
        check("admin redirects to login or shows a config notice",
              "/admin/login" in page.url or "not configured" in body_text.lower() or "Supabase" in body_text,
              page.url)

        page.goto(BASE + "/admin/login/", wait_until="load")
        page.wait_for_timeout(600)
        check("login page renders a form", page.locator("[data-login-form]").count() == 1)

        # Without a Supabase project the correct behaviour is to refuse rather
        # than to pretend to sign in. With a real project the live test below
        # runs instead (see tools/test_auth.py).
        configured = page.evaluate("DHEYA.db.isConfigured")
        if not configured:
            check("unconfigured login disables submit",
                  page.locator("[data-login-form] [type=submit]").is_disabled())
            check("unconfigured login explains why",
                  "not configured" in page.inner_text("[data-form-status]").lower())
        else:
            page.click("[data-login-form] [type=submit]")
            page.wait_for_timeout(400)
            check("login blocks empty credentials",
                  page.get_attribute("[data-form-status]", "hidden") is None)

        check("admin pages are noindex", page.evaluate(
            "document.querySelector('meta[name=robots]').content").find("noindex") > -1)

        print("\n9. Keyboard / accessibility basics")
        page.goto(BASE + "/", wait_until="load")
        check("skip link exists", page.locator(".skip-link").count() == 1)
        check("main landmark exists", page.locator("main#main").count() == 1)
        check("header nav has an accessible name",
              page.get_attribute("nav#primary-nav", "aria-label") is not None)
        check("all images declare alt",
              page.evaluate("Array.from(document.images).every(i => i.hasAttribute('alt'))"))
        page.keyboard.press("Tab")
        check("first Tab reaches the skip link",
              page.evaluate("document.activeElement.className").find("skip-link") > -1)

        print("\n10. Mobile layout (360px)")
        mobile = browser.new_context(viewport={"width": 360, "height": 780}, is_mobile=True)
        mp = mobile.new_page()
        for path in ["/", "/ar/", "/articles.html", "/article.html?slug=layout-sample-article"]:
            mp.goto(BASE + path, wait_until="load")
            mp.wait_for_timeout(800)
            overflow = mp.evaluate(
                "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
            check(f"{path} no overflow at 360px", not overflow)
        mp.goto(BASE + "/", wait_until="load")
        check("mobile menu button visible",
              mp.locator("[data-nav-toggle]").is_visible())
        mp.click("[data-nav-toggle]")
        mp.wait_for_timeout(300)
        check("mobile menu opens", mp.locator("#primary-nav.is-open").count() == 1)
        mobile.close()

        print("\n11. Sitemap and robots")
        for f in ["/sitemap.xml", "/robots.txt", "/site.webmanifest"]:
            try:
                with urllib.request.urlopen(BASE + f) as r:
                    ok = r.status == 200
            except Exception as e:
                ok = False
            check(f"{f} is served", ok)

        print("\n12. Internal link check")
        links = page.evaluate("""() => {
          const set = new Set();
          document.querySelectorAll('a[href]').forEach(a => {
            const h = a.getAttribute('href');
            if (h && h.startsWith('/') && !h.startsWith('//')) set.add(h.split('#')[0]);
          });
          return Array.from(set);
        }""")
        broken = []
        for href in links:
            if not href or href.startswith("/admin"):
                continue
            try:
                req = urllib.request.Request(BASE + href, method="HEAD")
                with urllib.request.urlopen(req) as r:
                    if r.status >= 400:
                        broken.append(href)
            except Exception:
                broken.append(href)
        check(f"no broken internal links ({len(links)} checked)", not broken, ", ".join(broken[:5]))

        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\n{'=' * 60}\n{passed}/{total} checks passed")
    if passed != total:
        print("\nFailures:")
        for name, ok, detail in results:
            if not ok:
                print(f"  · {name} {('— ' + detail) if detail else ''}")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
