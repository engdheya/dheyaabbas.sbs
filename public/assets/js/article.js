/* ==========================================================================
   DHEYA ABBAS — article.js
   Single article view: fetch by ?slug=, render Markdown safely, update
   document metadata (title, description, canonical, hreflang, OG, JSON-LD),
   build the share actions, the small table of contents and related articles.
   ========================================================================== */
(function (D) {
  'use strict';

  var ui = D.ui, db = D.db, md = D.markdown;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k, v) { return D.i18n.t(k, v); };
  var esc = md.escape;

  function setMeta(selector, attr, value) {
    var el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  }

  function applySeo(article, slug) {
    var title = D.i18n.pick('title', article);
    var desc = D.i18n.pick('excerpt', article) || md.toText(D.i18n.pick('content', article), 155);
    var path = (lang === 'ar' ? '/ar/article.html' : '/article.html') + '?slug=' + encodeURIComponent(slug);
    var canonical = ui.absolute(path);
    var altPath = (lang === 'ar' ? '/article.html' : '/ar/article.html') + '?slug=' + encodeURIComponent(slug);

    document.title = title + ' — Dheya Abbas';
    setMeta('meta[name="description"]', 'content', desc);
    setMeta('link[rel="canonical"]', 'href', canonical);
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[property="og:url"]', 'content', canonical);
    setMeta('meta[property="og:type"]', 'content', 'article');
    setMeta('meta[property="og:locale"]', 'content', lang === 'ar' ? 'ar_YE' : 'en_GB');
    setMeta('meta[name="twitter:title"]', 'content', title);
    setMeta('meta[name="twitter:description"]', 'content', desc);
    if (article.cover_image_url) {
      setMeta('meta[property="og:image"]', 'content', article.cover_image_url);
      setMeta('meta[name="twitter:image"]', 'content', article.cover_image_url);
      setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image');
    }
    document.querySelectorAll('link[data-hreflang]').forEach(function (l) {
      var code = l.getAttribute('hreflang');
      l.href = ui.absolute(code === 'ar' ? altPath : path);
    });
    // The language switch must land on the translated counterpart
    ui.initLangSwitch(altPath);
  }

  function applyStructuredData(article, slug) {
    var path = (lang === 'ar' ? '/ar/article.html' : '/article.html') + '?slug=' + encodeURIComponent(slug);
    var url = ui.absolute(path);
    var data = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: D.i18n.pick('title', article),
      description: D.i18n.pick('excerpt', article),
      inLanguage: lang === 'ar' ? 'ar' : 'en',
      datePublished: article.published_at,
      dateModified: article.updated_at || article.published_at,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      author: {
        '@type': 'Person',
        name: lang === 'ar' ? 'ضياء عباس' : 'Dheya Abbas',
        url: ui.absolute('/' + (lang === 'ar' ? 'ar/' : '') + 'about.html')
      },
      publisher: {
        '@type': 'Person',
        name: lang === 'ar' ? 'ضياء عباس' : 'Dheya Abbas'
      },
      keywords: (article.tags || []).map(function (tg) { return D.i18n.pick('name', tg); }).join(', '),
      articleSection: article.category ? D.i18n.pick('name', article.category) : undefined,
      wordCount: ui.wordCount(D.i18n.pick('content', article))
    };
    if (article.cover_image_url) data.image = article.cover_image_url;

    var script = document.getElementById('article-schema');
    if (!script) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'article-schema';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(data);

    // BreadcrumbList is also rendered by the edge function (id
    // "article-breadcrumbs"). Update that node instead of adding a second one.
    var crumbs = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem', position: 1,
          name: lang === 'ar' ? 'الرئيسية' : 'Home',
          item: ui.absolute('/' + (lang === 'ar' ? 'ar/' : ''))
        },
        {
          '@type': 'ListItem', position: 2,
          name: t('articles.title'),
          item: ui.absolute('/' + (lang === 'ar' ? 'ar/' : '') + 'articles.html')
        },
        {
          '@type': 'ListItem', position: 3,
          name: D.i18n.pick('title', article),
          item: url
        }
      ]
    };
    var crumbScript = document.getElementById('article-breadcrumbs');
    if (!crumbScript) {
      crumbScript = document.createElement('script');
      crumbScript.type = 'application/ld+json';
      crumbScript.id = 'article-breadcrumbs';
      document.head.appendChild(crumbScript);
    }
    crumbScript.textContent = JSON.stringify(crumbs);
  }

  function renderToc(headings, container) {
    if (!container) return;
    if (!headings.length) { container.hidden = true; return; }
    container.hidden = false;
    container.innerHTML = '<h2>' + esc(t('article.toc')) + '</h2><ul class="tag-row" style="display:grid;gap:.4rem;list-style:none">' +
      headings.map(function (h) {
        return '<li style="padding-inline-start:' + ((h.level - 2) * 0.7) + 'rem">' +
          '<a href="#" data-toc="' + esc(h.text) + '" style="border:0;padding:0;color:var(--ink-dim);font-size:var(--fs-200)">' +
          esc(h.text) + '</a></li>';
      }).join('') + '</ul>';

        // Give rendered headings stable ids so the TOC can scroll to them
    container.querySelectorAll('[data-toc]').forEach(function (a) {
      var target = a.getAttribute('data-toc').toLowerCase().replace(/\s+/g, '-');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var headingsEls = document.querySelectorAll('.prose h2, .prose h3, .prose h4');
        for (var i = 0; i < headingsEls.length; i++) {
          if (headingsEls[i].textContent.trim().toLowerCase().replace(/\s+/g, '-') === target) {
            headingsEls[i].setAttribute('tabindex', '-1');
            headingsEls[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
            headingsEls[i].focus({ preventScroll: true });
            break;
          }
        }
      });
    });
  }

  function renderShare(article, slug) {
    var url = ui.absolute((lang === 'ar' ? '/ar/article.html' : '/article.html') + '?slug=' + encodeURIComponent(slug));
    var title = D.i18n.pick('title', article);
    var row = document.querySelector('[data-share]');
    if (!row) return;

    row.innerHTML =
      '<a class="share-btn" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(title) +
        '&url=' + encodeURIComponent(url) + '" target="_blank" rel="noopener noreferrer">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-7 8 8.2 12h-6.4l-5-7.3L5.9 22H2.8l7.5-8.6L2.3 2h6.6l4.5 6.6L18.9 2Zm-1.1 18h1.7L7.3 3.9H5.5L17.8 20Z"/></svg>' +
        esc(t('article.shareX')) + '</a>' +
      '<a class="share-btn" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url) +
        '" target="_blank" rel="noopener noreferrer">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm6 0h3.8v1.7h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.4c0-1.3-.02-3-1.82-3-1.83 0-2.1 1.43-2.1 2.9V21H9V9Z"/></svg>' +
        esc(t('article.shareLinkedIn')) + '</a>' +
      '<a class="share-btn" href="https://wa.me/?text=' + encodeURIComponent(title + ' ' + url) +
        '" target="_blank" rel="noopener noreferrer">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.4A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.4-5.9c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.1-.2 0-.4.1-.5l.5-.6c.1-.2.1-.3 0-.4l-.7-1.7c-.2-.4-.3-.4-.5-.4h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.9 4.5 4 .6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.3-.2Z"/></svg>' +
        esc(t('article.shareWhatsApp')) + '</a>' +
      '<a class="share-btn" href="mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(url) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/></svg>' +
        esc(t('article.shareEmail')) + '</a>' +
      '<button type="button" class="share-btn" data-copy>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a2 2 0 0 0-2 2v9"/></svg>' +
        '<span data-copy-label>' + esc(t('article.copyLink')) + '</span></button>';

    var copyBtn = row.querySelector('[data-copy]');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        ui.copy(url).then(function () {
          row.querySelector('[data-copy-label]').textContent = t('common.copied');
          ui.toast(t('common.copied'), 'success');
          setTimeout(function () {
            row.querySelector('[data-copy-label]').textContent = t('article.copyLink');
          }, 2200);
        }).catch(function () {
          window.prompt(t('article.copyLink'), url);
        });
      });
    }
  }

  function renderRelated(article) {
    var el = document.querySelector('[data-related]');
    if (!el) return;
    db.getRelatedArticles(article, 3).then(function (rows) {
      if (!rows.length) { el.hidden = true; return; }
      el.innerHTML = '<h2>' + esc(t('common.related')) + '</h2>' +
        '<div class="card-grid">' + rows.map(function (a) {
          return '<article class="card">' +
            '<h3 class="card__title"><a href="' + D.articles.articleHref(a.slug) + '">' +
              esc(D.i18n.pick('title', a)) + '</a></h3>' +
            '<p class="card__excerpt">' + esc(D.i18n.pick('excerpt', a)) + '</p>' +
            '<div class="card__meta">' + esc(D.i18n.formatDate(a.published_at)) + '</div>' +
          '</article>';
        }).join('') + '</div>';
    }).catch(function () { el.hidden = true; });
  }

  function renderAdBottom() {
    D.ads.render('article_bottom', document.querySelector('[data-ad="article_bottom"]'));
    D.ads.render('article_inline', document.querySelector('[data-ad="article_inline"]'), { insertAfter: '[data-article-prose] p:nth-of-type(3)' });
  }

  function showNotFound(main) {
    document.title = t('article.notFoundTitle') + ' — Dheya Abbas';
    main.innerHTML = ui.state({
      title: t('article.notFoundTitle'),
      body: t('article.notFoundBody'),
      actionHref: lang === 'ar' ? '/ar/articles.html' : '/articles.html',
      actionLabel: t('article.backToArticles')
    });
  }

  /**
   * The server already delivered the full article. Only the optional extras
   * (contents list, share buttons, related posts) depend on the database, so a
   * failure must never replace readable text with an error screen.
   */
  function markDegraded(main) {
    if (main.querySelector('[data-degraded]')) return;
    var box = document.createElement('div');
    box.className = 'wrap';
    box.setAttribute('data-degraded', '');
    box.innerHTML = '<p class="form-status small" data-state="info" role="status">' +
      esc(t('article.degradedNote')) + '</p>';
    main.insertBefore(box, main.firstChild);
  }

  function init() {
    var main = document.querySelector('[data-article]');
    if (!main) return;

    var slug = new URLSearchParams(location.search).get('slug');
    if (!slug) { showNotFound(main); return; }

    // Detect the server-rendered body (Netlify Edge Function) and never blank
    // it while the enhancement request is in flight: on a slow or blocked
    // network the reader keeps the full article instead of a loading skeleton.
    var serverRendered = !!main.querySelector('[data-article-prose]');
    if (!serverRendered) main.innerHTML = ui.skeleton(6, true);

    db.getArticleBySlug(slug)
      .then(function (article) {
        if (!article) { showNotFound(main); return; }

        db.getArticleTags(article.id).then(function (tags) {
          article.tags = tags;
          paint(main, article, slug);
        }).catch(function () {
          article.tags = [];
          paint(main, article, slug);
        });
      })
      .catch(function (err) {
        console.warn('[dheya] article load failed', err);
        if (serverRendered) { markDegraded(main); return; }
        ui.errorState(main, init);
      });
  }

  function paint(main, article, slug) {
    var title = D.i18n.pick('title', article);
    var content = D.i18n.pick('content', article);
    var headings = md.headings(content);
    var crumbHref = lang === 'ar' ? '/ar/articles.html' : '/articles.html';

    var sampleBanner = article._previewSample
      ? '<div class="wrap"><p class="form-status small" data-state="info" role="status">' +
          esc(t('article.layoutSampleNote')) + '</p></div>'
      : '';

    main.innerHTML = sampleBanner +
      '<div class="wrap">' +
        '<nav class="breadcrumbs" aria-label="Breadcrumb">' +
          '<a href="' + crumbHref + '">' + esc(t('articles.title')) + '</a>' +
          '<span aria-hidden="true">/</span>' +
          '<span>' + esc(title) + '</span>' +
        '</nav>' +
      '</div>' +

      '<header class="article-head"><div class="wrap wrap-narrow">' +
        '<span class="eyebrow">' + esc(ui.categoryName(article.category) || t('common.published')) + '</span>' +
        '<h1>' + esc(title) + '</h1>' +
        (D.i18n.pick('excerpt', article)
          ? '<p class="article-head__lede">' + esc(D.i18n.pick('excerpt', article)) + '</p>' : '') +
        '<div class="meta-line mt-5">' +
          '<span>' + esc(t('common.by')) + ' ' + esc(lang === 'ar' ? 'ضياء عباس' : 'Dheya Abbas') + '</span>' +
          (article.published_at ? '<span>' + esc(D.i18n.formatDate(article.published_at)) + '</span>' : '') +
          '<span>' + article.reading_time_minutes + ' ' + esc(t('common.minutes')) + '</span>' +
        '</div>' +
      '</div></header>' +

      (article.cover_image_url
        ? '<div class="wrap"><figure class="article-cover">' +
            '<img src="' + esc(article.cover_image_url) + '" alt="' +
              esc(D.i18n.pick('cover_image_alt', article) || title) +
            '" width="1500" height="640" fetchpriority="high" decoding="async">' +
          '</figure></div>'
        : '') +

      '<div class="wrap"><div class="article-layout">' +
        '<article>' +
          '<div class="prose" data-article-prose>' + md.render(content) + '</div>' +
          '<div class="ad-slot" data-ad="article_bottom" hidden></div>' +
          '<footer class="article-footer">' +
            (article.tags && article.tags.length
              ? '<p class="label mb-0">' + esc(t('common.tags')) + '</p>' +
                '<ul class="tag-row mt-3">' + article.tags.map(function (tg) {
                  return '<li><a href="' + (lang === 'ar' ? '/ar/search.html' : '/search.html') + '?q=' +
                    encodeURIComponent(D.i18n.pick('name', tg)) + '">' + esc(D.i18n.pick('name', tg)) + '</a></li>';
                }).join('') + '</ul>'
              : '') +
            '<div class="share-row mt-5" data-share></div>' +
          '</footer>' +
        '</article>' +
        '<aside class="article-side">' +
          '<div data-toc hidden></div>' +
          '<div><h2>' + esc(t('article.details')) + '</h2>' +
            '<dl class="stack tiny" style="margin:0">' +
              (article.category ? '<div><dt class="faint">' + esc(t('article.category')) + '</dt><dd style="margin:0">' +
                esc(ui.categoryName(article.category)) + '</dd></div>' : '') +
              '<div><dt class="faint">' + esc(t('article.readTime')) + '</dt><dd style="margin:0">' +
                article.reading_time_minutes + ' ' + esc(t('common.minutes')) + '</dd></div>' +
              // Rendered hidden: it is only revealed once the database counter
              // returns a real total. See the registerView call below.
              '<div data-view-stat hidden><dt class="faint">' + esc(t('article.views')) + '</dt><dd style="margin:0" class="tnum">' +
                '<span data-view-total></span></dd></div>' +
            '</dl>' +
          '</div>' +
          '<div class="ad-slot ad-slot--sidebar" data-ad="sidebar" hidden></div>' +
        '</aside>' +
      '</div></div>' +

      '<div class="wrap"><section class="related" data-related hidden></section></div>';

    if (!article._previewSample) {
      applySeo(article, slug);
      applyStructuredData(article, slug);
    } else {
      document.title = t('article.layoutSampleTitle') + ' — Dheya Abbas';
      var robots = document.querySelector('meta[name="robots"]');
      if (!robots) {
        robots = document.createElement('meta');
        robots.setAttribute('name', 'robots');
        document.head.appendChild(robots);
      }
      robots.setAttribute('content', 'noindex, nofollow');
    }
    renderToc(headings, main.querySelector('[data-toc]'));
    renderShare(article, slug);
    renderRelated(article);
    renderAdBottom();
    ui.initReveal();

    // Views are a real count of rows in article_view_events, produced by the
    // database counter (one row per visitor per day). Nothing is estimated and
    // no placeholder figure is ever shown: if the counter returns no positive
    // number — zero, null, or a failed call — the whole row is removed from the
    // page instead of displaying "0", a dash or a fixed value.
    db.registerView(slug).then(function (total) {
      var row = document.querySelector('[data-view-stat]');
      var el = document.querySelector('[data-view-total]');
      if (!row || !el) return;
      if (typeof total === 'number' && total > 0) {
        el.textContent = total.toLocaleString(lang === 'ar' ? 'ar' : 'en-GB');
        row.hidden = false;
      } else {
        row.remove();
      }
    }).catch(function () {
      var row = document.querySelector('[data-view-stat]');
      if (row) row.remove();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
