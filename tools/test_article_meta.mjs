#!/usr/bin/env node
/* ==========================================================================
   Local test harness for netlify/edge-functions/article-meta.ts
   ---------------------------------------------------------------------------
   Runs the REAL edge-function source (byte-identical copy, .mjs extension only)
   against the REAL static files in public/ and the REAL Supabase project, with
   a minimal stand-in for Netlify's `context` object.

   Usage:
     node tools/test_article_meta.mjs                        # run all checks
     node tools/test_article_meta.mjs --serve 8090           # serve like Netlify
     node tools/test_article_meta.mjs --url "/ar/article.html?slug=…"
   ========================================================================== */
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const SRC = path.join(ROOT, "netlify/edge-functions/article-meta.ts");
const TMP = path.join(ROOT, ".tmp-edge-test");

const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};

/* --- load the real function source, unchanged except for the extension ----- */
await mkdir(TMP, { recursive: true });
const copyPath = path.join(TMP, "article-meta.mjs");
await copyFile(SRC, copyPath);
const { default: handler } = await import("file://" + copyPath + "?t=" + Date.now());

/* --- minimal Netlify `context` stand-in ----------------------------------- */
const MIME = { ".html": "text/html; charset=UTF-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".xml": "application/xml", ".webmanifest": "application/manifest+json" };

async function staticResponse(pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC) || !existsSync(file)) {
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  }
  const body = await readFile(file);
  const ext = path.extname(file);
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": "public,max-age=0,must-revalidate",
      etag: '"local-test"',
    },
  });
}

// Netlify applies the clean-URL rewrite rules (/article -> /article.html)
const REWRITES = { "/article": "/article.html", "/ar/article": "/ar/article.html", "/articles": "/articles.html", "/ar/articles": "/ar/articles.html" };

async function run(urlString, extraHeaders = {}) {
  const url = new URL(urlString, "https://dheyaabbas.sbs");
  const request = new Request(url, { headers: extraHeaders });
  const context = {
    next: async () => staticResponse(REWRITES[url.pathname] || url.pathname),
    // the handler does not use the other context members
  };
  const res = await handler(request, context);
  return { res, body: await res.text() };
}

/* --- serve mode (mimics Netlify for browser/curl tests) ------------------ */
const servePort = getArg("--serve");
if (servePort) {
  createServer(async (req, res) => {
    const url = new URL(req.url, "https://dheyaabbas.sbs");
    const guarded = ["/article.html", "/ar/article.html", "/article", "/ar/article"];
    try {
      if (guarded.includes(url.pathname)) {
        const { res: out, body } = await run(req.url, { "user-agent": req.headers["user-agent"] || "" });
        res.writeHead(out.status, Object.fromEntries(out.headers));
        return res.end(body);
      }
      const file = await staticResponse(url.pathname);
      res.writeHead(file.status, Object.fromEntries(file.headers));
      res.end(Buffer.from(await file.arrayBuffer()));
    } catch (err) {
      res.writeHead(500, { "content-type": "text/plain" });
      res.end("edge error: " + err.message);
    }
  }).listen(Number(servePort), "0.0.0.0", () => console.log("serving on http://0.0.0.0:" + servePort));
}

const single = getArg("--url");
if (single) {
  const { res, body } = await run(single);
  console.log("status:", res.status);
  console.log("headers:", Object.fromEntries(res.headers));
  console.log(body.slice(0, 3000));
}

/* --- assertions ----------------------------------------------------------- */
if (!single && !servePort) {
  const SLUG = "10-signs-of-phishing-links";
  const results = [];
  const check = (name, pass, detail = "") => {
    results.push({ name, pass, detail });
    console.log((pass ? "PASS  " : "FAIL  ") + name + (detail ? "  — " + detail : ""));
  };
  const metaOf = (html, attr, key) => {
    const re = new RegExp(`<meta[^>]*${attr}=["']${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*content=["']([^"']*)["']`, "i");
    const m = html.match(re);
    return m ? m[1] : null;
  };
  const linkOf = (html, rel) => {
    const m = html.match(new RegExp(`<link[^>]*rel=["']${rel}["'][^>]*href=["']([^"']*)["']`, "i"));
    return m ? m[1] : null;
  };

  for (const lang of ["ar", "en"]) {
    const { res, body } = await run(`/${lang === "ar" ? "ar/" : ""}article.html?slug=${SLUG}`);
    const word = lang === "ar" ? "المشاهدات" : "Views";
    check(`[${lang}] HTTP 200`, res.status === 200, "status=" + res.status);
    check(`[${lang}] <title> is the article title`, /<title>[^<]*(روابط|الاحتيال|phishing|Phishing|links)/i.test(body), (body.match(/<title>([^<]*)</) || [])[1]);
    const desc = metaOf(body, "name", "description");
    check(`[${lang}] meta description is article-specific`, !!desc && desc.length > 60, (desc || "").slice(0, 70) + "…");
    const canonical = linkOf(body, "canonical");
    check(`[${lang}] canonical contains ?slug=`, !!canonical && canonical.includes("slug=" + SLUG), canonical);
    check(`[${lang}] og:type = article`, metaOf(body, "property", "og:type") === "article", metaOf(body, "property", "og:type"));
    check(`[${lang}] og:url = canonical`, metaOf(body, "property", "og:url") === canonical);
    check(`[${lang}] og:image is an absolute https URL`, /^https:\/\/.+\.(webp|jpe?g|png)$/i.test(metaOf(body, "property", "og:image") || ""), metaOf(body, "property", "og:image"));
    check(`[${lang}] twitter:card = summary_large_image`, metaOf(body, "name", "twitter:card") === "summary_large_image");
    check(`[${lang}] twitter:image matches og:image`, metaOf(body, "name", "twitter:image") === metaOf(body, "property", "og:image"));
    check(`[${lang}] twitter:title present`, !!metaOf(body, "name", "twitter:title"));
    check(`[${lang}] JSON-LD BlogPosting present`, /"@type":"BlogPosting"/.test(body));
    check(`[${lang}] hreflang pair present (data-hreflang kept for article.js)`, /hreflang="(ar|en)"[^>]*data-hreflang/.test(body));
    check(`[${lang}] no leftover generic shell title`, !/>(Article|مقال) — (Dheya Abbas|ضياء عباس)</.test(body));
    check(`[${lang}] page body/scripts untouched`, body.includes("/assets/js/article.js") && body.includes('data-article'));
    void word;
  }

  // Rich results: BreadcrumbList, robots directives, cover preload
  {
    const { body } = await run("/ar/article.html?slug=free-ai-tools-2027");
    const crumb = body.match(/<script type="application\/ld\+json" id="article-breadcrumbs">([\s\S]*?)<\/script>/);
    let parsed = null;
    try { parsed = crumb ? JSON.parse(crumb[1]) : null; } catch (_) {}
    check("breadcrumbs: JSON-LD present", !!crumb);
    check("breadcrumbs: valid BreadcrumbList with 3 items",
      parsed && parsed["@type"] === "BreadcrumbList" && parsed.itemListElement.length === 3,
      parsed ? parsed.itemListElement.map(i => i.name).join(" > ") : "n/a");
    check("breadcrumbs: last item points at the canonical article URL",
      parsed && parsed.itemListElement[2].item === "https://dheyaabbas.sbs/ar/article.html?slug=free-ai-tools-2027");
    check("robots: indexable with large image preview",
      /<meta name="robots" content="[^"]*index[^"]*max-image-preview:large/.test(body));
    check("performance: cover image preloaded", /<link rel="preload" as="image" href="[^"]*cover\.jpg"/.test(body));
    check("performance: storage origin preconnected", /<link rel="preconnect" href="https:\/\/[^"]*supabase\.co"/.test(body));
  }

  // Article BODY must be in the first HTML response (no JavaScript needed)
  {
    const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const [slug, lang, needle] of [
      ["10-signs-of-phishing-links", "ar", "علامات"],
      ["10-signs-of-phishing-links", "en", "phishing"],
      ["free-ai-tools-2027", "ar", "Perplexity"],
    ]) {
      const { body } = await run(`/${lang === "ar" ? "ar/" : ""}article.html?slug=${slug}`);
      const text = strip(body.split("<body", 2)[1] || "");
      const words = text.trim().split(/\s+/).length;
      check(`[${lang}/${slug}] body text in initial HTML (>400 words)`, words > 400, words + " words");
      check(`[${lang}/${slug}] contains article wording`, text.includes(needle));
      check(`[${lang}/${slug}] rendered inside data-article`, /<div[^>]*data-article[^>]*>[\s\S]*data-article-prose/.test(body));
      check(`[${lang}/${slug}] single <h1> in the markup`, (body.match(/<h1[\s>]/g) || []).length === 1);
    }
    // the HTML must stay well formed around the injection point
    const { body } = await run("/ar/article.html?slug=free-ai-tools-2027");
    check("injection keeps the page structure (scripts + footer intact)", body.includes("/assets/js/article.js") && body.includes("</footer>") && body.includes("</body>") && body.includes("</html>"));
  }

  // WebP cover (article #2): social scrapers refuse WebP, so the branded PNG
  // card must lead and the cover may follow as a second candidate.
  {
    const { body } = await run("/ar/article.html?slug=ai-knows-more-about-you-digital-footprint");
    const imgs = [...body.matchAll(/<meta property="og:image" content="([^"]+)"/g)].map((m) => m[1]);
    check("webp cover -> PNG card first", imgs[0] && imgs[0].endsWith("/assets/images/share-default.png"), imgs[0]);
    check("webp cover -> cover kept as second og:image", imgs[1] && imgs[1].endsWith(".webp"), imgs[1]);
    check("webp cover -> twitter:image follows the safe image", /name="twitter:image" content="[^"]*share-default\.png"/.test(body));
  }

  // 404 for an unknown slug
  {
    const { res, body } = await run("/ar/article.html?slug=no-such-article-xyz");
    check("unknown slug -> HTTP 404", res.status === 404, "status=" + res.status);
    check("unknown slug -> noindex", /name="robots" content="noindex/.test(body));
    check("unknown slug -> no article meta", !/"@type":"BlogPosting"/.test(body));
    check("unknown slug -> shell still served (JS renders not-found state)", body.includes("data-article"));
  }
  // draft/unpublished slug must 404 too (RLS blocks it; assert anyway)
  {
    const { res, body } = await run("/article.html?slug=this-is-a-draft-not-published");
    check("unpublished slug -> HTTP 404", res.status === 404, "status=" + res.status);
    check("unpublished slug -> no BlogPosting", !/"@type":"BlogPosting"/.test(body));
  }
  // no slug -> redirect to the index
  {
    const { res } = await run("/ar/article.html");
    check("missing slug -> 301 redirect", res.status === 301 && (res.headers.get("location") || "").endsWith("/ar/articles.html"), res.status + " " + res.headers.get("location"));
  }
  // clean-URL aliases
  {
    const { res, body } = await run("/article?slug=" + SLUG);
    check("/article?slug= (clean URL) also gets article meta", res.status === 200 && /"@type":"BlogPosting"/.test(body));
  }
  // other pages must be completely unaffected
  for (const p of ["/", "/ar/", "/articles.html", "/about.html", "/admin/index.html"]) {
    const { res, body } = await run(p);
    check(`unaffected page ${p}`, res.status !== 404 && !body.includes('"@type":"BlogPosting"'));
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  await writeFile(path.join(TMP, "results.json"), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}
