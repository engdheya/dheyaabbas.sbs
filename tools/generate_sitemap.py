#!/usr/bin/env python3
"""
DHEYA ABBAS — sitemap generator.

Reads published articles and published projects from Supabase with the public
anon key (RLS returns only what a visitor may see) and rewrites public/sitemap.xml,
adding the dynamic ?slug= URLs with their hreflang pairs.

Usage:
  python3 tools/generate_sitemap.py --url https://xxxx.supabase.co --anon "eyJ…"
  python3 tools/generate_sitemap.py --url … --anon … --base https://dheyaabbas.sbs

Without credentials it writes the static page list only.
"""
import argparse
from datetime import datetime, timezone
import os
import sys
import urllib.parse
import urllib.request
import json
import re

# Pages that must always be discoverable, even with no content yet.
HERE = os.path.dirname(os.path.abspath(__file__))

STATIC_PAIRS = [
    ("/", "/ar/", "1.0", "weekly"),
    ("/articles.html", "/ar/articles.html", "0.9", "weekly"),
    ("/projects.html", "/ar/projects.html", "0.8", "monthly"),
    ("/categories.html", "/ar/categories.html", "0.7", "monthly"),
    ("/search.html", "/ar/search.html", "0.4", "yearly"),
    ("/about.html", "/ar/about.html", "0.7", "yearly"),
    ("/contact.html", "/ar/contact.html", "0.6", "yearly"),
    ("/privacy.html", "/ar/privacy.html", "0.3", "yearly"),
    ("/terms.html", "/ar/terms.html", "0.3", "yearly"),
    ("/cookies.html", "/ar/cookies.html", "0.3", "yearly"),
]


def article_pair(slug):
    return (f"/article.html?slug={urllib.parse.quote(slug)}",
            f"/ar/article.html?slug={urllib.parse.quote(slug)}")


def project_pair(slug):
    return (f"/project.html?slug={urllib.parse.quote(slug)}",
            f"/ar/project.html?slug={urllib.parse.quote(slug)}")


def fetch(url, key, path, params):
    q = urllib.parse.urlencode(params)
    req = urllib.request.Request(
        f"{url.rstrip('/')}/rest/v1/{path}?{q}",
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def entry(loc, alternates, priority, changefreq, lastmod=None):
    lines = ["  <url>", f"    <loc>{loc}</loc>"]
    for code, href in alternates:
        lines.append(f'    <xhtml:link rel="alternate" hreflang="{code}" href="{href}"/>')
    if lastmod:
        lines.append(f"    <lastmod>{lastmod}</lastmod>")
    lines.append(f"    <changefreq>{changefreq}</changefreq>")
    lines.append(f"    <priority>{priority}</priority>")
    lines.append("  </url>")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url")
    ap.add_argument("--anon")
    ap.add_argument("--base", default="https://dheyaabbas.sbs")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(HERE), "public", "sitemap.xml"),
                    help="output path (default: public/sitemap.xml)")
    args = ap.parse_args()

    base = args.base.rstrip("/")
    blocks = []

    for en, ar, prio, freq in STATIC_PAIRS:
        alts = [("en", base + en), ("ar", base + ar), ("x-default", base + en)]
        blocks.append(entry(base + en, alts, prio, freq))
        blocks.append(entry(base + ar, alts, prio, freq))

    if args.url and args.anon:
        try:
            # Belt and braces: RLS already hides drafts, future-dated and
            # starter-example rows from the anon key; filter again explicitly so
            # the sitemap can never list anything a visitor cannot open.
            now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            articles = fetch(args.url, args.anon, "articles",
                             {"select": "slug,published_at", "status": "eq.published",
                              "published_at": f"lte.{now_iso}",
                              "is_starter_example": "eq.false",
                              "order": "published_at.desc"})
            projects = fetch(args.url, args.anon, "projects",
                             {"select": "slug,project_date", "is_published": "eq.true"})
        except Exception as e:  # noqa: BLE001
            print(f"Could not read content from Supabase: {e}\nStatic pages only.", file=sys.stderr)
            articles, projects = [], []

        for a in articles:
            en_path, ar_path = article_pair(a['slug'])
            en, ar = base + en_path, base + ar_path
            alts = [("en", en), ("ar", ar), ("x-default", en)]
            lastmod = (a.get("published_at") or "")[:10] or None
            blocks.append(entry(en, alts, "0.8", "monthly", lastmod))
            blocks.append(entry(ar, alts, "0.8", "monthly", lastmod))

        for p in projects:
            en_path, ar_path = project_pair(p['slug'])
            en, ar = base + en_path, base + ar_path
            alts = [("en", en), ("ar", ar), ("x-default", en)]
            lastmod = (p.get("project_date") or "")[:10] or None
            blocks.append(entry(en, alts, "0.7", "monthly", lastmod))
            blocks.append(entry(ar, alts, "0.7", "monthly", lastmod))

        print(f"Added {len(articles)} articles and {len(projects)} projects.")
    else:
        print("No credentials supplied — writing the static page list only.")
        print("Re-run with --url and --anon to include articles and projects.")

    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<!-- Generated by tools/generate_sitemap.py — do not edit by hand -->\n'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
           '        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n\n'
           + "\n\n".join(blocks) + "\n\n</urlset>\n")

    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write(xml)
    print(f"Wrote {args.out} ({len(blocks)} URLs, {len(xml) // 1024} KB)")


if __name__ == "__main__":
    main()
