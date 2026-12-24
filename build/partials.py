"""
DHEYA ABBAS — shared HTML partials.

Both languages are generated from this file so the header, footer and shell
never drift apart between / and /ar/. The generated pages are plain static
HTML — this build step is only used by the author, never by the visitor.
"""

# ---------------------------------------------------------------------------
# Navigation model: key → (en href, ar href, en label, ar label)
# ---------------------------------------------------------------------------
NAV = [
    ("home",     "/",               "/ar/",               "Home",     "الرئيسية"),
    ("articles", "/articles.html",  "/ar/articles.html",  "Articles", "المقالات"),
    ("projects", "/projects.html",  "/ar/projects.html",  "Projects", "المشاريع"),
    ("about",    "/about.html",     "/ar/about.html",     "About",    "من أنا"),
    ("contact",  "/contact.html",   "/ar/contact.html",   "Contact",  "اتصل بي"),
]

BRAND_MARK = """<svg class="brand__mark" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
            <line x1="12" y1="2.5" x2="12" y2="21.5" stroke-width="1.2"/>
            <path d="M12 5.5 20.5 21.5M12 5.5 3.5 21.5" stroke-width="1.2" stroke-linecap="square"/>
            <circle cx="12" cy="9.5" r="2.4" stroke-width="1.2"/>
          </svg>"""


def header(lang, active, switch_href=None):
    """Sticky header with a real, page-to-page language switch."""
    other = "ar" if lang == "en" else "en"
    if lang == "en":
        switch_href = switch_href or active_ar(active)
        current_label, other_label = "EN", "AR"
        other_aria = "Switch to Arabic"
        nav_label = "Primary"
        brand_aria = "Dheya Abbas — home"
        skip = "Skip to content"
        menu_label = "Menu"
    else:
        switch_href = switch_href or active_en(active)
        current_label, other_label = "AR", "EN"
        other_aria = "التبديل إلى الإنجليزية"
        nav_label = "التنقل الرئيسي"
        brand_aria = "ضياء عباس — الرئيسية"
        skip = "تخطَّ إلى المحتوى"
        menu_label = "القائمة"

    items = []
    for key, en_href, ar_href, en_label, ar_label in NAV:
        href = ar_href if lang == "ar" else en_href
        label = ar_label if lang == "ar" else en_label
        cur = ' aria-current="page"' if key == active else ""
        items.append(f'            <li><a class="nav__link" href="{href}"{cur}>{label}</a></li>')

    nav_items = "\n".join(items)
    lang_attr = ' lang="ar" dir="rtl"' if lang == "ar" else ""

    return f"""  <a class="skip-link" href="#main">{skip}</a>

  <header class="site-header">
    <div class="wrap site-header__inner">
      <a class="brand" href="{'/ar/' if lang == 'ar' else '/'}" aria-label="{brand_aria}">
        {BRAND_MARK}
        <span>DHEYA ABBAS</span>
      </a>

      <nav class="nav" id="primary-nav" aria-label="{nav_label}">
        <ul class="nav__list">
{nav_items}
        </ul>
      </nav>

      <div class="header-actions">
        <div class="lang-switch" role="group" aria-label="{other_aria}">
          <span aria-current="true">{current_label}</span>
          <a href="{switch_href}" data-lang-link hreflang="{other}" lang="{other}" aria-label="{other_aria}">{other_label}</a>
        </div>
        <button class="nav-toggle" type="button" data-nav-toggle
                aria-expanded="false" aria-controls="primary-nav" aria-label="{menu_label}"{lang_attr}>
          <span class="nav-toggle__bars" aria-hidden="true"></span>
        </button>
      </div>
    </div>
  </header>"""


def active_en(active):
    """English counterpart URL of the page that is currently open."""
    for key, en_href, ar_href, _, _ in NAV:
        if key == active:
            return en_href
    return "/"


def active_ar(active):
    for key, en_href, ar_href, _, _ in NAV:
        if key == active:
            return ar_href
    return "/ar/"


def footer(lang):
    if lang == "en":
        col1 = "Explore"
        col2 = "Legal"
        col3 = "Elsewhere"
        links1 = [
            ("/articles.html", "Articles"),
            ("/categories.html", "Categories"),
            ("/projects.html", "Projects"),
            ("/search.html", "Search"),
            ("/about.html", "About"),
        ]
        links2 = [
            ("/privacy.html", "Privacy policy"),
            ("/terms.html", "Terms of use"),
            ("/cookies.html", "Cookie policy"),
            ("/contact.html", "Contact"),
        ]
        elsewhere = [
            ("https://github.com/engdheya", "GitHub", True),
            ("mailto:eng.deay@gmail.com", "eng.deay@gmail.com", False),
        ]
        blurb = ("A personal technical publication on software engineering, generative AI and "
                 "applied full-stack development — written and maintained by one person.")
        rights = "All rights reserved."
        built = "Designed and built by hand. No templates, no page builders."
        tagline_title = "Dheya Abbas"
    else:
        col1 = "استكشف"
        col2 = "قانوني"
        col3 = "في مكان آخر"
        links1 = [
            ("/ar/articles.html", "المقالات"),
            ("/ar/categories.html", "التصنيفات"),
            ("/ar/projects.html", "المشاريع"),
            ("/ar/search.html", "البحث"),
            ("/ar/about.html", "من أنا"),
        ]
        links2 = [
            ("/ar/privacy.html", "سياسة الخصوصية"),
            ("/ar/terms.html", "شروط الاستخدام"),
            ("/ar/cookies.html", "سياسة ملفات تعريف الارتباط"),
            ("/ar/contact.html", "اتصل بي"),
        ]
        elsewhere = [
            ("https://github.com/engdheya", "GitHub", True),
            ("mailto:eng.deay@gmail.com", "eng.deay@gmail.com", False),
        ]
        blurb = ("منصة تقنية شخصية حول هندسة البرمجيات والذكاء الاصطناعي التوليدي وتطوير الويب "
                 "المتكامل — يكتبها ويصونها شخص واحد.")
        rights = "جميع الحقوق محفوظة."
        built = "صُمم وبُني يدوياً. دون قوالب جاهزة أو منشئي صفحات."
        tagline_title = "ضياء عباس"

    l1 = "\n".join(f'            <li><a href="{h}">{t}</a></li>' for h, t in links1)
    l2 = "\n".join(f'            <li><a href="{h}">{t}</a></li>' for h, t in links2)
    def _elsewhere(h, t, ext):
        attr = ' target="_blank" rel="noopener noreferrer"' if ext else ""
        if h.startswith("mailto:"):
            return (f'            <li><a href="{h}" data-setting="email" data-setting-text{attr}>{t}</a></li>')
        if "github.com" in h:
            return (f'            <li><a href="{h}" data-setting="github"{attr}>{t}</a></li>')
        return f'            <li><a href="{h}"{attr}>{t}</a></li>'

    l3 = "\n".join(_elsewhere(h, t, ext) for h, t, ext in elsewhere)

    return f"""  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand" href="{'/ar/' if lang == 'ar' else '/'}" aria-label="{tagline_title}">
            {BRAND_MARK}
            <span>DHEYA ABBAS</span>
          </a>
          <p>{blurb}</p>
        </div>
        <div>
          <h2>{col1}</h2>
          <ul class="footer-links">
{l1}
          </ul>
        </div>
        <div>
          <h2>{col2}</h2>
          <ul class="footer-links">
{l2}
          </ul>
        </div>
        <div>
          <h2>{col3}</h2>
          <ul class="footer-links">
{l3}
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <p style="margin:0">&copy; <span data-year>2025</span> Dheya Abbas. {rights}</p>
        <p style="margin:0">{built}</p>
      </div>
    </div>
  </footer>"""


def head(lang, title, description, canonical_path, extra_head="", canonical_base="https://dheyaabbas.sbs"):
    """Shared <head>: fonts, CSS, SEO, hreflang, JSON-LD."""
    rtl_css = '\n  <link rel="stylesheet" href="/assets/css/rtl.css">' if lang == "ar" else ""
    lc = lang if lang == "ar" else "en"
    other_lc = "en" if lang == "ar" else "ar"
    # ar path <-> en path for hreflang
    if canonical_path.startswith("/ar/"):
        en_path = "/" + canonical_path[len("/ar/"):]
        ar_path = canonical_path
    elif canonical_path == "/ar/":
        en_path = "/"
        ar_path = "/ar/"
    else:
        en_path = canonical_path
        ar_path = "/ar/" + canonical_path.lstrip("/")
    og_locale = "ar_YE" if lang == "ar" else "en_GB"
    og_alt = "en_GB" if lang == "ar" else "ar_YE"

    return f"""<!DOCTYPE html>
<html lang="{lc}" dir="{'rtl' if lang == 'ar' else 'ltr'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{description}">
  <link rel="canonical" href="{canonical_base}{canonical_path}">

  <link rel="alternate" hreflang="en" href="{canonical_base}{en_path}" data-hreflang>
  <link rel="alternate" hreflang="ar" href="{canonical_base}{ar_path}" data-hreflang>
  <link rel="alternate" hreflang="x-default" href="{canonical_base}{en_path}">

  <meta property="og:site_name" content="Dheya Abbas">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{description}">
  <meta property="og:url" content="{canonical_base}{canonical_path}">
  <meta property="og:locale" content="{og_locale}">
  <meta property="og:locale:alternate" content="{og_alt}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="{title}">
  <meta name="twitter:description" content="{description}">
  <meta name="theme-color" content="#101827">
  <meta name="google-adsense-account" content="ca-pub-4747445000876681">

  <link rel="preload" href="/assets/fonts/Inter-300-700-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
  {'<link rel="preload" href="/assets/fonts/IBMPlexSansArabic-400-normal-arabic.woff2" as="font" type="font/woff2" crossorigin>' if lang == 'ar' else ''}
  <link rel="icon" href="/assets/images/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/images/favicon.svg">
  <link rel="manifest" href="/site.webmanifest">

  <link rel="stylesheet" href="/assets/css/fonts.css">
  <link rel="stylesheet" href="/assets/css/main.css">
  <link rel="stylesheet" href="/assets/css/responsive.css">{rtl_css}
{extra_head}
</head>
<body>
"""


SCRIPTS_COMMON = """  <script src="/assets/js/config.js"></script>
  <script src="/assets/js/i18n.js"></script>
  <script src="/assets/js/markdown.js"></script>
  <script src="/assets/js/ui.js"></script>
  <script src="/assets/js/settings.js"></script>"""

SCRIPTS_APP = """  <script src="/assets/js/vendor/supabase.js" defer></script>
  <script src="/assets/js/preview-data.js"></script>
  <script src="/assets/js/supabase.js"></script>
  <script src="/assets/js/advertisements.js"></script>"""


def scripts(extra):
    """extra: list of additional script files (page modules)."""
    lines = [SCRIPTS_COMMON, SCRIPTS_APP]
    for path in extra:
        lines.append(f'  <script src="{path}" defer></script>')
    return "\n".join(lines)


def organization_schema(lang):
    if lang == "ar":
        return """  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "ضياء عباس",
    "alternateName": "Dheya Abbas",
    "url": "https://dheyaabbas.sbs/ar/",
    "inLanguage": "ar",
    "author": { "@id": "https://dheyaabbas.sbs/#person" },
    "potentialAction": {
      "@type": "SearchAction",
      "target": { "@type": "EntryPoint", "urlTemplate": "https://dheyaabbas.sbs/ar/search.html?q={search_term_string}" },
      "query-input": "required name=search_term_string"
    }
  }
  </script>"""
    return """  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Dheya Abbas",
    "alternateName": "ضياء عباس",
    "url": "https://dheyaabbas.sbs/",
    "inLanguage": "en",
    "author": { "@id": "https://dheyaabbas.sbs/#person" },
    "potentialAction": {
      "@type": "SearchAction",
      "target": { "@type": "EntryPoint", "urlTemplate": "https://dheyaabbas.sbs/search.html?q={search_term_string}" },
      "query-input": "required name=search_term_string"
    }
  }
  </script>"""


PERSON_SCHEMA = """  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@id": "https://dheyaabbas.sbs/#person",
    "@type": "Person",
    "name": "Dheya Abbas",
    "alternateName": "ضياء عباس",
    "url": "https://dheyaabbas.sbs/",
    "email": "mailto:eng.deay@gmail.com",
    "jobTitle": "Software Engineering Student",
    "knowsAbout": [
      "Software Engineering",
      "Generative AI",
      "Artificial Intelligence",
      "Requirements Engineering",
      "Software Architecture",
      "Full-Stack Development"
    ],
    "sameAs": ["https://github.com/engdheya"],
    "affiliation": {
      "@type": "CollegeOrUniversity",
      "name": "Taiz University — Sa'eed Faculty of Engineering and IT"
    }
  }
  </script>"""
