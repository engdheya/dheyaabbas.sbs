/* ==========================================================================
   DHEYA ABBAS — articles.js
   Article listings: home page sections (featured / latest) and the paginated
   articles archive with category filtering and sorting.
   ========================================================================== */
(function (D) {
  'use strict';

  var ui = D.ui, db = D.db;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k, v) { return D.i18n.t(k, v); };
  var esc = function (s) { return D.markdown.escape(s); };

  function articleHref(slug) {
    return (lang === 'ar' ? '/ar/article.html' : '/article.html') + '?slug=' + encodeURIComponent(slug);
  }

  function coverFor(a) {
    if (a.cover_image_url) {
      return '<img src="' + esc(a.cover_image_url) + '" alt="' +
        esc(D.i18n.pick('cover_image_alt', a) || D.i18n.pick('title', a)) +
        '" loading="lazy" decoding="async" width="800" height="600">';
    }
    return editorialPlaceholder(D.i18n.pick('title', a));
  }

  /** Deterministic editorial placeholder — no fake project imagery, just type. */
  function editorialPlaceholder(title) {
    var words = String(title || '').split(/\s+/).slice(0, 3).join(' ');
    return '<div class="ph" aria-hidden="true" style="height:100%;display:grid;place-items:center;padding:1rem;' +
      'background:radial-gradient(circle at 70% 20%, rgba(167,139,250,0.14), transparent 60%), var(--bg-raised);">' +
      '<span style="font-family:var(--font-serif);font-size:clamp(1rem,3vw,1.6rem);color:var(--ink-faint);' +
      'text-align:center;line-height:1.3">' + esc(words) + '</span></div>';
  }

  function meta(a) {
    var cat = ui.categoryName(a.category);
    var parts = [];
    if (cat) parts.push(esc(cat));
    parts.push(esc(D.i18n.formatDate(a.published_at)));
    parts.push(a.reading_time_minutes + ' ' + esc(t('common.minutes')));
    return '<div class="meta-line">' + parts.map(function (p) { return '<span>' + p + '</span>'; }).join('') + '</div>';
  }

  /* ---------------- home: featured + latest ---------------------------- */
  function initHome() {
    var featuredEl = document.querySelector('[data-featured-article]');
    var latestEl = document.querySelector('[data-latest-articles]');
    if (!featuredEl && !latestEl) return;

    if (featuredEl) featuredEl.innerHTML = ui.skeleton(1, true);

    db.listArticles({ limit: 1, featured: true })
      .then(function (res) {
        if (res.rows.length) return res;
        return db.listArticles({ limit: 1 }); // fall back to the newest article
      })
      .then(function (res) {
        if (!res.rows.length) {
          if (featuredEl) {
            ui.emptyState(featuredEl, {
              title: t('state.emptyTitle'),
              body: t('state.emptyBody')
            });
            if (res.preview) ui.previewNotice(featuredEl);
          }
          return;
        }
        var a = res.rows[0];
        if (!featuredEl) return;
        featuredEl.innerHTML =
          '<article class="feature reveal">' +
            '<a class="feature__media" href="' + articleHref(a.slug) + '" tabindex="-1" aria-hidden="true">' +
              coverFor(a) +
            '</a>' +
            '<div>' +
              '<span class="eyebrow">' + esc(D.i18n.pick('name', a.category) || t('articles.all')) + '</span>' +
              '<h2 class="feature__title"><a href="' + articleHref(a.slug) + '">' + esc(D.i18n.pick('title', a)) + '</a></h2>' +
              '<p class="feature__excerpt">' + esc(D.i18n.pick('excerpt', a)) + '</p>' +
              meta(a) +
              '<p class="mt-5"><a class="arrow-link" href="' + articleHref(a.slug) + '">' + esc(t('common.readMore')) +
                ' <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></a></p>' +
            '</div>' +
          '</article>';
        ui.initReveal();
        if (res.preview) ui.previewNotice(featuredEl);
      })
      .catch(function (err) {
        console.warn('[dheya] featured article failed', err);
        if (featuredEl) ui.errorState(featuredEl, initHome);
      });

    if (latestEl) {
      latestEl.innerHTML = ui.skeleton(3, false);
      db.listArticles({ limit: 5 })
        .then(function (res) {
          if (!res.rows.length) {
            ui.emptyState(latestEl, { title: t('state.emptyTitle'), body: t('state.emptyBody') });
            if (res.preview) ui.previewNotice(latestEl);
            return;
          }
          latestEl.innerHTML = '<div class="post-list">' + res.rows.map(function (a) {
            return '<article class="post-row reveal">' +
              '<div class="post-row__meta">' + esc(D.i18n.formatDate(a.published_at)) + '</div>' +
              '<div>' +
                '<h3 class="post-row__title"><a href="' + articleHref(a.slug) + '">' + esc(D.i18n.pick('title', a)) + '</a></h3>' +
                '<p class="post-row__desc">' + esc(D.i18n.pick('excerpt', a)) + '</p>' +
              '</div>' +
              '<div class="post-row__cat">' + esc(ui.categoryName(a.category) || t('common.published')) + '</div>' +
            '</article>';
          }).join('') + '</div>';
          ui.initReveal();
          if (res.preview) ui.previewNotice(latestEl);
        })
        .catch(function (err) {
          console.warn('[dheya] latest articles failed', err);
          ui.errorState(latestEl, initHome);
        });
    }
  }

  /* ---------------- archive page --------------------------------------- */
  function initArchive() {
    var listEl = document.querySelector('[data-article-list]');
    if (!listEl) return;

    var countEl = document.querySelector('[data-article-count]');
    var filtersEl = document.querySelector('[data-category-filters]');
    var sortEl = document.querySelector('[data-sort]');
    var moreBtn = document.querySelector('[data-load-more]');

    var pageSize = 10;
    var state = { offset: 0, category: '', order: 'newest', loading: false, done: false };

    function params() {
      var sp = new URLSearchParams(location.search);
      return { category: sp.get('category') || '', q: sp.get('q') || '' };
    }

    function load(reset) {
      if (state.loading) return;
      state.loading = true;
      if (reset) {
        state.offset = 0; state.done = false;
        listEl.innerHTML = ui.skeleton(4, false);
        if (moreBtn) moreBtn.hidden = true;
      } else if (moreBtn) {
        moreBtn.disabled = true;
        moreBtn.textContent = t('common.loading');
      }

      db.listArticles({
        limit: pageSize, offset: state.offset,
        categorySlug: state.category || null,
        order: state.order
      }).then(function (res) {
        var rows = res.rows;
        if (reset) listEl.innerHTML = '';

        if (!rows.length && state.offset === 0) {
          ui.emptyState(listEl, {
            title: state.category ? t('articles.noMatch') : t('state.emptyTitle'),
            body: state.category ? '' : t('state.emptyBody')
          });
          if (countEl) countEl.textContent = '';
        } else {
          var html = rows.map(function (a) {
            return '<article class="post-row reveal">' +
              '<div class="post-row__meta">' + esc(D.i18n.formatDate(a.published_at)) + '</div>' +
              '<div>' +
                '<h3 class="post-row__title"><a href="' + articleHref(a.slug) + '">' + esc(D.i18n.pick('title', a)) + '</a></h3>' +
                '<p class="post-row__desc">' + esc(D.i18n.pick('excerpt', a)) + '</p>' +
              '</div>' +
              '<div class="post-row__cat">' + esc(ui.categoryName(a.category)) + '</div>' +
            '</article>';
          }).join('');
          listEl.insertAdjacentHTML('beforeend', html);
          ui.initReveal();
        }

        if (countEl) countEl.textContent = t('articles.count', { n: res.total });

        state.offset += rows.length;
        state.done = state.offset >= res.total || rows.length < pageSize;
        if (moreBtn) {
          moreBtn.hidden = state.done;
          moreBtn.disabled = false;
          moreBtn.textContent = t('common.viewAll');
        }
        if (res.preview) ui.previewNotice(listEl);
      }).catch(function (err) {
        console.warn('[dheya] article list failed', err);
        if (state.offset === 0) ui.errorState(listEl, function () { load(true); });
        if (moreBtn) { moreBtn.disabled = false; moreBtn.textContent = t('common.retry'); }
      }).then(function () {
        state.loading = false;
      });
    }

    function renderFilters(categories) {
      if (!filtersEl) return;
      var current = state.category;
      var html = '<button type="button" class="chip" data-cat="" aria-pressed="' + (current === '' ? 'true' : 'false') + '">' +
        esc(t('articles.all')) + '</button>';
      html += categories.map(function (c) {
        return '<button type="button" class="chip" data-cat="' + esc(c.slug) + '" aria-pressed="' +
          (current === c.slug ? 'true' : 'false') + '">' + esc(D.i18n.pick('name', c)) + '</button>';
      }).join('');
      filtersEl.innerHTML = html;

      filtersEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cat]');
        if (!btn) return;
        state.category = btn.dataset.cat;
        filtersEl.querySelectorAll('.chip').forEach(function (c) {
          c.setAttribute('aria-pressed', String(c === btn));
        });
        var url = new URL(location.href);
        if (state.category) url.searchParams.set('category', state.category);
        else url.searchParams.delete('category');
        history.replaceState(null, '', url);
        load(true);
      });
    }

    var p = params();
    state.category = p.category;

    db.getCategories().then(renderFilters).catch(function () { /* filters are optional */ });
    load(true);

    if (sortEl) {
      sortEl.addEventListener('change', function () {
        state.order = sortEl.value;
        load(true);
      });
    }
    if (moreBtn) {
      moreBtn.addEventListener('click', function () { load(false); });
    }
  }

  /* ---------------- related + category list ---------------------------- */
  function initCategoryList() {
    var el = document.querySelector('[data-category-list]');
    if (!el) return;
    el.innerHTML = ui.skeleton(4, false);

    Promise.all([db.getCategories(), db.getCategoryCounts()])
      .then(function (res) {
        var categories = res[0], counts = res[1];
        if (!categories.length) { ui.emptyState(el); return; }

        var hrefBase = lang === 'ar' ? '/ar/articles.html' : '/articles.html';
        el.innerHTML = '<div class="cat-list">' + categories.map(function (c, i) {
          var n = counts[c.slug] || 0;
          return '<a class="cat-list__item reveal" href="' + hrefBase + '?category=' + esc(c.slug) + '">' +
            '<span class="cat-list__num">' + String(i + 1).padStart(2, '0') + '</span>' +
            '<span><span class="cat-list__name">' + esc(D.i18n.pick('name', c)) + '</span>' +
              (D.i18n.pick('description', c)
                ? '<span class="tiny faint" style="display:block;margin-top:.2rem">' + esc(D.i18n.pick('description', c)) + '</span>'
                : '') +
            '</span>' +
            '<span class="cat-list__count">' + (n ? n : '—') + '</span>' +
          '</a>';
        }).join('') + '</div>';
        ui.initReveal();
      })
      .catch(function (err) {
        console.warn('[dheya] categories failed', err);
        ui.errorState(el, initCategoryList);
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initHome();
    initArchive();
    initCategoryList();
  });

  D.articles = { articleHref: articleHref, coverFor: coverFor, editorialPlaceholder: editorialPlaceholder };
})(window.DHEYA = window.DHEYA || {});
