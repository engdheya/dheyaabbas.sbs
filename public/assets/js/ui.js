/* ==========================================================================
   DHEYA ABBAS — ui.js
   Shared interface behaviour: header/nav, language links, reveal-on-scroll,
   toasts, feedback states and the small formatting helpers used by pages.
   ========================================================================== */
(function (D) {
  'use strict';

  var t = function (k, v) { return D.i18n.t(k, v); };
  var revealObserver = null;
  var revealWatcher = null;

  var ui = {

    /* ---------------- header ------------------------------------------- */
    initHeader: function () {
      var toggle = document.querySelector('[data-nav-toggle]');
      var nav = document.getElementById('primary-nav');
      if (toggle && nav) {
        toggle.addEventListener('click', function () {
          var open = toggle.getAttribute('aria-expanded') === 'true';
          toggle.setAttribute('aria-expanded', String(!open));
          nav.classList.toggle('is-open', !open);
          document.body.classList.toggle('no-scroll', !open);
        });
        nav.addEventListener('click', function (e) {
          if (e.target.closest('a')) {
            toggle.setAttribute('aria-expanded', 'false');
            nav.classList.remove('is-open');
            document.body.classList.remove('no-scroll');
          }
        });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && nav.classList.contains('is-open')) {
            toggle.setAttribute('aria-expanded', 'false');
            nav.classList.remove('is-open');
            document.body.classList.remove('no-scroll');
            toggle.focus();
          }
        });
      }

      // Mark the current page in the navigation
      var path = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
      document.querySelectorAll('.nav__link').forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var target = href.replace(/\.html$/, '').replace(/\/index$/, '/');
        if (target === path || (target !== '/' && path.indexOf(target) === 0)) {
          a.setAttribute('aria-current', 'page');
        }
      });
    },

    /* ---------------- language switch ---------------------------------- */
    /**
     * Rewrites the link to the counterpart page of the other language.
     * Falls back to the language home page when no translation exists.
     */
    initLangSwitch: function (alternateHref) {
      var target = alternateHref || (document.documentElement.lang === 'ar' ? '/' : '/ar/');
      document.querySelectorAll('[data-lang-link]').forEach(function (a) { a.href = target; });
    },

    /* ---------------- reveal ------------------------------------------- */
    /**
     * One shared IntersectionObserver that also picks up nodes injected later
     * (listings are rendered after the data arrives). A failsafe timer reveals
     * everything after 2.5s so content can never stay invisible.
     */
    initReveal: function () {
      var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var items = document.querySelectorAll('.reveal');

      if (reduce || !('IntersectionObserver' in window)) {
        items.forEach(function (el) { el.classList.add('is-visible'); });
        return;
      }

      if (!revealObserver) {
        revealObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              revealObserver.unobserve(entry.target);
            }
          });
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });

        // Watch for future inserts (article lists, project rows, categories)
        revealWatcher = new MutationObserver(function (records) {
          records.forEach(function (record) {
            Array.prototype.forEach.call(record.addedNodes, function (node) {
              if (node.nodeType !== 1) return;
              if (node.classList && node.classList.contains('reveal')) revealObserver.observe(node);
              if (node.querySelectorAll) {
                node.querySelectorAll('.reveal').forEach(function (el) { revealObserver.observe(el); });
              }
            });
          });
        });
        revealWatcher.observe(document.body, { childList: true, subtree: true });

        // Failsafe: readable content must never stay at opacity 0, whatever
        // happens with scroll events, printing or reduced-motion edge cases.
        setTimeout(function () {
          document.querySelectorAll('.reveal:not(.is-visible)').forEach(function (el) {
            el.classList.add('is-visible');
          });
        }, 1600);
      }

      items.forEach(function (el) { revealObserver.observe(el); });
    },

    /* ---------------- feedback ----------------------------------------- */
    toast: function (message, kind) {
      var el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      if (kind) el.dataset.kind = kind;
      el.textContent = message;
      // One container so messages stack rather than land on top of each other.
      var group = document.querySelector('.toast-group');
      if (!group) {
        group = document.createElement('div');
        group.className = 'toast-group';
        document.body.appendChild(group);
      }
      group.appendChild(el);
      setTimeout(function () {
        el.style.opacity = '0';
        el.style.transition = 'opacity 200ms ease';
        setTimeout(function () { el.remove(); }, 240);
      }, 4200);
    },

    skeleton: function (count, withMedia) {
      var rows = '';
      for (var i = 0; i < (count || 3); i++) {
        rows += '<div class="sk-line sk-line--title"></div>' +
                '<div class="sk-line"></div>' +
                '<div class="sk-line sk-line--short"></div>' +
                (withMedia ? '<div class="sk-line sk-block"></div>' : '');
      }
      return '<div class="skeleton" aria-hidden="true">' + rows + '</div>';
    },

    state: function (opts) {
      var tag = opts.headingLevel === 1 ? 'h1' : 'h2';
      var action = opts.action
        ? '<button type="button" class="btn btn--sm" data-state-action>' + D.markdown.escape(opts.action) + '</button>'
        : (opts.actionHref
            ? '<a class="btn btn--sm" href="' + D.markdown.escape(opts.actionHref) + '">' +
              D.markdown.escape(opts.actionLabel || '') + '</a>'
            : '');
      return '<div class="state" role="status">' +
        '<span class="state__rule" aria-hidden="true"></span>' +
        '<' + tag + '>' + D.markdown.escape(opts.title || '') + '</' + tag + '>' +
        (opts.body ? '<p>' + D.markdown.escape(opts.body) + '</p>' : '') +
        action +
        '</div>';
    },

    errorState: function (container, retry) {
      container.innerHTML = ui.state({
        title: t('state.errorTitle'),
        body: t('state.errorBody'),
        action: t('common.retry')
      });
      var btn = container.querySelector('[data-state-action]');
      if (btn && retry) btn.addEventListener('click', retry);
    },

    emptyState: function (container, opts) {
      opts = opts || {};
      container.innerHTML = ui.state({
        title: opts.title || t('state.emptyTitle'),
        body: opts.body || t('state.emptyBody')
      });
    },

    previewNotice: function (container) {
      if (!container) return;
      var p = document.createElement('p');
      p.className = 'form-status tiny';
      p.dataset.state = 'info';
      p.textContent = t('state.previewNotice');
      container.prepend(p);
    },

    /* ---------------- formatting helpers -------------------------------- */
    readingTime: function (wordCount, locale) {
      var minutes = Math.max(1, Math.round(wordCount / (locale === 'ar' ? 180 : 220)));
      return minutes;
    },

    wordCount: function (text) {
      return String(text || '').trim().split(/\s+/).filter(Boolean).length;
    },

    /** Category display name for the active locale. */
    categoryName: function (cat) {
      return cat ? (D.i18n.pick('name', cat) || '') : '';
    },

    /** Adds the /ar/ prefix (or strips it) from a path — used by language links. */
    localizePath: function (path, locale) {
      var isAr = /^\/ar(\/|$)/.test(path);
      if (locale === 'ar' && !isAr) return '/ar' + (path === '/' ? '/' : path);
      if (locale === 'en' && isAr) return path.replace(/^\/ar/, '') || '/';
      return path;
    },

    /** Copy to clipboard with a graceful fallback for older browsers. */
    copy: function (text) {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
      }
      return new Promise(function (resolve, reject) {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          resolve();
        } catch (e) { reject(e); }
      });
    },

    /** Absolute URL helper for share links and canonicals. */
    absolute: function (path) {
      var base = (D.config && D.config.SITE_URL) || location.origin;
      return base.replace(/\/$/, '') + path;
    },

    escape: function (s) { return D.markdown.escape(s); }
  };

  D.ui = ui;

  /* ---------------- boot ------------------------------------------------ */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  function boot() {
    var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
    D.i18n.setLang(lang);
    ui.initHeader();
    ui.initReveal();
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  }
})(window.DHEYA = window.DHEYA || {});
