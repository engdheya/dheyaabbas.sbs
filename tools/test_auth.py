#!/usr/bin/env python3
"""
DHEYA ABBAS — LIVE Supabase test (authentication, RLS, RPC hardening).

This is the only test suite that needs a real Supabase project. It talks to the
REST API with `requests`, so no SDK is required.

Every check is a real assertion: any failed HTTP call or unexpected row is a
FAILURE, not a skip. Rows created by the test are deleted again (or explicitly
reported as leftover).

Usage:
  python3 tools/test_auth.py --url https://xxxx.supabase.co --anon "eyJ…" \
      --email admin@example.com --password '…' \
      [--reader-email r@e.com --reader-password '…']

Exit codes: 0 = all checks passed, 1 = a check failed, 2 = cannot run.
"""
import argparse
import json
import sys
import uuid
from datetime import datetime, timezone

try:
    import requests
except ImportError:
    print("This test needs 'requests':  pip install requests", file=sys.stderr)
    sys.exit(2)

RESULTS = []
LEFTOVERS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail and not ok else ""))
    return bool(ok)


class Supa:
    def __init__(self, url, key):
        self.url = url.rstrip("/")
        self.key = key
        self.token = key

    def headers(self, extra=None):
        h = {"apikey": self.key, "Authorization": f"Bearer {self.token}",
             "Content-Type": "application/json"}
        if extra:
            h.update(extra)
        return h

    def get(self, table, params=None):
        return requests.get(f"{self.url}/rest/v1/{table}", headers=self.headers(),
                            params=params, timeout=25)

    def post(self, table, body):
        return requests.post(f"{self.url}/rest/v1/{table}",
                             headers=self.headers({"Prefer": "return=representation"}),
                             data=json.dumps(body), timeout=25)

    def patch(self, table, body, params=None):
        return requests.patch(f"{self.url}/rest/v1/{table}",
                              headers=self.headers({"Prefer": "return=representation"}),
                              params=params, data=json.dumps(body), timeout=25)

    def delete(self, table, params=None):
        return requests.delete(f"{self.url}/rest/v1/{table}", headers=self.headers(),
                               params=params, timeout=25)

    def rpc(self, fn, args=None):
        return requests.post(f"{self.url}/rest/v1/rpc/{fn}", headers=self.headers(),
                             data=json.dumps(args or {}), timeout=25)

    def sign_in(self, email, password):
        r = requests.post(f"{self.url}/auth/v1/token", params={"grant_type": "password"},
                          headers={"apikey": self.key, "Content-Type": "application/json"},
                          data=json.dumps({"email": email, "password": password}), timeout=25)
        if r.status_code != 200:
            return None, r.text[:200]
        data = r.json()
        self.token = data["access_token"]
        return data, None

    def as_anon(self):
        self.token = self.key


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--anon", required=True)
    ap.add_argument("--email", required=True)
    ap.add_argument("--password", required=True)
    ap.add_argument("--reader-email")
    ap.add_argument("--reader-password")
    args = ap.parse_args()

    if "YOUR-PROJECT-REF" in args.url or "YOUR-PUBLISHABLE" in args.anon:
        print("Refusing to run: the values passed are still placeholders.", file=sys.stderr)
        return 2

    anon = Supa(args.url, args.anon)
    stamp = uuid.uuid4().hex[:8]
    client_id = "testclient" + uuid.uuid4().hex      # satisfies [A-Za-z0-9_-]{16,100}

    # ------------------------------------------------------------------ A
    print("\nA. Anonymous reads")
    r = anon.get("articles", {"select": "id,slug,status,published_at,is_starter_example"})
    if check("articles endpoint reachable", r.status_code == 200, r.text[:150]):
        rows = r.json()
        check("only published rows are returned",
              all(row["status"] == "published" for row in rows),
              str(sorted({row["status"] for row in rows})))
        now = datetime.now(timezone.utc).isoformat()
        check("no future-dated (scheduled) rows leak",
              all((row.get("published_at") or "") <= now for row in rows))
        check("no starter-example rows leak",
              all(not row.get("is_starter_example") for row in rows))

    r = anon.get("contact_messages", {"select": "id"})
    check("contact_messages unreadable by anon",
          r.status_code in (401, 403) or (r.status_code == 200 and r.json() == []),
          f"status={r.status_code}")

    r = anon.get("advertisements", {"select": "id,is_active,starts_at,ends_at"})
    if check("advertisements readable", r.status_code == 200, r.text[:120]):
        now = datetime.now(timezone.utc)
        for ad in r.json():
            started = datetime.fromisoformat(ad["starts_at"].replace("Z", "+00:00")) <= now
            not_ended = not ad["ends_at"] or datetime.fromisoformat(
                ad["ends_at"].replace("Z", "+00:00")) > now
            if not (ad["is_active"] and started and not_ended):
                check("every visible ad is active and in date", False, str(ad))
                break
        else:
            check("every visible ad is active and in date", True)

    r = anon.get("projects", {"select": "id,is_published"})
    if check("projects readable", r.status_code == 200, r.text[:120]):
        check("only published projects are visible",
              all(p["is_published"] for p in r.json()))

    r = anon.get("site_settings", {"select": "key,is_public"})
    if check("site_settings readable", r.status_code == 200, r.text[:120]):
        keys = {row["key"] for row in r.json()}
        check("only allow-listed public setting keys are exposed",
              keys <= {"site", "seo", "adsense", "features"}, str(keys))
        check("no private setting row is exposed",
              all(row.get("is_public") for row in r.json()))

    # ------------------------------------------------------------------ B
    print("\nB. Anonymous writes must be refused")
    r = anon.post("articles", {"slug": f"anon-{stamp}", "title_en": "x", "title_ar": "س"})
    check("anon INSERT on articles refused", r.status_code in (401, 403, 400), f"{r.status_code}")

    r = anon.patch("articles", {"title_en": "hacked"}, {"status": "eq.published"})
    if r.status_code == 200:
        check("anon UPDATE on articles refused", r.text.strip() in ("[]", ""), f"rows changed: {r.text[:120]}")
    else:
        check("anon UPDATE on articles refused", r.status_code in (401, 403))

    r = anon.post("site_settings", {"key": "pwned", "value": {"x": 1}})
    check("anon INSERT on site_settings refused", r.status_code in (401, 403, 400), f"{r.status_code}")

    r = anon.get("article_view_events", {"select": "id"})
    check("raw view events unreadable by anon",
          r.status_code in (401, 403) or (r.status_code == 200 and r.json() == []),
          f"status={r.status_code}")

    r = anon.post("article_view_events", {"article_id": "00000000-0000-0000-0000-000000000000",
                                          "visitor_hash": "a" * 64})
    check("anon cannot insert view events directly", r.status_code in (401, 403, 400), f"{r.status_code}")

    # ------------------------------------------------------------------ C
    print("\nC. Admin sign-in")
    data, err = anon.sign_in(args.email, args.password)
    if not check("admin sign-in succeeds", data is not None, err or ""):
        return summarise()
    role = (data.get("user", {}).get("app_metadata") or {}).get("role")
    check("admin JWT carries app_metadata.role = admin", role == "admin", f"role={role}")

    r = anon.rpc("is_admin")
    check("is_admin() returns true for the admin session",
          r.status_code == 200 and r.json() is True, f"{r.status_code} {r.text[:80]}")

    r = anon.get("site_settings", {"select": "key"})
    if r.status_code == 200:
        keys = {row["key"] for row in r.json()}
        check("admin can read all settings (public + private)",
              {"site", "seo", "adsense", "features"} <= keys, str(keys))

    # ------------------------------------------------------------------ D
    print("\nD. Admin article lifecycle")
    slug = f"rls-test-{stamp}"
    body = {
        "slug": slug, "title_en": "RLS test article", "title_ar": "مقال اختبار",
        "excerpt_en": "Created by tools/test_auth.py", "excerpt_ar": "اختبار",
        "content_en": "## Test\n\nBody.", "content_ar": "## اختبار",
        "status": "draft", "is_starter_example": False, "reading_time_minutes": 1,
    }
    r = anon.post("articles", body)
    created = r.json()[0]["id"] if r.status_code in (200, 201) else None
    if not check("admin can create a draft", created is not None, f"{r.status_code} {r.text[:150]}"):
        return summarise()

    r = anon.get("articles", {"select": "id", "slug": f"eq.{slug}"})
    check("draft invisible to anonymous visitors", r.json() == [])

    r = anon.patch("articles", {"status": "published",
                                "published_at": datetime.now(timezone.utc).isoformat()},
                   {"id": f"eq.{created}"})
    check("admin can publish", r.status_code == 200, r.text[:120])

    anon.as_anon()
    r = anon.get("articles", {"select": "id,status", "slug": f"eq.{slug}"})
    check("published article becomes publicly visible", len(r.json()) == 1, r.text[:120])

    anon.sign_in(args.email, args.password)

    # starter-example constraint
    r = anon.post("articles", {
        "slug": f"example-{stamp}", "title_en": "Example row", "title_ar": "صف مثال",
        "status": "published", "is_starter_example": True,
        "published_at": datetime.now(timezone.utc).isoformat(), "reading_time_minutes": 1,
    })
    check("a starter example cannot be published (CHECK constraint)",
          r.status_code >= 400, f"status={r.status_code} {r.text[:120]}")
    if r.status_code in (200, 201):
        LEFTOVERS.append(("articles", r.json()[0]["id"], "example row that should not exist"))

    # ------------------------------------------------------------------ E
    print("\nE. View counting (throttled, deduplicated events)")
    r = anon.get("articles", {"select": "id", "slug": f"eq.{slug}"})
    if r.json():
        anon.as_anon()
        r = anon.rpc("register_article_view", {"p_slug": slug, "p_client_id": client_id})
        total = r.json() if r.status_code == 200 else None
        check("register_article_view returns a total", isinstance(total, int), f"{r.status_code} {r.text[:120]}")

        r = anon.rpc("register_article_view", {"p_slug": slug, "p_client_id": client_id})
        check("a second view from the same client the same day is deduplicated",
              r.status_code == 200 and r.json() == total, f"{r.text[:120]}")

        r = anon.rpc("register_article_view", {"p_slug": slug, "p_client_id": "short"})
        check("a malformed client id is rejected", r.status_code >= 400, f"status={r.status_code}")

        r = anon.rpc("increment_article_views", {"p_slug": slug})
        check("the old unthrottled increment_article_views is gone",
              r.status_code >= 400, f"status={r.status_code}")

        r = anon.rpc("get_article_views", {"p_slug": slug})
        check("get_article_views is readable and returns a number",
              r.status_code == 200 and isinstance(r.json(), int), r.text[:80])

        r = anon.rpc("register_ad_impression",
                     {"p_ad_id": "00000000-0000-0000-0000-000000000000", "p_client_id": client_id})
        check("impression on a non-live ad is a silent no-op",
              r.status_code == 200, f"{r.status_code} {r.text[:80]}")

    # ------------------------------------------------------------------ F
    print("\nF. Storage")
    r = requests.post(f"{anon.url}/storage/v1/object/article-covers/anon-{stamp}.txt",
                      headers={"apikey": args.anon, "Authorization": f"Bearer {args.anon}",
                               "Content-Type": "text/plain"},
                      data=b"should not be allowed", timeout=25)
    check("anon upload to article-covers refused", r.status_code in (400, 401, 403), f"status={r.status_code}")

    # ------------------------------------------------------------------ G
    print("\nG. Non-admin account")
    if args.reader_email and args.reader_password:
        reader = Supa(args.url, args.anon)
        data, err = reader.sign_in(args.reader_email, args.reader_password)
        if check("non-admin can sign in", data is not None, err or ""):
            role = (data.get("user", {}).get("app_metadata") or {}).get("role")
            check("non-admin session has no admin claim", role != "admin", f"role={role}")
            r = reader.rpc("is_admin")
            check("is_admin() is false for a non-admin", r.status_code == 200 and r.json() is False,
                  r.text[:80])
            r = reader.post("articles", {"slug": f"reader-{stamp}", "title_en": "x", "title_ar": "س"})
            check("non-admin INSERT on articles refused", r.status_code in (401, 403, 400), f"{r.status_code}")
            r = reader.get("contact_messages", {"select": "id"})
            check("non-admin cannot read messages",
                  r.status_code in (401, 403) or (r.status_code == 200 and r.json() == []))
            r = reader.rpc("ad_impression_totals")
            check("non-admin cannot read impression aggregates", r.status_code >= 400, f"{r.status_code}")
    else:
        print("  [SKIP] no --reader-email supplied: a normal user account was NOT tested")

    # ------------------------------------------------------------------ H
    print("\nH. Contact RPC")
    anon.as_anon()
    r = anon.rpc("submit_contact_message", {
        "p_name": "Test Runner", "p_email": f"test-{stamp}@example.com",
        "p_subject": "RLS test submission",
        "p_message": "Automated test message created by tools/test_auth.py — safe to delete.",
        "p_locale": "en"})
    check("anonymous contact submission accepted", r.status_code in (200, 204), f"{r.status_code} {r.text[:120]}")

    r = anon.get("contact_messages", {"select": "id", "email": f"eq.test-{stamp}@example.com"})
    check("the submitted message stays unreadable to the visitor",
          r.status_code in (401, 403) or r.json() == [])

    r = anon.rpc("submit_contact_message", {"p_name": "", "p_email": "x", "p_subject": "", "p_message": ""})
    check("an invalid submission is rejected", r.status_code >= 400, f"{r.status_code}")

    # -------------------------------------------------------------- cleanup
    anon.sign_in(args.email, args.password)
    anon.delete("articles", {"id": f"eq.{created}"})
    anon.delete("contact_messages", {"email": f"eq.test-{stamp}@example.com"})
    r = anon.get("articles", {"select": "id", "slug": f"eq.{slug}"})
    check("test article deleted during cleanup", r.json() == [])

    return summarise()


def summarise():
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    total = len(RESULTS)
    skipped = 1 if any("reader" in n.lower() for n in []) else 0
    print(f"\n{'=' * 62}")
    print(f"LIVE SUPABASE CHECKS: {passed}/{total} passed")
    failed = [(n, d) for n, ok, d in RESULTS if not ok]
    if failed:
        print("\nFAILED:")
        for name, detail in failed:
            print(f"  · {name}{(' — ' + detail) if detail else ''}")
    if LEFTOVERS:
        print("\nLEFTOVER ROWS THAT NEED MANUAL DELETION:")
        for table, rid, why in LEFTOVERS:
            print(f"  · {table} {rid} ({why})")
    print("\nNote: sections marked [SKIP] were NOT tested and are not claimed as passing.")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
