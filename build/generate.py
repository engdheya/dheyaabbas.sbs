#!/usr/bin/env python3
"""
DHEYA ABBAS — static page generator.

Generates the bilingual public site from one content model so that the English
and Arabic trees can never drift apart. Output is plain HTML: no runtime
framework, no client-side templating.

Usage:  python3 build/generate.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from partials import header, footer, head, scripts, organization_schema, PERSON_SCHEMA  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")
# ROOT is public/ : only the publishable site lives there. database/, docs/,
# tools/ and build/ sit beside it and are never deployed.

L = {
    "en": {
        "dir": "",
        "home": "/",
        "articles": "/articles.html",
        "article": "/article.html",
        "categories": "/categories.html",
        "search": "/search.html",
        "search_q": "/search.html?q=",
        "projects": "/projects.html",
        "project": "/project.html",
        "about": "/about.html",
        "contact": "/contact.html",
        "privacy": "/privacy.html",
        "terms": "/terms.html",
        "cookies": "/cookies.html",
        "latest": "Latest writing",
        "readmore": "Read article",
        "minread": "min read",
        "viewall": "View all articles",
        "sponsored": "Sponsored",
    },
    "ar": {
        "dir": "/ar",
        "home": "/ar/",
        "articles": "/ar/articles.html",
        "article": "/ar/article.html",
        "categories": "/ar/categories.html",
        "search": "/ar/search.html",
        "search_q": "/ar/search.html?q=",
        "projects": "/ar/projects.html",
        "project": "/ar/project.html",
        "about": "/ar/about.html",
        "contact": "/ar/contact.html",
        "privacy": "/ar/privacy.html",
        "terms": "/ar/terms.html",
        "cookies": "/ar/cookies.html",
        "latest": "أحدث الكتابات",
        "readmore": "اقرأ المقال",
        "minread": "دقيقة قراءة",
        "viewall": "كل المقالات",
        "sponsored": "إعلان ممول",
    },
}


def write(rel_path, html):
    path = os.path.join(ROOT, rel_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("  wrote", rel_path, f"({len(html) // 1024} KB)")


def page(lang, active, title, description, path, body, extra_scripts=(), extra_head="",
         schema=None, switch_to=None):
    html = head(lang, title, description, path, extra_head)
    html += header(lang, active, switch_to)
    html += f'\n\n  <main id="main">\n{body}\n  </main>\n\n'
    html += footer(lang)
    html += "\n\n"
    if schema:
        html += schema + "\n"
    html += scripts(list(extra_scripts))
    html += "\n</body>\n</html>\n"
    return html


# ===========================================================================
# HOME
# ===========================================================================
def home(lang):
    u = L[lang]
    if lang == "en":
        body = f"""
    <section class="hero">
      <div class="wrap">
        <div class="hero__inner">
          <div>
            <span class="eyebrow">Dheya Abbas — Software Engineering</span>
            <h1 class="display hero__title">Building software with<br>intent, not <em>improvisation</em>.</h1>
            <p class="hero__lede">A personal technical publication on software engineering, generative AI
              and the systems behind modern products. Written in English and Arabic, from Taiz, Yemen.</p>
            <div class="hero__actions">
              <a class="btn btn--primary" href="{u['articles']}">Explore the articles
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </a>
              <a class="btn" href="{u['projects']}">See the projects</a>
            </div>
          </div>
          <aside class="hero__aside">
            <dl>
              <div>
                <dt>Currently</dt>
                <dd>Fourth-year Software Engineering student, Taiz University — Sa'eed Faculty of Engineering and IT.</dd>
              </div>
              <div>
                <dt>Focus</dt>
                <dd>Requirements engineering, software architecture, full-stack development.</dd>
              </div>
              <div>
                <dt>Writing</dt>
                <dd>Essays on how software is decided before it is written.</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>

    <section class="section section--tight" aria-labelledby="featured-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="featured-heading">Featured</h2>
            <p>One piece worth starting with.</p>
          </div>
          <a class="arrow-link" href="{u['articles']}">All articles
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
        </div>
        <div data-featured-article aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--tight section--edge" aria-labelledby="latest-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="latest-heading">Latest writing</h2>
            <p>Notes, essays and technical walkthroughs.</p>
          </div>
        </div>
        <div data-latest-articles aria-live="polite"></div>
      </div>
    </section>

    <div class="wrap"><div class="ad-slot" data-ad="home_mid" hidden></div></div>

    <section class="section section--edge" aria-labelledby="topics-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="topics-heading">Topics</h2>
            <p>Ten working categories. Nothing padded to fill space.</p>
          </div>
        </div>
        <div data-category-list aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--edge" aria-labelledby="projects-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="projects-heading">Selected projects</h2>
            <p>Work in progress, documented honestly.</p>
          </div>
          <a class="arrow-link" href="{u['projects']}">All projects
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
        </div>
        <div data-featured-projects aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--edge" aria-labelledby="about-heading">
      <div class="wrap">
        <div class="about-strip">
          <div class="about-strip__portrait" role="img" aria-label="Editorial portrait placeholder">
            <svg viewBox="0 0 120 160" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="118" height="158" stroke="#283449"/>
              <line x1="1" y1="118" x2="119" y2="118" stroke="#283449"/>
              <line x1="60" y1="1" x2="60" y2="159" stroke="#1E2839"/>
              <circle cx="60" cy="52" r="19" stroke="#A78BFA" stroke-width="1.2"/>
              <path d="M30 104c0-16.6 13.4-30 30-30s30 13.4 30 30" stroke="#A78BFA" stroke-width="1.2"/>
            </svg>
          </div>
          <div class="about-strip__body">
            <span class="eyebrow">About</span>
            <h2 class="mt-4" style="font-size:var(--fs-700)">A student who takes the engineering part seriously.</h2>
            <p class="mt-4">I am <strong>Dheya Abbas</strong>, a fourth-year Software Engineering student at
              Taiz University, Sa'eed Faculty of Engineering and IT. I write about the decisions that shape
              software — requirements, boundaries, data integrity — and I build small systems to test what I
              read. This site is bilingual because the same idea should be readable in both languages.</p>
            <p>There are no client logos on this page, no invented job titles and no metrics I cannot
              source. What is here is what exists: a handful of projects in development, and writing that
              is revised when I learn something better.</p>
            <ul class="fact-list">
              <li><span>Studying</span><span>Software Engineering, year 3</span></li>
              <li><span>University</span><span>Taiz University — Sa'eed Faculty</span></li>
              <li><span>Interests</span><span>Generative AI, architecture, full-stack</span></li>
              <li><span>Languages</span><span>Arabic (native), English</span></li>
            </ul>
            <p class="mt-5"><a class="arrow-link" href="{u['about']}">More about Dheya Abbas
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </a></p>
          </div>
        </div>
      </div>
    </section>

    <section class="cta-band" aria-labelledby="cta-heading">
      <div class="wrap cta-band__inner">
        <div>
          <span class="eyebrow">Collaboration</span>
          <h2 id="cta-heading" class="mt-4">Have a project, a question or a correction?</h2>
          <p>I read every message. Technical discussions, student collaboration and corrections to
            published articles are all welcome.</p>
        </div>
        <a class="btn btn--primary" href="{u['contact']}">Get in touch</a>
      </div>
    </section>
"""
    else:
        body = f"""
    <section class="hero">
      <div class="wrap">
        <div class="hero__inner">
          <div>
            <span class="eyebrow">ضياء عباس — هندسة البرمجيات</span>
            <h1 class="display hero__title">أبني البرمجيات بقصد،<br>لا <em>بالارتجال</em>.</h1>
            <p class="hero__lede">منصة تقنية شخصية حول هندسة البرمجيات والذكاء الاصطناعي التوليدي
              والأنظمة التي تقف خلف المنتجات الحديثة. تُكتب بالعربية والإنجليزية، من تعز، اليمن.</p>
            <div class="hero__actions">
              <a class="btn btn--primary" href="{u['articles']}">استكشف المقالات
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </a>
              <a class="btn" href="{u['projects']}">شاهد المشاريع</a>
            </div>
          </div>
          <aside class="hero__aside">
            <dl>
              <div>
                <dt>حالياً</dt>
                <dd>طالب سنة رابعة في هندسة البرمجيات، جامعة تعز — كلية السعيد للهندسة وتقنية المعلومات.</dd>
              </div>
              <div>
                <dt>الاهتمام</dt>
                <dd>هندسة المتطلبات، معمارية البرمجيات، تطوير الويب المتكامل.</dd>
              </div>
              <div>
                <dt>الكتابة</dt>
                <dd>مقالات عن كيف تُقرَّر البرمجيات قبل أن تُكتب.</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>

    <section class="section section--tight" aria-labelledby="featured-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="featured-heading">مقال مميّز</h2>
            <p>نص واحد يستحق أن تبدأ به.</p>
          </div>
          <a class="arrow-link" href="{u['articles']}">كل المقالات
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
        </div>
        <div data-featured-article aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--tight section--edge" aria-labelledby="latest-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="latest-heading">أحدث الكتابات</h2>
            <p>ملاحظات ومقالات وأدلة تقنية.</p>
          </div>
        </div>
        <div data-latest-articles aria-live="polite"></div>
      </div>
    </section>

    <div class="wrap"><div class="ad-slot" data-ad="home_mid" hidden></div></div>

    <section class="section section--edge" aria-labelledby="topics-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="topics-heading">المواضيع</h2>
            <p>عشرة تصنيفات عملية، دون حشو لملء المساحة.</p>
          </div>
        </div>
        <div data-category-list aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--edge" aria-labelledby="projects-heading">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2 id="projects-heading">مشاريع مختارة</h2>
            <p>عمل قيد التطوير، موثَّق بصدق.</p>
          </div>
          <a class="arrow-link" href="{u['projects']}">كل المشاريع
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
        </div>
        <div data-featured-projects aria-live="polite"></div>
      </div>
    </section>

    <section class="section section--edge" aria-labelledby="about-heading">
      <div class="wrap">
        <div class="about-strip">
          <div class="about-strip__portrait" role="img" aria-label="موضع صورة تحريرية">
            <svg viewBox="0 0 120 160" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="118" height="158" stroke="#283449"/>
              <line x1="1" y1="118" x2="119" y2="118" stroke="#283449"/>
              <line x1="60" y1="1" x2="60" y2="159" stroke="#1E2839"/>
              <circle cx="60" cy="52" r="19" stroke="#A78BFA" stroke-width="1.2"/>
              <path d="M30 104c0-16.6 13.4-30 30-30s30 13.4 30 30" stroke="#A78BFA" stroke-width="1.2"/>
            </svg>
          </div>
          <div class="about-strip__body">
            <span class="eyebrow">نبذة</span>
            <h2 class="mt-4" style="font-size:var(--fs-700)">طالب يأخذ الجزء الهندسي على محمل الجد.</h2>
            <p class="mt-4">أنا <strong>ضياء عباس</strong>، طالب سنة رابعة في هندسة البرمجيات بجامعة تعز،
              كلية السعيد للهندسة وتقنية المعلومات. أكتب عن القرارات التي تصنع البرمجيات — المتطلبات،
              والحدود، وسلامة البيانات — وأبني أنظمة صغيرة لاختبار ما أقرأه. الموقع ثنائي اللغة لأن
              الفكرة نفسها تستحق أن تُقرأ باللغتين.</p>
            <p>لا شعارات عملاء في هذه الصفحة، ولا مسمّيات وظيفية مُختلقة، ولا أرقام لا أستطيع إثباتها.
              ما هنا هو ما هو موجود: مشاريع قليلة قيد التطوير، وكتابة تُراجَع كلما تعلمت شيئاً أفضل.</p>
            <ul class="fact-list">
              <li><span>الدراسة</span><span>هندسة البرمجيات، السنة الرابعة</span></li>
              <li><span>الجامعة</span><span>جامعة تعز — كلية السعيد</span></li>
              <li><span>الاهتمامات</span><span>الذكاء التوليدي، المعمارية، الويب المتكامل</span></li>
              <li><span>اللغات</span><span>العربية (الأم)، الإنجليزية</span></li>
            </ul>
            <p class="mt-5"><a class="arrow-link" href="{u['about']}">المزيد عن ضياء عباس
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </a></p>
          </div>
        </div>
      </div>
    </section>

    <section class="cta-band" aria-labelledby="cta-heading">
      <div class="wrap cta-band__inner">
        <div>
          <span class="eyebrow">تعاون</span>
          <h2 id="cta-heading" class="mt-4">لديك مشروع أو سؤال أو تصحيح؟</h2>
          <p>أقرأ كل رسالة. النقاشات التقنية وتعاون الطلاب وتصحيحات المقالات المنشورة كلها موضع ترحيب.</p>
        </div>
        <a class="btn btn--primary" href="{u['contact']}">تواصل معي</a>
      </div>
    </section>
"""
    return page(
        lang, "home",
        "Dheya Abbas — Software Engineering, Generative AI & Applied Systems" if lang == "en"
        else "ضياء عباس — هندسة البرمجيات والذكاء الاصطناعي",
        "A personal technical publication by Dheya Abbas on software engineering, generative AI, "
        "architecture and full-stack development. Written in English and Arabic." if lang == "en"
        else "منصة تقنية شخصية لضياء عباس حول هندسة البرمجيات والذكاء الاصطناعي التوليدي "
             "والمعمارية وتطوير الويب المتكامل، بالعربية والإنجليزية.",
        u["home"], body,
        extra_scripts=["/assets/js/articles.js", "/assets/js/projects.js"],
        schema=organization_schema(lang) + "\n" + PERSON_SCHEMA,
    )


# ===========================================================================
# ARTICLES ARCHIVE
# ===========================================================================
def articles_page(lang):
    u = L[lang]
    if lang == "en":
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Articles</span></nav>
        <h1>Articles</h1>
        <p>Long-form writing on software engineering, AI and the decisions that shape systems.
          Every article is published in both languages.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap">
        <div class="between">
          <p class="label mb-0" data-article-count aria-live="polite"></p>
          <div class="cluster">
            <label class="tiny faint" for="sort">Order</label>
            <select class="select" id="sort" data-sort style="min-height:40px;min-width:160px">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>

        <div class="search-filters" data-category-filters aria-label="Filter by category"></div>

        <div class="mt-6" data-article-list aria-live="polite"></div>

        <p class="mt-6"><button class="btn" type="button" data-load-more hidden>Load more</button></p>
      </div>
    </section>
"""
    else:
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>المقالات</span></nav>
        <h1>المقالات</h1>
        <p>كتابة مطوّلة عن هندسة البرمجيات والذكاء الاصطناعي والقرارات التي تصنع الأنظمة.
          كل مقال يُنشر باللغتين.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap">
        <div class="between">
          <p class="label mb-0" data-article-count aria-live="polite"></p>
          <div class="cluster">
            <label class="tiny faint" for="sort">الترتيب</label>
            <select class="select" id="sort" data-sort style="min-height:40px;min-width:160px">
              <option value="newest">الأحدث أولاً</option>
              <option value="oldest">الأقدم أولاً</option>
            </select>
          </div>
        </div>

        <div class="search-filters" data-category-filters aria-label="تصفية حسب التصنيف"></div>

        <div class="mt-6" data-article-list aria-live="polite"></div>

        <p class="mt-6"><button class="btn" type="button" data-load-more hidden>تحميل المزيد</button></p>
      </div>
    </section>
"""
    return page(
        lang, "articles",
        "Articles — Dheya Abbas" if lang == "en" else "المقالات — ضياء عباس",
        "Essays and technical writing on software engineering, generative AI, architecture and "
        "full-stack development." if lang == "en"
        else "مقالات وكتابة تقنية عن هندسة البرمجيات والذكاء الاصطناعي التوليدي والمعمارية وتطوير الويب.",
        u["articles"], body,
        extra_scripts=["/assets/js/articles.js"],
    )


# ===========================================================================
# ARTICLE DETAIL
# ===========================================================================
def article_page(lang):
    u = L[lang]
    body = f"""
    <div data-article aria-live="polite">
      <div class="wrap section"><div class="skeleton" aria-hidden="true">
        <div class="sk-line sk-line--short"></div>
        <div class="sk-line sk-line--title"></div>
        <div class="sk-line"></div>
        <div class="sk-line sk-block"></div>
      </div></div>
    </div>

    <noscript>
      <div class="wrap section">
        <h1>{'Article' if lang == 'en' else 'مقال'}</h1>
        <p>{'This page loads article content dynamically. Please enable JavaScript, or browse the '
            'articles index.' if lang == 'en' else 'تُحمّل هذه الصفحة محتوى المقال ديناميكياً. يرجى تفعيل JavaScript أو تصفّح فهرس المقالات.'}</p>
        <p><a class="text-link" href="{u['articles']}">{'All articles' if lang == 'en' else 'كل المقالات'}</a></p>
      </div>
    </noscript>
"""
    return page(
        lang, "articles",
        "Article — Dheya Abbas" if lang == "en" else "مقال — ضياء عباس",
        "An article on Dheya Abbas's technical publication: software engineering, AI and applied systems."
        if lang == "en" else "مقال على منصة ضياء عباس التقنية: هندسة البرمجيات والذكاء الاصطناعي والأنظمة التطبيقية.",
        u["article"], body,
        extra_scripts=["/assets/js/articles.js", "/assets/js/article.js"],
        switch_to="/ar/article.html" if lang == "en" else "/article.html",
    )


# ===========================================================================
# CATEGORIES
# ===========================================================================
def categories_page(lang):
    u = L[lang]
    if lang == "en":
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Categories</span></nav>
        <h1>Categories</h1>
        <p>The full taxonomy of the publication. Counts show published articles only.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap">
        <div data-category-list aria-live="polite"></div>
      </div>
    </section>
"""
    else:
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>التصنيفات</span></nav>
        <h1>التصنيفات</h1>
        <p>تصنيفات المنصة كاملة. الأعداد تخص المقالات المنشورة فقط.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap">
        <div data-category-list aria-live="polite"></div>
      </div>
    </section>
"""
    return page(
        lang, "articles" if False else "articles",
        "Categories — Dheya Abbas" if lang == "en" else "التصنيفات — ضياء عباس",
        "Browse all article categories: software engineering, AI, generative AI, web development, "
        "databases, architecture and more." if lang == "en"
        else "تصفّح كل تصنيفات المقالات: هندسة البرمجيات، الذكاء الاصطناعي، تطوير الويب، قواعد البيانات، المعمارية وغيرها.",
        u["categories"], body,
        extra_scripts=["/assets/js/articles.js"],
        switch_to="/ar/categories.html" if lang == "en" else "/categories.html",
    )


# ===========================================================================
# SEARCH
# ===========================================================================
def search_page(lang):
    u = L[lang]
    if lang == "en":
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Search</span></nav>
        <h1>Search</h1>
        <p>Search article titles, summaries, full text and tags in both languages.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap wrap-narrow">
        <form class="search-bar" data-search-form role="search" action="/search.html" method="get">
          <label class="sr-only" for="q">Search term</label>
          <input class="input" id="q" name="q" type="search" data-search-input
                 placeholder="Search articles and topics" autocomplete="off" minlength="2" required>
          <button class="btn btn--primary" type="submit">Search</button>
        </form>
        <p class="tiny faint mt-3" data-search-hint>Search covers article titles, summaries and tags in both languages.</p>
        <h2 class="mt-6" data-search-heading hidden style="font-size:var(--fs-600)"></h2>
        <div data-search-results aria-live="polite"></div>
      </div>
    </section>
"""
    else:
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>البحث</span></nav>
        <h1>البحث</h1>
        <p>ابحث في عناوين المقالات وملخصاتها ونصوصها الكاملة ووسومها باللغتين.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap wrap-narrow">
        <form class="search-bar" data-search-form role="search" action="/ar/search.html" method="get">
          <label class="sr-only" for="q">كلمة البحث</label>
          <input class="input" id="q" name="q" type="search" data-search-input
                 placeholder="ابحث في المقالات والمواضيع" autocomplete="off" minlength="2" required>
          <button class="btn btn--primary" type="submit">بحث</button>
        </form>
        <p class="tiny faint mt-3" data-search-hint>يشمل البحث عناوين المقالات وملخصاتها ووسومها باللغتين.</p>
        <h2 class="mt-6" data-search-heading hidden style="font-size:var(--fs-600)"></h2>
        <div data-search-results aria-live="polite"></div>
      </div>
    </section>
"""
    return page(
        lang, "articles",
        "Search — Dheya Abbas" if lang == "en" else "البحث — ضياء عباس",
        "Search all articles and projects on the Dheya Abbas technical publication."
        if lang == "en" else "ابحث في كل مقالات ومشاريع منصة ضياء عباس التقنية.",
        u["search"], body,
        extra_scripts=["/assets/js/articles.js", "/assets/js/projects.js", "/assets/js/search.js"],
        switch_to="/ar/search.html" if lang == "en" else "/search.html",
    )


# ===========================================================================
# PROJECTS
# ===========================================================================
def projects_page(lang):
    u = L[lang]
    if lang == "en":
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Projects</span></nav>
        <h1>Projects</h1>
        <p>Three systems in development. Each entry records what the project actually does, the
          technologies in use and the current state — including the parts that are not finished.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap">
        <div data-project-list aria-live="polite"></div>
      </div>
    </section>

    <section class="cta-band">
      <div class="wrap cta-band__inner">
        <div>
          <span class="eyebrow">Note on links</span>
          <h2>Repositories are linked only when they are public.</h2>
          <p>Where a project has no public repository yet, the page says so instead of showing a
            placeholder link.</p>
        </div>
        <a class="btn" href="/contact.html">Ask about a project</a>
      </div>
    </section>
"""
    else:
        body = """
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>المشاريع</span></nav>
        <h1>المشاريع</h1>
        <p>ثلاثة أنظمة قيد التطوير. كل مدخل يوثّق ما يفعله المشروع فعلاً، والتقنيات المستخدمة،
          وحالته الحالية — بما في ذلك الأجزاء غير المكتملة.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap">
        <div data-project-list aria-live="polite"></div>
      </div>
    </section>

    <section class="cta-band">
      <div class="wrap cta-band__inner">
        <div>
          <span class="eyebrow">ملاحظة عن الروابط</span>
          <h2>تُضاف روابط المستودعات فقط عندما تكون عامة.</h2>
          <p>حيث لا يوجد مستودع عام بعد، تُصرّح الصفحة بذلك بدلاً من عرض رابط وهمي.</p>
        </div>
        <a class="btn" href="/ar/contact.html">اسأل عن مشروع</a>
      </div>
    </section>
"""
    return page(
        lang, "projects",
        "Projects — Dheya Abbas" if lang == "en" else "المشاريع — ضياء عباس",
        "Software projects by Dheya Abbas: Al-Kashif, Shop Wave and AutoDoctor — with technologies, "
        "status and technical notes." if lang == "en"
        else "مشاريع ضياء عباس البرمجية: الكاشف، شوب ويف، أوتودكتور — مع التقنيات والحالة والتفاصيل الفنية.",
        u["projects"], body,
        extra_scripts=["/assets/js/projects.js"],
    )


def project_detail(lang):
    u = L[lang]
    body = """
    <div data-project aria-live="polite">
      <div class="wrap section"><div class="skeleton" aria-hidden="true">
        <div class="sk-line sk-line--short"></div>
        <div class="sk-line sk-line--title"></div>
        <div class="sk-line sk-block"></div>
      </div></div>
    </div>
"""
    return page(
        lang, "projects",
        "Project — Dheya Abbas" if lang == "en" else "مشروع — ضياء عباس",
        "A software project by Dheya Abbas, with technical notes, stack and current status."
        if lang == "en" else "مشروع برمجي لضياء عباس مع تفاصيل فنية والتقنيات والحالة الحالية.",
        u["project"], body,
        extra_scripts=["/assets/js/projects.js"],
        switch_to="/ar/project.html" if lang == "en" else "/project.html",
    )


# ===========================================================================
# ABOUT
# ===========================================================================
def about_page(lang):
    u = L[lang]
    if lang == "en":
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>About</span></nav>
        <h1>About Dheya Abbas</h1>
        <p>Software engineering student, builder and writer. Based in Taiz, Yemen.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap wrap-narrow">
        <div class="prose">
          <p class="lede">I am a fourth-year Software Engineering student at Taiz University,
            Sa'eed Faculty of Engineering and IT. This site is where I publish what I learn in a form
            that survives being reread.</p>

          <h2>What I actually do</h2>
          <p>Most of my time goes into three things: studying the engineering discipline behind
            software — requirements, modelling, architecture, verification; building small systems
            end to end so the theory meets a real database; and writing, because a decision I cannot
            explain in plain language is usually a decision I have not finished making.</p>

          <h2>What I am studying</h2>
          <p>Software engineering as a discipline, with a current emphasis on requirements
            engineering and software architecture. Alongside that I work with applied artificial
            intelligence, particularly generative models, and with full-stack web development as the
            place where those ideas become observable.</p>

          <h2>How I work</h2>
          <ul>
            <li><strong>Constraints before components.</strong> The requirements decide the shape;
              the framework is a detail.</li>
            <li><strong>Data integrity is not a feature.</strong> If a rule matters, it belongs at the
              data boundary, not in a button that can be skipped.</li>
            <li><strong>Small, complete systems.</strong> A finished small system teaches more than a
              half-built large one.</li>
            <li><strong>Say what is not finished.</strong> Every project page names its current state
              honestly.</li>
          </ul>

          <h2>Interests</h2>
          <table>
            <thead><tr><th>Area</th><th>Why it holds my attention</th></tr></thead>
            <tbody>
              <tr><td>Software Engineering</td><td>The discipline that makes software predictable rather than lucky.</td></tr>
              <tr><td>Requirements Engineering</td><td>Most failures are decided here, long before code.</td></tr>
              <tr><td>Software Architecture</td><td>Boundaries, trade-offs and the cost of getting them wrong.</td></tr>
              <tr><td>Artificial Intelligence / Generative AI</td><td>New capabilities that demand clearer specifications, not vaguer ones.</td></tr>
              <tr><td>Full-Stack Development</td><td>The shortest path between a model and something a person can use.</td></tr>
              <tr><td>Programming &amp; Technology</td><td>The craft, and the habit of reading the source.</td></tr>
            </tbody>
          </table>

          <h2>Languages and this site</h2>
          <p>Arabic is my first language and English is my working language for technical material.
            Every article exists in both, because a bilingual publication should not treat one
            language as an afterthought. The site is hand-built: semantic HTML, custom CSS, vanilla
            JavaScript and a Postgres database with row-level security — no framework, no page builder.</p>

          <h2>Contact</h2>
          <p>The fastest route is email: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.
            Code lives on <a href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">GitHub</a>.
            For anything longer than a paragraph, use the <a href="/contact.html">contact form</a>.</p>
        </div>

        <ul class="fact-list mt-7">
          <li><span>Name</span><span>Dheya Abbas — ضياء عباس</span></li>
          <li><span>Field</span><span>Software Engineering</span></li>
          <li><span>Year</span><span>Fourth year</span></li>
          <li><span>University</span><span>Taiz University — Sa'eed Faculty of Engineering and IT</span></li>
          <li><span>Email</span><span><a class="text-link" href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></span></li>
          <li><span>GitHub</span><span><a class="text-link" href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">github.com/engdheya</a></span></li>
        </ul>
      </div>
    </section>
"""
    else:
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>من أنا</span></nav>
        <h1>عن ضياء عباس</h1>
        <p>طالب هندسة برمجيات، وبانٍ، وكاتب. من تعز، اليمن.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap wrap-narrow">
        <div class="prose">
          <p class="lede">أنا طالب سنة رابعة في هندسة البرمجيات بجامعة تعز، كلية السعيد للهندسة
            وتقنية المعلومات. هذا الموقع هو المكان الذي أنشر فيه ما أتعلمه بصيغة تصمد عند إعادة القراءة.</p>

          <h2>ما أفعله فعلاً</h2>
          <p>معظم وقتي يذهب إلى ثلاثة أشياء: دراسة الانضباط الهندسي خلف البرمجيات — المتطلبات
            والنمذجة والمعمارية والتحقق؛ وبناء أنظمة صغيرة من الطرف إلى الطرف حتى تلتقي النظرية
            بقاعدة بيانات حقيقية؛ والكتابة، لأن القرار الذي لا أستطيع شرحه بلغة واضحة هو غالباً قرار
            لم أكمل اتخاذه.</p>

          <h2>ما أدرسه</h2>
          <p>هندسة البرمجيات كانضباط، مع تركيز حالي على هندسة المتطلبات ومعمارية البرمجيات. وإلى
            جانب ذلك أعمل على الذكاء الاصطناعي التطبيقي وخصوصاً النماذج التوليدية، وعلى تطوير الويب
            المتكامل لأنه المكان الذي تصبح فيه هذه الأفكار قابلة للملاحظة.</p>

          <h2>كيف أعمل</h2>
          <ul>
            <li><strong>القيود قبل المكوّنات.</strong> المتطلبات تحدد الشكل، والإطار مجرد تفصيل.</li>
            <li><strong>سلامة البيانات ليست ميزة.</strong> إن كانت القاعدة تهم، فمكانها حدّ البيانات لا
              زر يمكن تجاوزه.</li>
            <li><strong>أنظمة صغيرة مكتملة.</strong> نظام صغير مكتمل يعلّم أكثر من نظام كبير نصف مبني.</li>
            <li><strong>قل ما لم يكتمل.</strong> كل صفحة مشروع تذكر حالته الحالية بصدق.</li>
          </ul>

          <h2>الاهتمامات</h2>
          <table>
            <thead><tr><th>المجال</th><th>لماذا يستحق انتباهي</th></tr></thead>
            <tbody>
              <tr><td>هندسة البرمجيات</td><td>الانضباط الذي يجعل البرمجيات متوقعة لا محظوظة.</td></tr>
              <tr><td>هندسة المتطلبات</td><td>معظم الإخفاقات تُقرَّر هنا، قبل الكود بوقت طويل.</td></tr>
              <tr><td>معمارية البرمجيات</td><td>الحدود والمقايضات وتكلفة الخطأ فيها.</td></tr>
              <tr><td>الذكاء الاصطناعي والتوليدي</td><td>قدرات جديدة تطلب مواصفات أوضح لا أغموض.</td></tr>
              <tr><td>تطوير الويب المتكامل</td><td>أقصر طريق بين نموذج وشيء يستخدمه إنسان.</td></tr>
              <tr><td>البرمجة والتقنية</td><td>المهارة، وعادة قراءة المصدر.</td></tr>
            </tbody>
          </table>

          <h2>اللغات وهذا الموقع</h2>
          <p>العربية لغتي الأولى والإنجليزية لغة عملي التقني. كل مقال موجود باللغتين، لأن المنصة
            ثنائية اللغة لا يجوز أن تعامل إحدى اللغتين كملحق. الموقع مبني يدوياً: HTML دلالي، وCSS
            مخصص، وJavaScript أصلي، وقاعدة بيانات Postgres بأمن صفوف — دون إطار عمل أو منشئ صفحات.</p>

          <h2>التواصل</h2>
          <p>أسرع طريق هو البريد: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.
            والكود على <a href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">GitHub</a>.
            ولأي شيء أطول من فقرة، استخدم <a href="/ar/contact.html">نموذج التواصل</a>.</p>
        </div>

        <ul class="fact-list mt-7">
          <li><span>الاسم</span><span>ضياء عباس — Dheya Abbas</span></li>
          <li><span>التخصص</span><span>هندسة البرمجيات</span></li>
          <li><span>السنة</span><span>الرابعة</span></li>
          <li><span>الجامعة</span><span>جامعة تعز — كلية السعيد للهندسة وتقنية المعلومات</span></li>
          <li><span>البريد</span><span><a class="text-link" href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></span></li>
          <li><span>GitHub</span><span><a class="text-link" href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">github.com/engdheya</a></span></li>
        </ul>
      </div>
    </section>
"""
    return page(
        lang, "about",
        "About — Dheya Abbas" if lang == "en" else "من أنا — ضياء عباس",
        "Dheya Abbas is a fourth-year Software Engineering student at Taiz University, writing about "
        "requirements engineering, architecture and applied AI." if lang == "en"
        else "ضياء عباس، طالب هندسة برمجيات في السنة الرابعة بجامعة تعز، يكتب عن هندسة المتطلبات والمعمارية والذكاء الاصطناعي التطبيقي.",
        u["about"], body,
        schema=PERSON_SCHEMA,
    )


# ===========================================================================
# CONTACT
# ===========================================================================
def contact_page(lang):
    u = L[lang]
    if lang == "en":
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Contact</span></nav>
        <h1>Contact</h1>
        <p>Technical questions, collaboration on student projects, corrections to published
          articles, or a straightforward hello — all welcome.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap">
        <div class="article-layout">
          <div>
            <form class="form" name="contact" method="POST" data-netlify="true" netlify-honeypot="company"
                  data-contact-form novalidate>
              <input type="hidden" name="form-name" value="contact">
              <p class="hp-field" aria-hidden="true">
                <label for="company">Company</label>
                <input id="company" name="company" type="text" tabindex="-1" autocomplete="off">
              </p>

              <div class="form-row">
                <div class="field">
                  <label for="name">Your name <span class="req" aria-hidden="true">*</span></label>
                  <input class="input" id="name" name="name" type="text" required minlength="2"
                         autocomplete="name" aria-describedby="name-hint">
                  <p class="field__hint" id="name-hint">As you would like to be addressed.</p>
                </div>
                <div class="field">
                  <label for="email">Email <span class="req" aria-hidden="true">*</span></label>
                  <input class="input" id="email" name="email" type="email" required
                         autocomplete="email" inputmode="email" aria-describedby="email-hint">
                  <p class="field__hint" id="email-hint">Used only to reply to this message.</p>
                </div>
              </div>

              <div class="field">
                <label for="subject">Subject <span class="req" aria-hidden="true">*</span></label>
                <input class="input" id="subject" name="subject" type="text" required minlength="3"
                       aria-describedby="subject-hint">
                <p class="field__hint" id="subject-hint">A few words about the topic.</p>
              </div>

              <div class="field">
                <label for="message">Message <span class="req" aria-hidden="true">*</span></label>
                <textarea class="textarea" id="message" name="message" required minlength="10"
                          rows="8" aria-describedby="message-hint"></textarea>
                <p class="field__hint" id="message-hint">Context helps — links, code or references are welcome.</p>
              </div>

              <p class="tiny faint" style="margin:0">
                By sending this message you agree to the <a class="text-link" href="/privacy.html">privacy policy</a>.
                Messages are stored to reply to you and are not shared.
              </p>

              <div class="cluster">
                <button class="btn btn--primary" type="submit">Send message</button>
                <a class="btn btn--ghost" href="mailto:eng.deay@gmail.com" data-mail-fallback>Or email directly</a>
              </div>

              <p class="form-status" data-form-status role="status" hidden></p>
            </form>
          </div>

          <aside class="article-side">
            <div>
              <h2>Direct</h2>
              <ul class="stack" style="list-style:none;font-size:var(--fs-300)">
                <li><a class="text-link" href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></li>
                <li><a class="text-link" href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">github.com/engdheya</a></li>
              </ul>
            </div>
            <div>
              <h2>Response time</h2>
              <p class="tiny faint" style="margin:0">Replies usually within a few days. Study periods may be slower.</p>
            </div>
            <div>
              <h2>Not for</h2>
              <p class="tiny faint" style="margin:0">Paid link insertions or guest posts that do not disclose sponsorship. Sponsored placements are managed separately and always labelled.</p>
            </div>
          </aside>
        </div>
      </div>
    </section>
"""
    else:
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>اتصل بي</span></nav>
        <h1>اتصل بي</h1>
        <p>أسئلة تقنية، تعاون في مشاريع طلابية، تصحيحات للمقالات المنشورة، أو مجرد تحية —
          كلها موضع ترحيب.</p>
      </div>
    </header>

    <section class="section--tight section">
      <div class="wrap">
        <div class="article-layout">
          <div>
            <form class="form" name="contact" method="POST" data-netlify="true" netlify-honeypot="company"
                  data-contact-form novalidate>
              <input type="hidden" name="form-name" value="contact">
              <p class="hp-field" aria-hidden="true">
                <label for="company">الشركة</label>
                <input id="company" name="company" type="text" tabindex="-1" autocomplete="off">
              </p>

              <div class="form-row">
                <div class="field">
                  <label for="name">الاسم <span class="req" aria-hidden="true">*</span></label>
                  <input class="input" id="name" name="name" type="text" required minlength="2"
                         autocomplete="name" aria-describedby="name-hint">
                  <p class="field__hint" id="name-hint">كما تحب أن أخاطبك.</p>
                </div>
                <div class="field">
                  <label for="email">البريد الإلكتروني <span class="req" aria-hidden="true">*</span></label>
                  <input class="input" id="email" name="email" type="email" required
                         autocomplete="email" inputmode="email" aria-describedby="email-hint">
                  <p class="field__hint" id="email-hint">يُستخدم للرد على هذه الرسالة فقط.</p>
                </div>
              </div>

              <div class="field">
                <label for="subject">الموضوع <span class="req" aria-hidden="true">*</span></label>
                <input class="input" id="subject" name="subject" type="text" required minlength="3"
                       aria-describedby="subject-hint">
                <p class="field__hint" id="subject-hint">كلمات قليلة عن الموضوع.</p>
              </div>

              <div class="field">
                <label for="message">الرسالة <span class="req" aria-hidden="true">*</span></label>
                <textarea class="textarea" id="message" name="message" required minlength="10"
                          rows="8" aria-describedby="message-hint"></textarea>
                <p class="field__hint" id="message-hint">السياق يساعد — الروابط والأكواد والمراجع موضع ترحيب.</p>
              </div>

              <p class="tiny faint" style="margin:0">
                بإرسال هذه الرسالة توافق على <a class="text-link" href="/ar/privacy.html">سياسة الخصوصية</a>.
                تُخزَّن الرسائل للرد عليك ولا تُشارَك.
              </p>

              <div class="cluster">
                <button class="btn btn--primary" type="submit">إرسال الرسالة</button>
                <a class="btn btn--ghost" href="mailto:eng.deay@gmail.com" data-mail-fallback>أو راسلني مباشرة</a>
              </div>

              <p class="form-status" data-form-status role="status" hidden></p>
            </form>
          </div>

          <aside class="article-side">
            <div>
              <h2>مباشرة</h2>
              <ul class="stack" style="list-style:none;font-size:var(--fs-300)">
                <li><a class="text-link" href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></li>
                <li><a class="text-link" href="https://github.com/engdheya" target="_blank" rel="noopener noreferrer">github.com/engdheya</a></li>
              </ul>
            </div>
            <div>
              <h2>وقت الرد</h2>
              <p class="tiny faint" style="margin:0">الرد عادة خلال أيام قليلة. قد يتأخر في فترات الدراسة.</p>
            </div>
            <div>
              <h2>ليس لأجل</h2>
              <p class="tiny faint" style="margin:0">إدراج الروابط المدفوعة أو المقالات الضيفية التي لا تصرّح بالرعاية. المساحات الممولة تُدار بشكل منفصل وتُوسَم دائماً.</p>
            </div>
          </aside>
        </div>
      </div>
    </section>
"""
    return page(
        lang, "contact",
        "Contact — Dheya Abbas" if lang == "en" else "اتصل بي — ضياء عباس",
        "Contact Dheya Abbas about projects, collaboration or corrections to published articles."
        if lang == "en" else "تواصل مع ضياء عباس بخصوص المشاريع أو التعاون أو تصحيحات المقالات المنشورة.",
        u["contact"], body,
        extra_scripts=["/assets/js/contact.js"],
    )


# ===========================================================================
# LEGAL PAGES
# ===========================================================================
def legal_page(lang, kind):
    u = L[lang]
    path = u[kind]
    titles = {
        "privacy": ("Privacy Policy", "سياسة الخصوصية"),
        "terms": ("Terms of Use", "شروط الاستخدام"),
        "cookies": ("Cookie Policy", "سياسة ملفات تعريف الارتباط"),
    }
    title = titles[kind][0] if lang == "en" else titles[kind][1]
    other = "عربي" if lang == "en" else "English"
    other_href = L["ar" if lang == "en" else "en"][kind]

    if lang == "en":
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>{title}</span></nav>
        <h1>{title}</h1>
        <p>Last updated <time datetime="2025-12-01">1 December 2025</time>. This document applies to dheyaabbas.sbs.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap wrap-narrow">
        <div class="prose">
          {LEGAL_EN[kind]}
        </div>
      </div>
    </section>
"""
    else:
        body = f"""
    <header class="page-head">
      <div class="wrap">
        <nav class="breadcrumbs" aria-label="مسار التنقل"><a href="/ar/">الرئيسية</a><span aria-hidden="true">/</span><span>{title}</span></nav>
        <h1>{title}</h1>
        <p>آخر تحديث <time datetime="2025-12-01">1 ديسمبر 2025</time>. تنطبق هذه الوثيقة على dheyaabbas.sbs.</p>
      </div>
    </header>

    <section class="section">
      <div class="wrap wrap-narrow">
        <div class="prose">
          {LEGAL_AR[kind]}
        </div>
      </div>
    </section>
"""
    return page(
        lang, "about",
        f"{title} — Dheya Abbas" if lang == "en" else f"{title} — ضياء عباس",
        f"{title} for dheyaabbas.sbs — data handling, contact messages, cookies and advertising disclosure."
        if lang == "en" else f"{title} لموقع dheyaabbas.sbs — معالجة البيانات ورسائل التواصل وملفات تعريف الارتباط والإفصاح عن الإعلانات.",
        path, body,
        switch_to=L["ar" if lang == "en" else "en"][kind],
    )


LEGAL_EN = {
    "privacy": """
<h2>Who runs this site</h2>
<p>dheyaabbas.sbs is a personal publication written and maintained by Dheya Abbas. The site owner is
the data controller for anything submitted through it. Contact: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.</p>

<h2>What is collected</h2>
<table>
  <thead><tr><th>Data</th><th>When</th><th>Purpose</th><th>Retention</th></tr></thead>
  <tbody>
    <tr><td>Name, email address, subject, message</td><td>When you submit the contact form</td><td>To reply to you</td><td>Until the conversation is closed, then deleted on request</td></tr>
    <tr><td>Administrator email and session token</td><td>When the site owner signs in to the admin panel</td><td>Authentication only</td><td>Session cookie, cleared on sign-out</td></tr>
    <tr><td>Aggregate article view counts</td><td>When an article is opened</td><td>To show a readership figure on the article</td><td>Stored as an integer total; no per-visitor record</td></tr>
    <tr><td>Advertising impression totals</td><td>When a sponsored unit is displayed</td><td>Reporting to advertisers</td><td>Stored as an integer total</td></tr>
  </tbody>
</table>

<h2>What is not collected</h2>
<p>There is no account system for readers, no newsletter tracking pixels, no fingerprinting and no
sale of data. Article view counting stores a flag in your browser's session storage for the current
session only, so a single reading is not counted repeatedly.</p>

<h2>Third parties</h2>
<ul>
  <li><strong>Supabase</strong> — database, authentication and image storage. Data is processed on the owner's Supabase project.</li>
  <li><strong>Netlify</strong> — hosting and form delivery.</li>
  <li><strong>Google AdSense</strong> — only if the site is approved and advertising is enabled. AdSense may set its own cookies; see the <a href="/cookies.html">cookie policy</a>.</li>
</ul>

<h2>Your rights</h2>
<p>You may ask what data is held about you, request correction, or request deletion. Write to
<a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a> and the request will be answered within 30 days.</p>

<h2>Security</h2>
<p>Administrative access is protected by password authentication and database row-level security.
The site is served over HTTPS. No secret keys are shipped to the browser.</p>

<h2>Changes</h2>
<p>This policy is updated when the site's data handling changes. The date at the top of the page is
the date of the last revision.</p>
""",
    "terms": """
<h2>Acceptance</h2>
<p>By using dheyaabbas.sbs you accept these terms. If you do not accept them, please do not use the site.</p>

<h2>Content and intellectual property</h2>
<p>Articles, project write-ups, design and source code published here are the work of Dheya Abbas
unless stated otherwise. You may quote short passages with a link back to the original page. You may
not republish whole articles, translate them for publication elsewhere, or present them as your own
without written permission.</p>
<p>Code samples inside articles may be reused freely in your own projects without attribution.</p>

<h2>Accuracy</h2>
<p>Articles reflect the author's understanding at the time of writing and are revised as that
understanding changes. Nothing here is professional advice. Software engineering decisions depend on
context, and the examples are deliberately simplified.</p>

<h2>No guarantee of availability</h2>
<p>The site is offered as-is. It may be unavailable during maintenance or after a hosting incident.
There is no warranty of uninterrupted access.</p>

<h2>Comments and submissions</h2>
<p>Messages sent through the contact form must be lawful and must not contain malware, spam or
harassment. Messages that do are deleted without reply.</p>

<h2>Advertising</h2>
<p>Sponsored placements, if present, are clearly labelled "Sponsored" or "إعلان ممول". Advertisers do
not review, approve or influence editorial content. Any advertising relationship is disclosed on the
page where the advertisement appears.</p>

<h2>External links</h2>
<p>Links to other sites are provided for reference. Their content and privacy practices are not under
the control of this site.</p>

<h2>Governing law</h2>
<p>These terms are governed by the laws applicable in the Republic of Yemen, without prejudice to any
mandatory consumer protection rights you may have where you live.</p>

<h2>Contact</h2>
<p>Questions about these terms: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.</p>
""",
    "cookies": """
<h2>Summary</h2>
<p>This site uses as few cookies as technically possible. No advertising or analytics cookies are set
unless Google AdSense has been approved and enabled.</p>

<h2>What is stored in your browser</h2>
<table>
  <thead><tr><th>Name</th><th>Type</th><th>Purpose</th><th>Duration</th></tr></thead>
  <tbody>
    <tr><td>Supabase auth token</td><td>Local storage</td><td>Keeps the administrator signed in to the admin panel. Never created for ordinary visitors.</td><td>Until sign-out or expiry</td></tr>
    <tr><td><code>dheya:view:&lt;slug&gt;</code></td><td>Session storage</td><td>Prevents the same article being counted twice in one visit.</td><td>Until the browser tab is closed</td></tr>
  </tbody>
</table>

<h2>Advertising cookies</h2>
<p>If Google AdSense is later approved and enabled, Google may set cookies to serve and measure ads.
In that case a consent notice will be shown before any advertising cookie is set, and this page will
list the specific cookies in use. Advertising is <strong>not</strong> currently enabled.</p>

<h2>Managing cookies</h2>
<p>You can clear or block cookies in your browser settings. Blocking storage does not prevent you
from reading articles; it only affects the small conveniences described above.</p>

<h2>Questions</h2>
<p><a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></p>
""",
}

LEGAL_AR = {
    "privacy": """
<h2>من يدير هذا الموقع</h2>
<p>dheyaabbas.sbs منصة شخصية يكتبها ويصونها ضياء عباس. صاحب الموقع هو المتحكم في أي بيانات تُرسَل
عبره. للتواصل: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.</p>

<h2>ما الذي يُجمَع</h2>
<table>
  <thead><tr><th>البيانات</th><th>الوقت</th><th>الغرض</th><th>مدة الاحتفاظ</th></tr></thead>
  <tbody>
    <tr><td>الاسم والبريد والموضوع والرسالة</td><td>عند إرسال نموذج التواصل</td><td>للرد عليك</td><td>حتى إغلاق المحادثة، ثم تُحذف عند الطلب</td></tr>
    <tr><td>بريد المدير ورمز الجلسة</td><td>عند دخول صاحب الموقع للوحة الإدارة</td><td>المصادقة فقط</td><td>رمز جلسة يُمسَح عند الخروج</td></tr>
    <tr><td>عدّاد مشاهدات المقالات</td><td>عند فتح مقال</td><td>لعرض رقم قراءة على المقال</td><td>يُخزَّن كرقم إجمالي؛ بلا سجل لكل زائر</td></tr>
    <tr><td>إجمالي مرات ظهور الإعلانات</td><td>عند عرض وحدة ممولة</td><td>تقارير للمعلنين</td><td>يُخزَّن كرقم إجمالي</td></tr>
  </tbody>
</table>

<h2>ما لا يُجمَع</h2>
<p>لا يوجد نظام حسابات للقراء، ولا بكسلات تتبّع للنشرة، ولا بصمة متصفح، ولا بيع للبيانات. عدّاد
المشاهدات يخزّن علامة في تخزين الجلسة للمتصفح للجلسة الحالية فقط، حتى لا تُحسب القراءة الواحدة مرات عدة.</p>

<h2>الأطراف الثالثة</h2>
<ul>
  <li><strong>Supabase</strong> — قاعدة البيانات والمصادقة وتخزين الصور.</li>
  <li><strong>Netlify</strong> — الاستضافة وتسليم النماذج.</li>
  <li><strong>Google AdSense</strong> — فقط إذا قُبل الموقع وفُعِّلت الإعلانات. وقد تضع AdSense ملفاتها؛ راجع <a href="/ar/cookies.html">سياسة ملفات تعريف الارتباط</a>.</li>
</ul>

<h2>حقوقك</h2>
<p>يمكنك السؤال عن البيانات المحفوظة عنك، أو طلب تصحيحها، أو حذفها. اكتب إلى
<a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a> ويُجاب الطلب خلال 30 يوماً.</p>

<h2>الأمن</h2>
<p>الوصول الإداري محمي بمصادقة كلمة المرور وأمن صفوف قاعدة البيانات. يُقدَّم الموقع عبر HTTPS،
ولا تُرسَل أي مفاتيح سرية إلى المتصفح.</p>

<h2>التغييرات</h2>
<p>تُحدَّث هذه السياسة عند تغيّر طريقة معالجة البيانات، وتاريخ أعلى الصفحة هو تاريخ آخر مراجعة.</p>
""",
    "terms": """
<h2>القبول</h2>
<p>باستخدامك dheyaabbas.sbs فإنك تقبل هذه الشروط. إن لم تقبلها، يرجى عدم استخدام الموقع.</p>

<h2>المحتوى وحقوق الملكية</h2>
<p>المقالات وكتابات المشاريع والتصميم والشيفرة المصدرية المنشورة هنا هي عمل ضياء عباس ما لم يُذكر
غير ذلك. يجوز اقتباس مقاطع قصيرة مع رابط للصفحة الأصلية، ولا يجوز إعادة نشر المقالات كاملة أو
ترجمتها للنشر في مكان آخر أو تقديمها كعمل شخصي دون إذن كتابي.</p>
<p>أمثلة الكود داخل المقالات يمكن إعادة استخدامها بحرية في مشاريعك دون إسناد.</p>

<h2>الدقة</h2>
<p>تعكس المقالات فهم الكاتب وقت الكتابة وتُراجَع كلما تغيّر هذا الفهم. لا شيء هنا يُعد نصيحة
مهنية. قرارات هندسة البرمجيات تعتمد على السياق، والأمثلة هنا مبسّطة عن قصد.</p>

<h2>لا ضمان للاستمرارية</h2>
<p>يُقدَّم الموقع كما هو. قد يتوقف خلال الصيانة أو بعد حادث استضافة، ولا يوجد ضمان للوصول المتواصل.</p>

<h2>الرسائل والمشاركات</h2>
<p>يجب أن تكون الرسائل المرسلة عبر نموذج التواصل مشروعة وخالية من البرمجيات الخبيثة والبريد المزعج
والتحرش. الرسائل المخالفة تُحذف دون رد.</p>

<h2>الإعلانات</h2>
<p>المساحات الممولة، إن وُجدت، تُوسَم بوضوح «إعلان ممول» أو «Sponsored». لا يراجع المعلنون المحتوى
التحريري ولا يوافقون عليه ولا يؤثرون فيه، وتُفصح أي علاقة إعلانية على الصفحة التي يظهر فيها الإعلان.</p>

<h2>الروابط الخارجية</h2>
<p>روابط المواقع الأخرى تُقدَّم للاستئناس، ومحتواها وممارساتها خصوصيتها خارج سيطرة هذا الموقع.</p>

<h2>القانون الحاكم</h2>
<p>تخضع هذه الشروط للقوانين المعمول بها في الجمهورية اليمنية، دون prejudice بأي حقوق إلزامية لحماية
المستهلك قد تتمتع بها في مكان إقامتك.</p>

<h2>التواصل</h2>
<p>أسئلة عن هذه الشروط: <a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a>.</p>
""",
    "cookies": """
<h2>الخلاصة</h2>
<p>يستخدم هذا الموقع أقل عدد ممكن من ملفات تعريف الارتباط. لا تُضبَط ملفات إعلانية أو تحليلية إلا
إذا تمت الموافقة على Google AdSense وفُعِّلت.</p>

<h2>ما يُخزَّن في متصفحك</h2>
<table>
  <thead><tr><th>الاسم</th><th>النوع</th><th>الغرض</th><th>المدة</th></tr></thead>
  <tbody>
    <tr><td>رمز مصادقة Supabase</td><td>تخزين محلي</td><td>يبقي المدير مسجلاً في لوحة الإدارة، ولا يُنشأ للزوار العاديين.</td><td>حتى الخروج أو الانتهاء</td></tr>
    <tr><td><code>dheya:view:&lt;slug&gt;</code></td><td>تخزين الجلسة</td><td>يمنع احتساب المقال نفسه مرتين في زيارة واحدة.</td><td>حتى إغلاق تبويب المتصفح</td></tr>
  </tbody>
</table>

<h2>ملفات الإعلانات</h2>
<p>إذا تمت الموافقة على Google AdSense لاحقاً وفُعِّلت، فقد تضع Google ملفات لعرض الإعلانات
وقياسها. في هذه الحالة تُعرض ملاحظة موافقة قبل ضبط أي ملف إعلاني، وتُدرَج الملفات المستخدمة في هذه
الصفحة. الإعلانات <strong>غير مفعّلة حالياً</strong>.</p>

<h2>إدارة الملفات</h2>
<p>يمكنك مسح ملفات تعريف الارتباط أو حجبها من إعدادات متصفحك. حجب التخزين لا يمنعك من قراءة
المقالات، بل يؤثر فقط على الراحات الصغيرة المذكورة أعلاه.</p>

<h2>أسئلة</h2>
<p><a href="mailto:eng.deay@gmail.com">eng.deay@gmail.com</a></p>
""",
}


# ===========================================================================
# 404
# ===========================================================================
def not_found(lang):
    u = L[lang]
    if lang == "en":
        body = """
    <section class="section" style="padding-block:var(--sp-9)">
      <div class="wrap wrap-narrow">
        <span class="eyebrow">Error 404</span>
        <h1 class="display mt-5" style="font-size:clamp(2.5rem,7vw,4.5rem)">This page is not here.</h1>
        <p class="lede mt-5">The address may be mistyped, or the page may have moved. Nothing is broken
          beyond the link you followed.</p>
        <div class="cluster mt-6">
          <a class="btn btn--primary" href="/">Back to the home page</a>
          <a class="btn" href="/articles.html">Browse articles</a>
          <a class="btn btn--ghost" href="/search.html">Search the site</a>
        </div>
        <hr class="divider mt-7">
        <p class="tiny faint">If you followed a link from another site, that link is out of date — you
          are welcome to <a class="text-link" href="/contact.html">report it</a>.</p>
        <p class="tiny faint" dir="rtl" lang="ar" style="font-family:var(--font-arabic);margin-top:.6rem">
          هل تفضّل العربية؟ <a class="text-link" href="/ar/">انتقل إلى النسخة العربية</a>.
        </p>
      </div>
    </section>
"""
    else:
        body = """
    <section class="section" style="padding-block:var(--sp-9)">
      <div class="wrap wrap-narrow">
        <span class="eyebrow">خطأ 404</span>
        <h1 class="display mt-5" style="font-size:clamp(2rem,6vw,3.5rem)">هذه الصفحة غير موجودة.</h1>
        <p class="lede mt-5">قد يكون العنوان مكتوباً خطأً، أو نُقلت الصفحة. لا شيء معطوب سوى الرابط
          الذي تبعته.</p>
        <div class="cluster mt-6">
          <a class="btn btn--primary" href="/ar/">العودة إلى الرئيسية</a>
          <a class="btn" href="/ar/articles.html">تصفّح المقالات</a>
          <a class="btn btn--ghost" href="/ar/search.html">ابحث في الموقع</a>
        </div>
        <hr class="divider mt-7">
        <p class="tiny faint">إن كنت قد وصلت من رابط في موقع آخر، فالرابط قديم — ويسعدني
          <a class="text-link" href="/ar/contact.html">أن تبلّغني به</a>.</p>
        <p class="tiny faint" dir="ltr" lang="en" style="margin-top:.6rem">
          Prefer English? <a class="text-link" href="/">Go to the English site</a>.
        </p>
      </div>
    </section>
"""
    p = "/ar/404.html" if lang == "ar" else "/404.html"
    html = page(lang, None,
                "Page not found — Dheya Abbas" if lang == "en" else "الصفحة غير موجودة — ضياء عباس",
                "The requested page could not be found on dheyaabbas.sbs."
                if lang == "en" else "تعذّر العثور على الصفحة المطلوبة في dheyaabbas.sbs.",
                p, body)
    return html


# ===========================================================================
# BUILD
# ===========================================================================
def main():
    print("Generating DHEYA ABBAS site…")

    for lang, prefix in (("en", ""), ("ar", "ar/")):
        write(f"{prefix}index.html", home(lang))
        write(f"{prefix}articles.html", articles_page(lang))
        write(f"{prefix}article.html", article_page(lang))
        write(f"{prefix}categories.html", categories_page(lang))
        write(f"{prefix}search.html", search_page(lang))
        write(f"{prefix}projects.html", projects_page(lang))
        write(f"{prefix}project.html", project_detail(lang))
        write(f"{prefix}about.html", about_page(lang))
        write(f"{prefix}contact.html", contact_page(lang))
        for kind in ("privacy", "terms", "cookies"):
            write(f"{prefix}{kind}.html", legal_page(lang, kind))

    write("404.html", not_found("en"))
    write("ar/404.html", not_found("ar"))
    print("Done.")


if __name__ == "__main__":
    main()
