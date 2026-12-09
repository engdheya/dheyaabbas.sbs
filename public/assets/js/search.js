/* ==========================================================================
   DHEYA ABBAS — search.js
   Search page. Query comes from ?q= (so results are linkable and shareable),
   input is debounced, and results degrade to a helpful state on failure.
   ========================================================================== */
(function (D) {
  'use strict';

  var ui = D.ui, db = D.db, md = D.markdown;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k, v) { return D.i18n.t(k, v); };
  var esc = md.escape;

  function init() {
    var form = document.querySelector('[data-search-form]');
    var input = document.querySelector('[data-search-input]');
    var results = document.querySelector('[data-search-results]');
    var heading = document.querySelector('[data-search-heading]');
    var hint = document.querySelector('[data-search-hint]');
    if (!form || !input || !results) return;

    var timer = null;
    var lastQuery = '';

    function highlight(text, term) {
      var safe = esc(text);
      if (!term) return safe;
      var pattern = esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        return safe.replace(new RegExp('(' + pattern + ')', 'gi'), '<mark style="background:var(--violet-wash);color:inherit;border-bottom:1px solid var(--violet)">$1</mark>');
      } catch (e) { return safe; }
    }

    function run(q, pushState) {
      q = String(q || '').trim();
      if (q === lastQuery) return;
      lastQuery = q;

      if (q.length < 2) {
        results.innerHTML = '';
        if (heading) heading.hidden = true;
        if (hint) hint.hidden = false;
        return;
      }
      if (hint) hint.hidden = true;
      if (heading) {
        heading.hidden = false;
        heading.textContent = t('search.resultsFor', { q: q });
      }
      results.innerHTML = '<div class="state"><span class="spinner" aria-hidden="true"></span><p>' +
        esc(t('common.loading')) + '</p></div>';

      if (pushState) {
        var url = new URL(location.href);
        url.searchParams.set('q', q);
        history.replaceState(null, '', url);
      }

      db.search(q).then(function (res) {
        var total = res.articles.length + res.projects.length;
        if (!total) {
          results.innerHTML = ui.state({
            title: t('search.noResultsTitle'),
            body: t('search.noResultsBody'),
            actionHref: lang === 'ar' ? '/ar/articles.html' : '/articles.html',
            actionLabel: t('article.backToArticles')
          });
          return;
        }

        var html = '';

        if (res.articles.length) {
          html += '<p class="label mt-6">' + esc(t('articles.title')) + ' — ' + res.articles.length + '</p>';
          html += res.articles.map(function (a) {
            return '<a class="result" href="' + D.articles.articleHref(a.slug) + '">' +
              '<div class="result__title">' + highlight(D.i18n.pick('title', a), q) + '</div>' +
              '<p class="result__excerpt">' + highlight(D.i18n.pick('excerpt', a), q) + '</p>' +
              '<div class="meta-line mt-3">' +
                (a.category ? '<span>' + esc(ui.categoryName(a.category)) + '</span>' : '') +
                '<span>' + esc(D.i18n.formatDate(a.published_at)) + '</span>' +
                '<span>' + a.reading_time_minutes + ' ' + esc(t('common.minutes')) + '</span>' +
              '</div></a>';
          }).join('');
        }

        if (res.projects.length) {
          html += '<p class="label mt-7">' + esc(t('projects.all')) + ' — ' + res.projects.length + '</p>';
          html += res.projects.map(function (p) {
            return '<a class="result" href="' + D.projects.projectHref(p.slug) + '">' +
              '<div class="result__title">' + highlight(p.name, q) + '</div>' +
              '<p class="result__excerpt">' + highlight(D.i18n.pick('tagline', p), q) + '</p>' +
              '<div class="meta-line mt-3">' +
                '<span>' + esc(t('status.' + p.status)) + '</span>' +
                '<span>' + esc((p.tech_stack || []).join(' · ')) + '</span>' +
              '</div></a>';
          }).join('');
        }

        results.innerHTML = '<div class="search-results">' + html + '</div>';
      }).catch(function (err) {
        console.warn('[dheya] search failed', err);
        ui.errorState(results, function () { lastQuery = ''; run(q, false); });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearTimeout(timer);
      lastQuery = '';
      run(input.value, true);
    });

    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { run(input.value, true); }, 320);
    });

    // Initial query from the URL
    var q = new URLSearchParams(location.search).get('q') || '';
    if (q) {
      input.value = q;
      run(q, false);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
