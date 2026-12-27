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
      sameAs: ["https://github.com/engdheya"],
    },
    publisher: { "@type": "Person", name: isAr ? "ضياء عباس" : "Dheya Abbas" },
    articleSection: category || undefined,
    wordCount: rawContent ? toPlainText(rawContent, 1e9).split(" ").filter(Boolean).length : undefined,
  };
  var ldJson = JSON.stringify(ld).replace(/</g, "\\u003c");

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
    // id="article-schema" is the id article.js looks for, so the browser code
    // updates THIS node instead of appending a second JSON-LD block.
    '<script type="application/ld+json" id="article-schema">' + ldJson + "</script>",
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

  return new Response(injectHead(stripSeoHead(html), buildSeoHead(article, lang, slug.trim())), { status: 200, headers: headers });
}

// Test helpers (harmless in production; used by tools/test_article_meta.mjs).
export { buildSeoHead, pickImages, stripSeoHead, toPlainText, fetchArticle };
