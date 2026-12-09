/* ==========================================================================
   DHEYA ABBAS — projects.js
   Project listing (home + archive) and the single project view.
   Repository and live links are rendered only when they exist in the data;
   nothing is invented.
   ========================================================================== */
(function (D) {
  'use strict';

  var ui = D.ui, db = D.db, md = D.markdown;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k, v) { return D.i18n.t(k, v); };
  var esc = md.escape;

  function projectHref(slug) {
    return (lang === 'ar' ? '/ar/project.html' : '/project.html') + '?slug=' + encodeURIComponent(slug);
  }

  function statusLabel(status) {
    if (!status) return t('projects.statusUnstated');
    var label = t('status.' + status);
    return label === 'status.' + status ? status : label;
  }

  function techList(items) {
    if (!items || !items.length) return '';
    return '<ul class="tech-list">' + items.map(function (x) {
      return '<li>' + esc(x) + '</li>';
    }).join('') + '</ul>';
  }

  function media(p) {
    if (p.cover_image_url) {
      return '<img src="' + esc(p.cover_image_url) + '" alt="' + esc(p.name) +
        ' — ' + esc(D.i18n.pick('tagline', p)) + '" loading="lazy" decoding="async" width="800" height="550">';
    }
    // Editorial placeholder: project initials over a quiet structural grid.
    // Labelled as a placeholder in the alt-adjacent ARIA text, never presented
    // as a screenshot.
    return '<div aria-hidden="true" style="position:absolute;inset:0;display:grid;place-items:center;' +
      'background-image:linear-gradient(var(--line-soft) 1px, transparent 1px),' +
      'linear-gradient(90deg, var(--line-soft) 1px, transparent 1px);background-size:44px 44px;">' +
      '<span style="font-family:var(--font-serif);font-size:clamp(2.5rem,8vw,4rem);color:var(--ink-faint);' +
      'letter-spacing:.04em">' + esc(initials(p.name)) + '</span></div>';
  }

  function initials(name) {
    return String(name).split(/[\s-]+/).filter(Boolean).slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }

  /* ---------------- listing -------------------------------------------- */
  function renderRows(container, projects, offsetIndex) {
    if (!projects.length) { ui.emptyState(container); return; }
    container.innerHTML = projects.map(function (p, i) {
      var idx = (offsetIndex || 0) + i + 1;
      return '<article class="project-row reveal">' +
        '<a class="project-row__media" href="' + projectHref(p.slug) + '" tabindex="-1" aria-hidden="true" style="position:relative;display:block">' +
          media(p) +
        '</a>' +
        '<div>' +
          '<span class="project-row__index">' + String(idx).padStart(2, '0') + '</span>' +
          '<h3 class="project-row__name"><a href="' + projectHref(p.slug) + '">' + esc(p.name) + '</a></h3>' +
          (D.i18n.pick('tagline', p)
            ? '<p class="project-row__tagline">' + esc(D.i18n.pick('tagline', p)) + '</p>'
            : '<p class="project-row__tagline faint">' + esc(t('projects.noDetails')) + '</p>') +
          techList(p.tech_stack) +
          '<div class="cluster">' +
            '<span class="status-dot" data-status="' + esc(p.status) + '">' + esc(statusLabel(p.status)) + '</span>' +
            '<a class="arrow-link" href="' + projectHref(p.slug) + '">' + esc(t('common.readMore')) +
              ' <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></a>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    ui.initReveal();
  }

  function initList() {
    var archive = document.querySelector('[data-project-list]');
    var home = document.querySelector('[data-featured-projects]');
    if (!archive && !home) return;

    if (home) {
      home.innerHTML = ui.skeleton(2, true);
      db.listProjects({ featured: true })
        .then(function (rows) {
          if (!rows.length) return db.listProjects({});
          return rows;
        })
        .then(function (rows) {
          renderRows(home, rows.slice(0, 3), 0);
        })
        .catch(function (err) {
          console.warn('[dheya] featured projects failed', err);
          ui.errorState(home, initList);
        });
    }

    if (archive) {
      archive.innerHTML = ui.skeleton(3, true);
      db.listProjects({})
        .then(function (rows) { renderRows(archive, rows, 0); })
        .catch(function (err) {
          console.warn('[dheya] project list failed', err);
          ui.errorState(archive, initList);
        });
    }
  }

  /* ---------------- single project -------------------------------------- */
  function initSingle() {
    var main = document.querySelector('[data-project]');
    if (!main) return;

    var slug = new URLSearchParams(location.search).get('slug');
    if (!slug) { notFound(main); return; }
    main.innerHTML = ui.skeleton(6, true);

    db.getProjectBySlug(slug)
      .then(function (p) {
        if (!p) { notFound(main); return; }
        paint(main, p);
      })
      .catch(function (err) {
        console.warn('[dheya] project load failed', err);
        ui.errorState(main, initSingle);
      });
  }

  function notFound(main) {
    document.title = t('projects.notFoundTitle') + ' — Dheya Abbas';
    main.innerHTML = ui.state({
      title: t('projects.notFoundTitle'),
      body: t('projects.notFoundBody'),
      actionHref: lang === 'ar' ? '/ar/projects.html' : '/projects.html',
      actionLabel: t('projects.all')
    });
  }

  function paint(main, p) {
    var title = p.name;
    var tagline = D.i18n.pick('tagline', p);
    var features = (lang === 'ar' ? p.features_ar : p.features_en) || p.features_en || [];
    var details = D.i18n.pick('description', p);
    var tech = Array.isArray(p.tech_stack) ? p.tech_stack.filter(Boolean) : [];

    document.title = title + ' — Dheya Abbas';
    var desc = tagline || md.toText(details, 150) || t('projects.noDetails');
    var canonical = ui.absolute((lang === 'ar' ? '/ar/project.html' : '/project.html') + '?slug=' + encodeURIComponent(p.slug));
    var alt = (lang === 'ar' ? '/project.html' : '/ar/project.html') + '?slug=' + encodeURIComponent(p.slug);
    var descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', desc);
    var canEl = document.querySelector('link[rel="canonical"]');
    if (canEl) canEl.setAttribute('href', canonical);
    var ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title + ' — Dheya Abbas');
    var ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', desc);
    var ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonical);
    document.querySelectorAll('link[data-hreflang]').forEach(function (l) {
      l.href = ui.absolute(l.getAttribute('hreflang') === 'ar' ? alt : canonical.replace(/^https?:\/\/[^/]+/, ''));
    });
    ui.initLangSwitch(alt);

    var gallery = Array.isArray(p.gallery) ? p.gallery.filter(Boolean) : [];

    main.innerHTML =
      '<div class="wrap">' +
        '<nav class="breadcrumbs" aria-label="Breadcrumb">' +
          '<a href="' + (lang === 'ar' ? '/ar/projects.html' : '/projects.html') + '">' + esc(t('projects.all')) + '</a>' +
          '<span aria-hidden="true">/</span><span>' + esc(title) + '</span>' +
        '</nav>' +
      '</div>' +

      '<header class="article-head"><div class="wrap">' +
        '<span class="eyebrow">' + esc(statusLabel(p.status)) +
          (p.project_date ? ' — ' + esc(String(p.project_date).slice(0, 4)) : '') + '</span>' +
        '<h1>' + esc(title) + '</h1>' +
        (tagline ? '<p class="article-head__lede">' + esc(tagline) + '</p>' : '') +
        '<div class="cluster mt-5">' +
          (p.github_url
            ? '<a class="btn btn--sm" href="' + esc(p.github_url) + '" target="_blank" rel="noopener noreferrer">' +
              esc(t('projects.repo')) + '</a>'
            : '<span class="tiny faint">' + esc(t('projects.noRepo')) + '</span>') +
          (p.live_url
            ? '<a class="btn btn--sm btn--primary" href="' + esc(p.live_url) + '" target="_blank" rel="noopener noreferrer">' +
              esc(t('projects.live')) + '</a>'
            : '') +
        '</div>' +
      '</div></header>' +

      '<div class="wrap">' +
        '<figure class="article-cover" style="position:relative;margin-block:0 var(--sp-6)">' + media(p) + '</figure>' +
      '</div>' +

      '<div class="wrap"><div class="article-layout">' +
        '<article>' +
          (details
            ? '<div class="prose" data-project-prose>' + md.render(details) + '</div>'
            : '<div class="prose" data-project-prose><p class="faint">' + esc(t('projects.noDetails')) + '</p></div>') +
          (features.length
            ? '<section class="mt-7"><h2 class="section-head" style="margin-bottom:var(--sp-4);display:block">' +
              '<span style="font-size:var(--fs-600);font-family:var(--font-sans)">' + esc(t('projects.features')) + '</span></h2>' +
              '<ul class="stack" style="list-style:none;padding:0">' + features.map(function (f) {
                return '<li style="border-top:1px solid var(--line);padding-top:.8rem;padding-bottom:.2rem;display:flex;gap:.8rem">' +
                  '<span aria-hidden="true" style="color:var(--violet);font-family:var(--font-mono);font-size:.8rem;padding-top:.25rem">—</span>' +
                  '<span>' + esc(f) + '</span></li>';
              }).join('') + '</ul></section>'
            : '') +
          (gallery.length
            ? '<section class="mt-7"><h2 style="font-size:var(--fs-600);margin-bottom:var(--sp-4)">' +
              esc(t('common.viewAll')) + '</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">' +
              gallery.map(function (src) {
                return '<img src="' + esc(src) + '" alt="' + esc(title) + '" loading="lazy" decoding="async" ' +
                  'style="border:1px solid var(--line);border-radius:var(--radius)">';
              }).join('') + '</div></section>'
            : '') +
          '<div class="ad-slot" data-ad="article_bottom" hidden></div>' +
        '</article>' +
        '<aside class="article-side">' +
          '<div><h2>' + esc(t('article.details')) + '</h2>' +
            '<dl class="stack tiny" style="margin:0">' +
              '<div><dt class="faint">' + esc(t('projects.status')) + '</dt><dd style="margin:0">' + esc(statusLabel(p.status)) + '</dd></div>' +
              (p.project_date ? '<div><dt class="faint">' + esc(t('projects.year')) + '</dt><dd style="margin:0" class="tnum">' +
                esc(String(p.project_date).slice(0, 4)) + '</dd></div>' : '') +
              '<div><dt class="faint">' + esc(t('projects.tech')) + '</dt><dd style="margin:0">' +
                esc(tech.join(', ') || t('projects.notProvided')) + '</dd></div>' +
            '</dl>' +
          '</div>' +
          '<div class="ad-slot ad-slot--sidebar" data-ad="sidebar" hidden></div>' +
        '</aside>' +
      '</div></div>';

    D.ads.render('article_bottom', main.querySelector('[data-ad="article_bottom"]'));
    D.ads.render('sidebar', main.querySelector('[data-ad="sidebar"]'));
    ui.initReveal();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initList();
    initSingle();
  });

  D.projects = { projectHref: projectHref, statusLabel: statusLabel };
})(window.DHEYA = window.DHEYA || {});
