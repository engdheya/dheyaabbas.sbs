#!/usr/bin/env python3
"""
DHEYA ABBAS — optional config injection for Netlify builds.

The Supabase URL and publishable (anon) key are safe to ship to a browser, but
you may prefer to keep them out of git. This script replaces the two
placeholders in public/assets/js/config.js with values from the environment:

    SUPABASE_URL, SUPABASE_ANON_KEY

Enable it by uncommenting the build command in netlify.toml:

    [build]
      publish = "."
      command = "python3 build/inject_config.py"

If the variables are absent the file is left untouched and the site simply
runs in preview mode, which is the correct behaviour.
"""
import os
import re
import sys

CONFIG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                      "public", "assets", "js", "config.js")


def main():
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_ANON_KEY", "").strip()

    if not url or not key:
        print("SUPABASE_URL / SUPABASE_ANON_KEY not set — config.js left unchanged "
              "(the site will run in preview mode).")
        return 0

    if not re.match(r"^https://[a-z0-9-]+\.supabase\.co$", url):
        print(f"SUPABASE_URL does not look like a Supabase project URL: {url}", file=sys.stderr)
        return 1

    if key.startswith("service_role") or "service_role" in key:
        print("Refusing to inject a service_role key into a browser asset.", file=sys.stderr)
        return 1

    with open(CONFIG, encoding="utf-8") as fh:
        source = fh.read()

    source = re.sub(r"SUPABASE_URL:\s*'[^']*'", f"SUPABASE_URL: '{url}'", source, count=1)
    source = re.sub(r"SUPABASE_ANON_KEY:\s*'[^']*'", f"SUPABASE_ANON_KEY: '{key}'", source, count=1)

    with open(CONFIG, "w", encoding="utf-8") as fh:
        fh.write(source)

    print(f"Injected Supabase configuration for {url} into public/assets/js/config.js")
    return 0


if __name__ == "__main__":
    sys.exit(main())
