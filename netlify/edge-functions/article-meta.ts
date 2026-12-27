/* ==========================================================================
   DHEYA ABBAS — Netlify Edge Function: article-meta
   ---------------------------------------------------------------------------
   Purpose: give crawlers (Google, WhatsApp, Telegram, Facebook, X) the real,
   per-article SEO data in the FIRST HTML response, before any JavaScript.

   What it does — and nothing else:
     1. reads ?slug= and the language from the request path (/ar/... = Arabic)
     2. fetches that one published row from Supabase with the PUBLIC publishable
        key (read-only, protected by the existing RLS policy
        "articles: public reads published"); no service_role key is used here
        and no secret is exposed — this key already ships in assets/js/config.js
     3. replaces the SEO tags inside <head> of the static HTML that Netlify is
        about to serve, then returns it with the same body, scripts and styles
     4. unknown slug  -> real 404 + noindex
        missing slug  -> 301 to the articles index (never a fake article page)

   It does NOT touch the article system, the database, the admin UI, the design,
   or any existing JavaScript: the page still hydrates exactly as before and
   article.js keeps working on the tags written here.
   ========================================================================== */

const DEFAULT_SUPABASE_URL = "https://ktvgijwgefpuiskxavqt.supabase.co";
// Public publishable (anon) key — the same one already shipped to browsers in
// public/assets/js/config.js. RLS restricts it to published articles only.
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_1oT1PdCRxYKO4QPhXIIO7A_H9s4g5iE";
const DEFAULT_SITE_URL = "https://dheyaabbas.sbs";
const FALLBACK_IMAGE_PATH = "/assets/images/share-default.png";
const DEFAULT_IMAGE_ALT = {
  ar: "ضياء عباس — منصة تقنية شخصية",
  en: "Dheya Abbas — a personal technology publication",
};

function env(name, fallback) {
  try {
    if (globalThis.Netlify && globalThis.Netlify.env && typeof globalThis.Netlify.env.get === "function") {
      return globalThis.Netlify.env.get(name) || fallback;
    }
  } catch (_) { /* ignore */ }
  return fallback;
}

const SUPABASE_URL = env("SUPABASE_URL", DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
const PUBLISHABLE_KEY = env("SUPABASE_PUBLISHABLE_KEY", DEFAULT_PUBLISHABLE_KEY);
const SITE_URL = env("SITE_URL", DEFAULT_SITE_URL).replace(/\/+$/, "");

/* ---------------------------------------------------------------- helpers */

function esc(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Turn Markdown (or HTML) article body into a plain-text excerpt. */
function toPlainText(markdown, limit) {
  var text = String(markdown || "");
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/<[^>]+>/g, " ");
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, "");
  text = text.replace(/[*_~`>]+/g, "");
  text = text.replace(/^\s*[-+*]\s+/gm, "");
  text = text.replace(/^\s*\d+[.)]\s+/gm, "");
  text = text.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  text = text.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  var cut = text.slice(0, limit);
  var lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > limit * 0.6) cut = cut.slice(0, lastSpace);
  return cut.replace(/[\s,;:.،؛-]+$/, "") + "…";
}

function absoluteUrl(pathOrUrl) {
  if (!pathOrUrl) return SITE_URL + FALLBACK_IMAGE_PATH;
  var value = String(pathOrUrl).trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (value.indexOf("//") === 0) return "https:" + value;
  return SITE_URL + (value.charAt(0) === "/" ? value : "/" + value);
}

/**
 * WhatsApp and Facebook refuse WebP in og:image, so a .webp cover would give
 * an empty preview. Strategy: use the cover when it is a raster format every
 * scraper understands; otherwise put the site's branded 1200x630 card first
 * (always renders) and offer the cover as a second candidate.
 */
function pickImages(coverUrl) {
  var cover = coverUrl ? absoluteUrl(coverUrl) : "";
  var safe = /\.(jpe?g|png|gif)(\?|#|$)/i.test(cover);
  if (safe) return [cover];
  var fallback = SITE_URL + FALLBACK_IMAGE_PATH;
  return cover ? [fallback, cover] : [fallback];
}

function articlePath(lang, slug) {
  return (lang === "ar" ? "/ar/article.html" : "/article.html") + "?slug=" + encodeURIComponent(slug);
}

/* --------------------------------------------------------------- fetching */

// Tiny in-memory cache per edge instance: repeat views of the same article in
// the same region skip the database round-trip for half a minute. It holds a
// published row only, so a 30s ceiling keeps edits fresh enough.
const ROW_CACHE = new Map();
const ROW_TTL_MS = 30000;

async function fetchArticle(slug) {
  const hit = ROW_CACHE.get(slug);
  if (hit && Date.now() - hit.at < ROW_TTL_MS) return hit.article;
  var select = [
    "slug", "title_en", "title_ar", "excerpt_en", "excerpt_ar",
    "content_en", "content_ar", "cover_image_url", "cover_image_alt_en",
    "cover_image_alt_ar", "published_at", "updated_at", "reading_time_minutes",
    "categories(name_en,name_ar,slug)",
  ].join(",");
  var query = [
    "select=" + encodeURIComponent(select),
    "slug=eq." + encodeURIComponent(slug),
    "status=eq.published",
    "published_at=lte." + encodeURIComponent(new Date().toISOString()),
    "is_starter_example=eq.false",
    "limit=1",
  ].join("&");

  var res = await fetch(SUPABASE_URL + "/rest/v1/articles?" + query, {
    headers: {
      apikey: PUBLISHABLE_KEY,
      Authorization: "Bearer " + PUBLISHABLE_KEY,
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  var rows = await res.json();
  if (!Array.isArray(rows) || !rows.length) return null;
  if (ROW_CACHE.size > 200) ROW_CACHE.clear();
  ROW_CACHE.set(slug, { at: Date.now(), article: rows[0] });
  return rows[0];
}

/* ------------------------------------------------------------ head markup */

function buildSeoHead(article, lang, slug) {
  var isAr = lang === "ar";
  var title = (isAr ? article.title_ar : article.title_en) || article.title_en || article.title_ar || slug;
  var rawContent = isAr ? article.content_ar : article.content_en;
  var excerpt = (isAr ? article.excerpt_ar : article.excerpt_en) || (isAr ? article.excerpt_en : article.excerpt_ar) || toPlainText(rawContent, 155);
  if (!excerpt) excerpt = title;

  var canonical = SITE_URL + articlePath(lang, slug);
  var altLang = isAr ? "en" : "ar";
  var altUrl = SITE_URL + articlePath(altLang, slug);
  var images = pickImages(article.cover_image_url);
  var image = images[0];
  var imageAlt = (isAr ? article.cover_image_alt_ar : article.cover_image_alt_en) || title;
  var category = article.categories ? ((isAr ? article.categories.name_ar : article.categories.name_en) || article.categories.name_ar || article.categories.name_en || null) : null;

  var ld = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    description: excerpt,
    inLanguage: isAr ? "ar" : "en",
    datePublished: article.published_at || undefined,
    dateModified: article.updated_at || article.published_at || undefined,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    image: images,
    url: canonical,
    author: {
      "@type": "Person",
      name: isAr ? "ضياء عباس" : "Dheya Abbas",
      url: SITE_URL + (isAr ? "/ar/about.html" : "/about.html"),
    },
    publisher: { "@type": "Person", name: isAr ? "ضياء عباس" : "Dheya Abbas" },
    articleSection: category || undefined,
    wordCount: rawContent ? toPlainText(rawContent, 1e9).split(" ").filter(Boolean).length : undefined,
  };
  var ldJson = JSON.stringify(ld).replace(/</g, "\\u003c");

  // BreadcrumbList — same trail the page shows, so Google can render it.
  var crumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: isAr ? "الرئيسية" : "Home",
        item: SITE_URL + (isAr ? "/ar/" : "/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: isAr ? "المقالات" : "Articles",
        item: SITE_URL + (isAr ? "/ar/articles.html" : "/articles.html"),
      },
      { "@type": "ListItem", position: 3, name: title, item: canonical },
    ],
  };
  var crumbJson = JSON.stringify(crumbLd).replace(/</g, "\\u003c");

  // Only real covers are worth preloading; the fallback card is tiny.
  var isRealCover = image !== SITE_URL + FALLBACK_IMAGE_PATH;
  var imageOrigin = (function () {
    try { return new URL(image).origin; } catch (_) { return ""; }
  })();

  return [
    "<title>" + esc(title) + " — " + (isAr ? "ضياء عباس" : "Dheya Abbas") + "</title>",
    '<meta name="description" content="' + esc(excerpt) + '">',
    '<link rel="canonical" href="' + esc(canonical) + '">',
    '<link rel="alternate" hreflang="' + altLang + '" href="' + esc(altUrl) + '" data-hreflang>',
    '<link rel="alternate" hreflang="' + (isAr ? "ar" : "en") + '" href="' + esc(canonical) + '" data-hreflang>',
    '<link rel="alternate" hreflang="x-default" href="' + esc(SITE_URL + articlePath("en", slug)) + '">',
    '<meta property="og:site_name" content="Dheya Abbas">',
    '<meta property="og:type" content="article">',
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(excerpt) + '">',
    '<meta property="og:url" content="' + esc(canonical) + '">',
    '<meta property="og:locale" content="' + (isAr ? "ar_YE" : "en_GB") + '">',
    '<meta property="og:locale:alternate" content="' + (isAr ? "en_GB" : "ar_YE") + '">',
    '<meta property="og:image" content="' + esc(image) + '">',
    '<meta property="og:image:secure_url" content="' + esc(image) + '">',
    '<meta property="og:image:type" content="' + esc(/\.png(\?|#|$)/i.test(image) ? "image/png" : "image/jpeg") + '">',
    '<meta property="og:image:width" content="' + (image === SITE_URL + FALLBACK_IMAGE_PATH ? "1200" : "1500") + '">',
    '<meta property="og:image:height" content="' + (image === SITE_URL + FALLBACK_IMAGE_PATH ? "630" : "640") + '">',
    '<meta property="og:image:alt" content="' + esc(imageAlt) + '">',
    images[1] ? '<meta property="og:image" content="' + esc(images[1]) + '">' : "",
    article.published_at ? '<meta property="article:published_time" content="' + esc(article.published_at) + '">' : "",
    article.updated_at ? '<meta property="article:modified_time" content="' + esc(article.updated_at) + '">' : "",
    category ? '<meta property="article:section" content="' + esc(category) + '">' : "",
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(title) + '">',
    '<meta name="twitter:description" content="' + esc(excerpt) + '">',
    '<meta name="twitter:image" content="' + esc(image) + '">',
    '<meta name="twitter:image:alt" content="' + esc(imageAlt) + '">',
    // Large image previews in Google results, and a hint that this URL is indexable.
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">',
    isRealCover ? '<link rel="preload" as="image" href="' + esc(image) + '" fetchpriority="high">' : "",
    isRealCover && imageOrigin ? '<link rel="preconnect" href="' + esc(imageOrigin) + '" crossorigin>' : "",
    // id="article-schema" is the id article.js looks for, so the browser code
    // updates THIS node instead of appending a second JSON-LD block.
    '<script type="application/ld+json" id="article-schema">' + ldJson + "</script>",
    '<script type="application/ld+json" id="article-breadcrumbs">' + crumbJson + "</script>",
  ].filter(Boolean).join("\n  ");
}

function buildNotFoundHead(lang) {
  var isAr = lang === "ar";
  var title = isAr ? "لم يُعثر على المقال" : "Article not found";
  return [
    "<title>" + title + " — " + (isAr ? "ضياء عباس" : "Dheya Abbas") + "</title>",
    '<meta name="description" content="' + (isAr ? "هذا الرابط لا يطابق مقالاً منشوراً على الموقع." : "This URL does not match a published article on this site.") + '">',
    '<meta name="robots" content="noindex, nofollow">',
    '<meta name="googlebot" content="noindex, nofollow">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:type" content="website">',
    '<meta name="twitter:card" content="summary">',
  ].join("\n  ");
}

/* Strip the SEO tags that the static shell carries, so nothing duplicates or
   contradicts the article-specific values inserted below. */
function stripSeoHead(html) {
  return html
    .replace(/<title[^>]*>[\s\S]*?<\/title>\s*/gi, "")
    .replace(/<meta[^>]*(?:name|property)\s*=\s*["'](?:description|robots|googlebot|og:[^"']*|twitter:[^"']*|article:[^"']*)["'][^>]*>\s*/gi, "")
    .replace(/<link[^>]*rel\s*=\s*["']canonical["'][^>]*>\s*/gi, "")
    .replace(/<link[^>]*rel\s*=\s*["']alternate["'][^>]*>\s*/gi, "")
    .replace(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, "");
}

function injectHead(html, headMarkup) {
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, "  " + headMarkup + "\n</head>");
  return headMarkup + html;
}


/* ==========================================================================
   Markdown → HTML for the first server response
   --------------------------------------------------------------------------
   A compact mirror of public/assets/js/markdown.js so the article body exists
   in the HTML that reaches crawlers and no-JavaScript readers. Same rules:
   the safe subset only (headings shift one level because <h1> is the page
   title), link protocols validated, everything escaped. The browser script
   still re-renders the article exactly as before — this is the fallback that
   also happens to be what search engines index first.
   ========================================================================== */

var MD_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function mdEscape(s) {
  return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return MD_ESC[c]; });
}

function mdSafeUrl(url) {
  var u = String(url || "").trim();
  if (/^(https?:|mailto:)/i.test(u)) return mdEscape(u);
  if (/^\/(?!\/)/.test(u) || /^#/.test(u)) return mdEscape(u);
  return "#";
}

function mdInline(text) {
  var out = mdEscape(text);
  var stash = [];
  function keep(html) { stash.push(html); return "\u0000" + (stash.length - 1) + "\u0000"; }

  out = out.replace(/`([^`]+)`/g, function (_, code) { return keep("<code>" + code + "</code>"); });
  // images: ![alt](src)  — &quot; because the text is already escaped
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+?)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src, title) {
    return keep('<img src="' + mdSafeUrl(src.replace(/&amp;/g, "&")) + '" alt="' + alt + '"' +
      (title ? ' title="' + title + '"' : "") + ' loading="lazy" decoding="async">');
  });
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+?)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, txt, href, title) {
    var url = mdSafeUrl(href.replace(/&amp;/g, "&"));
    var ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return keep('<a href="' + url + '"' + (title ? ' title="' + title + '"' : "") + ext + ">" + txt + "</a>");
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/\u0000(\d+)\u0000/g, function (_, i) { return stash[+i]; });
  return out;
}

function mdRender(src) {
  var lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
  var html = [];
  var para = [];
  var i = 0;

  function flushPara() {
    if (!para.length) return;
    html.push("<p>" + mdInline(para.join(" ")) + "</p>");
    para = [];
  }

  while (i < lines.length) {
    var line = lines[i];

    if (!line.trim()) { flushPara(); i++; continue; }

    var fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      flushPara();
      var lang = fence[1], code = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) { code.push(lines[i]); i++; }
      i++;
      html.push("<pre><code" + (lang ? ' class="language-' + mdEscape(lang) + '"' : "") + ">" +
        mdEscape(code.join("\n")) + "</code></pre>");
      continue;
    }

    var h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flushPara();
      var level = h[1].length + 1; // # → h2: <h1> belongs to the page
      if (level > 4) level = 4;
      html.push("<h" + level + ">" + mdInline(h[2].trim()) + "</h" + level + ">");
      i++; continue;
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flushPara(); html.push("<hr>"); i++; continue; }

    if (/^\s*>\s?/.test(line)) {
      flushPara();
      var quote = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { quote.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
      html.push("<blockquote><p>" + quote.map(mdInline).join("<br>") + "</p></blockquote>");
      continue;
    }

    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      flushPara();
      var cells = function (l) { return l.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); };
      var head = cells(line), body = [];
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(cells(lines[i])); i++; }
      html.push('<div class="table-scroll"><table><thead><tr>' +
        head.map(function (c) { return "<th>" + mdInline(c) + "</th>"; }).join("") +
        "</tr></thead><tbody>" +
        body.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + mdInline(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
        "</tbody></table></div>");
      continue;
    }

    var ul = line.match(/^\s*[-*+]\s+(.*)$/);
    var ol = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      var ordered = !!ol, items = [];
      while (i < lines.length) {
        var m = ordered ? lines[i].match(/^\s*(\d+)[.)]\s+(.*)$/) : lines[i].match(/^\s*[-*+]\s+(.*)$/);
        if (m) { items.push(ordered ? m[2] : m[1]); i++; }
        else if (lines[i].trim() && /^\s{2,}/.test(lines[i])) { items[items.length - 1] += " " + lines[i].trim(); i++; }
        else break;
      }
      var tag = ordered ? "ol" : "ul";
      html.push("<" + tag + ">" + items.map(function (t) { return "<li>" + mdInline(t) + "</li>"; }).join("") + "</" + tag + ">");
      continue;
    }

    para.push(line.trim());
    i++;
  }
  flushPara();
  return html.join("\n");
}

/* -------------------------------------------------- server-rendered article */

var SR_LABELS = {
  ar: { articles: "المقالات", by: "بقلم", minutes: "دقيقة قراءة", tags: "الوسوم", author: "ضياء عباس", locale: "ar" },
  en: { articles: "Articles", by: "By", minutes: "min read", tags: "Tags", author: "Dheya Abbas", locale: "en-GB" },
};

function formatDate(iso, locale) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));
  } catch (_) { return String(iso).slice(0, 10); }
}

/**
 * Server-rendered article body. article.js replaces this whole block as soon as
 * the page hydrates, so nothing is duplicated in the live DOM; but search
 * engines, social crawlers and readers without JavaScript get the full text.
 */
function buildArticleBody(article, lang, slug) {
  var isAr = lang === "ar";
  var L = isAr ? SR_LABELS.ar : SR_LABELS.en;
  var title = (isAr ? article.title_ar : article.title_en) || article.title_en || article.title_ar || slug;
  var excerpt = (isAr ? article.excerpt_ar : article.excerpt_en) || "";
  var content = (isAr ? article.content_ar : article.content_en) || "";
  var category = article.categories ? ((isAr ? article.categories.name_ar : article.categories.name_en) || article.categories.name_ar || article.categories.name_en) : null;
  var cover = article.cover_image_url ? absoluteUrl(article.cover_image_url) : "";
  var coverAlt = (isAr ? article.cover_image_alt_ar : article.cover_image_alt_en) || title;
  var langPrefix = isAr ? "/ar" : "";

  return [
    '<div class="wrap"><nav class="breadcrumbs" aria-label="Breadcrumb">' +
      '<a href="' + langPrefix + '/articles.html">' + mdEscape(L.articles) + "</a>" +
      '<span aria-hidden="true">/</span><span>' + mdEscape(title) + "</span></nav></div>",
    '<header class="article-head"><div class="wrap wrap-narrow">' +
      (category ? '<span class="eyebrow">' + mdEscape(category) + "</span>" : "") +
      "<h1>" + mdEscape(title) + "</h1>" +
      (excerpt ? '<p class="article-head__lede">' + mdEscape(excerpt) + "</p>" : "") +
      '<div class="meta-line mt-5">' +
        "<span>" + mdEscape(L.by) + " " + mdEscape(L.author) + "</span>" +
        (article.published_at ? "<span>" + mdEscape(formatDate(article.published_at, L.locale)) + "</span>" : "") +
        (article.reading_time_minutes ? "<span>" + article.reading_time_minutes + " " + mdEscape(L.minutes) + "</span>" : "") +
      "</div></div></header>",
    cover ? '<div class="wrap"><figure class="article-cover"><img src="' + mdEscape(cover) + '" alt="' +
      mdEscape(coverAlt) + '" width="1500" height="640" fetchpriority="high" decoding="async"></figure></div>' : "",
    '<div class="wrap"><div class="article-layout"><article>' +
      '<div class="prose" data-article-prose>' + mdRender(content) + "</div>" +
      '<footer class="article-footer"><p class="tiny faint">' + mdEscape(L.articles) + ": " +
      mdEscape(category || L.tags) + "</p></footer>" +
      "</article></div></div>",
  ].filter(Boolean).join("\n");
}

/**
 * Replace the placeholder inside <div data-article> with the rendered article.
 * Depth-aware: finds the matching </div> of the container, so no orphan markup
 * from the loading skeleton is left behind.
 */
function injectArticleBody(html, bodyMarkup) {
  var open = /<div[^>]*\sdata-article(?:\s[^>]*)?>/i.exec(html);
  if (!open) return html;
  var start = open.index;
  var afterOpen = start + open[0].length;
  var depth = 1;
  var re = /<div\b[^>]*>|<\/div\s*>/gi;
  re.lastIndex = afterOpen;
  var m;
  while ((m = re.exec(html))) {
    depth += m[0].charAt(1) === "/" ? -1 : 1;
    if (depth === 0) {
      return html.slice(0, start) + open[0] + "\n" + bodyMarkup + "\n</div>" + html.slice(m.index + m[0].length);
    }
  }
  return html;
}

/* ---------------------------------------------------------------- handler */

export default async function handler(request, context) {
  var url = new URL(request.url);
  var lang = url.pathname.indexOf("/ar/") === 0 ? "ar" : "en";
  var slug = url.searchParams.get("slug");

  // No slug: this URL alone does not identify an article — never serve a page
  // that looks like one. Send the visitor (and the crawler) to the index.
  if (!slug || !slug.trim()) {
    return new Response(null, {
      status: 301,
      headers: { Location: (lang === "ar" ? "/ar/articles.html" : "/articles.html") },
    });
  }

  var base = await context.next();
  var contentType = base.headers.get("content-type") || "";
  if (!base.ok || contentType.indexOf("text/html") === -1) return base;

  var html = await base.text();
  var article = null;
  try {
    article = await fetchArticle(slug.trim());
  } catch (_) {
    article = null;
  }

  var headers = new Headers(base.headers);
  // The body is rewritten, so any origin validator / encoding header would be
  // wrong (and content-encoding would double-decode the text we just read).
  headers.delete("etag");
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("transfer-encoding");
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=0, must-revalidate");

  if (!article) {
    return new Response(injectHead(stripSeoHead(html), buildNotFoundHead(lang)), { status: 404, headers: headers });
  }

  var page = injectHead(stripSeoHead(html), buildSeoHead(article, lang, slug.trim()));
  page = injectArticleBody(page, buildArticleBody(article, lang, slug.trim()));
  return new Response(page, { status: 200, headers: headers });
}

// Test helpers (harmless in production; used by tools/test_article_meta.mjs).
export { buildSeoHead, buildArticleBody, mdRender, injectArticleBody, pickImages, stripSeoHead, toPlainText, fetchArticle };
