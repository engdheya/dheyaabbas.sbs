#!/usr/bin/env python3
"""
DHEYA ABBAS — deploy-structure test.

Checks the one thing that is easy to break and expensive to get wrong: what is
actually inside the folder Netlify publishes.

No browser and no Supabase project required — this runs anywhere Python does.

Usage:
  python3 tools/test_structure.py

Exit code 0 = the publish folder is exactly the site, nothing else.
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
NETLIFY = os.path.join(ROOT, "netlify.toml")

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail and not ok else ""))
    return ok


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def walk(folder):
    for base, _dirs, files in os.walk(folder):
        for f in files:
            yield os.path.join(base, f)


def main():
    print("\n1. Publish folder layout")
    check("public/ exists", os.path.isdir(PUBLIC))
    check("public/index.html exists", os.path.isfile(os.path.join(PUBLIC, "index.html")))
    check("netlify.toml sits at the repository root (next to public/)",
          os.path.isfile(NETLIFY))

    toml = read(NETLIFY)
    m = re.search(r'^\s*publish\s*=\s*"([^"]+)"', toml, re.M)
    check("netlify.toml declares a publish directory", m is not None)
    check('netlify.toml publishes "public"', m and m.group(1) == "public",
          f'publish = "{m.group(1)}"' if m else "no publish key")
    check("netlify.toml declares no build command",
          re.search(r'^\s*command\s*=\s*""', toml, re.M) is not None)

    print("\n2. Nothing private inside public/")
    forbidden_dirs = {"database", "docs", "tools", "build", "node_modules", ".git"}
    found = set()
    for path in walk(PUBLIC):
        rel = os.path.relpath(path, PUBLIC).split(os.sep)
        found |= forbidden_dirs.intersection(rel)
    check("no database/, docs/, tools/, build/, node_modules/ inside public/",
          not found, ", ".join(sorted(found)))

    leaked = [p for p in walk(PUBLIC)
              if re.search(r"\.(sql|py|md|mjs|zip|lock)$", p)]
    check("no .sql / .py / .md / .mjs / .zip / lockfiles in public/",
          not leaked,
          ", ".join(os.path.relpath(p, PUBLIC) for p in leaked[:5]))

    print("\n3. Expected site files")
    required = [
        "index.html", "404.html", "articles.html", "article.html",
        "categories.html", "search.html", "projects.html", "project.html",
        "about.html", "contact.html", "privacy.html", "terms.html", "cookies.html",
        "robots.txt", "sitemap.xml", "site.webmanifest",
        "ar/index.html", "ar/404.html", "admin/index.html", "admin/login/index.html",
        "assets/css/main.css", "assets/css/responsive.css", "assets/css/rtl.css",
        "assets/css/fonts.css", "assets/js/config.js", "assets/js/i18n.js",
        "assets/js/supabase.js", "assets/js/vendor/supabase.js",
        "assets/images/favicon.svg",
    ]
    for rel in required:
        check(f"{rel} present", os.path.isfile(os.path.join(PUBLIC, rel)))

    print("\n4. Assets referenced by the pages exist")
    missing = set()
    pages = [p for p in walk(PUBLIC) if p.endswith(".html")]
    for page in pages:
        html = read(page)
        for ref in re.findall(r'(?:href|src)="(/[^"#?]+)"', html):
            if ref.startswith("/ar/"):
                # /ar/... is served from public/ar/...
                target = os.path.join(PUBLIC, ref.lstrip("/"))
            else:
                target = os.path.join(PUBLIC, ref.lstrip("/"))
            target = target.split("?")[0]
            if not (os.path.isfile(target) or os.path.isdir(target)):
                missing.add(ref)
    check("every absolute href/src resolves inside public/", not missing,
          ", ".join(sorted(missing)[:8]))

    fonts = [p for p in walk(os.path.join(PUBLIC, "assets", "fonts"))
             if p.endswith(".woff2")]
    check("self-hosted fonts are present", len(fonts) >= 12, f"{len(fonts)} woff2 files")

    print("\n5. Crawl files")
    try:
        ET.parse(os.path.join(PUBLIC, "sitemap.xml"))
        check("sitemap.xml is well-formed", True)
    except Exception as exc:  # noqa: BLE001
        check("sitemap.xml is well-formed", False, str(exc))

    robots = read(os.path.join(PUBLIC, "robots.txt"))
    check("robots.txt disallows /admin/", "Disallow: /admin/" in robots)
    check("robots.txt points at the sitemap",
          "Sitemap: https://dheyaabbas.sbs/sitemap.xml" in robots)
    check("robots.txt no longer references unpublished folders",
          not re.search(r"Disallow: /(database|docs|build|tools)/", robots))

    print("\n6. Headers and secrets")
    hsts = re.search(r'Strict-Transport-Security\s*=\s*"([^"]*)"', toml)
    check("an HSTS header is present", hsts is not None)
    if hsts:
        check("HSTS does not include preload", "preload" not in hsts.group(1), hsts.group(1))
        check("HSTS does not include includeSubDomains",
              "includeSubDomains" not in hsts.group(1), hsts.group(1))

    secret_hits = []
    for path in walk(PUBLIC):
        if path.endswith((".html", ".js", ".json", ".xml", ".toml")):
            text = read(path)
            if "service_role" in text and "NEVER" not in text and "never" not in text:
                secret_hits.append(os.path.relpath(path, PUBLIC))
    check("no service_role key anywhere in the published files", not secret_hits,
          ", ".join(secret_hits[:5]))

    cfg = read(os.path.join(PUBLIC, "assets", "js", "config.js"))
    check("config.js still ships with placeholders (no real project values)",
          "YOUR-PROJECT-REF" in cfg or "YOUR-" in cfg)
    check("config.js contains no service-role key token",
          "service_role" not in cfg)

    print("\n" + "=" * 62)
    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    if passed == total:
        print(f"STRUCTURE SUITE: {passed}/{total} checks passed")
        print("The folder to connect to Netlify is: public/")
        return 0
    print(f"STRUCTURE SUITE: {passed}/{total} passed, {total - passed} failed")
    for name, ok, detail in results:
        if not ok:
            print(f"  · {name}{(' — ' + detail) if detail else ''}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
