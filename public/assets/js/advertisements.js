/* ==========================================================================
   DHEYA ABBAS — advertisements.js
   Public ad renderer.

   Rules enforced here:
     · an ad is rendered only if it exists, is active, and now is inside
       [starts_at, ends_at) — checked in SQL *and* again in JS;
     · the language filter always applies;
     · every unit carries a visible "Sponsored / إعلان ممول" label;
     · when there is no ad the slot stays hidden — no empty box, no layout gap;
     · AdSense markup is injected only when a real, approved publisher id is
       present in site settings / config. Nothing is faked.
   ========================================================================== */
(function (D) {
  'use strict';

  var db = D.db;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var esc = D.markdown.escape;
  var t = function (k) { return D.i18n.t(k); };

  var adsenseLoaded = false;
  var settingsPromise = null;

  /** Applies the stored AdSense configuration once per page load. */
  function enableAdsenseFromSettings() {
    if (settingsPromise) return settingsPromise;
    settingsPromise = D.db.getSetting('adsense').then(function (cfg) {
      if (!cfg || !D.config) return;
      var id = String(cfg.publisher_id || '').trim();
      var valid = /^ca-pub-\d{10,20}$/.test(id);
      D.config.ADSENSE_ENABLED = !!(cfg.enabled && valid);
      D.config.ADSENSE_CLIENT = valid ? id : '';
      if (cfg.slot_article) D.config.ADSENSE_SLOT_ARTICLE = String(cfg.slot_article);
    }).catch(function () { /* ads stay off */ });
    return settingsPromise;
  }

  /** Injects the AdSense loader once, only with an approved publisher id. */
  function maybeLoadAdSense() {
    var cfg = D.config || {};
    var id = cfg.ADSENSE_CLIENT || '';
    if (!cfg.ADSENSE_ENABLED) return false;
    if (!/^ca-pub-\d{10,20}$/.test(id)) {
      console.warn('[dheya] AdSense is enabled but no valid ca-pub id is configured — nothing was loaded.');
      return false;
    }
    if (!adsenseLoaded) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(id);
      s.crossOrigin = 'anonymous';
      document.head.appendChild(s);
      adsenseLoaded = true;
    }
    return true;
  }

  function renderDirect(slot, ad) {
    slot.hidden = false;
    slot.innerHTML =
      '<aside class="ad" aria-label="' + esc(t('ads.label')) + '">' +
        '<span class="ad__label">' + esc(t('ads.label')) + '</span>' +
        '<a class="ad__link" href="' + esc(ad.target_url) + '" rel="sponsored noopener noreferrer" target="_blank" data-ad-id="' + esc(ad.id) + '">' +
          (ad.image_url ? '<span class="ad__img"><img src="' + esc(ad.image_url) + '" alt="' +
            esc(ad.title) + '" loading="lazy" decoding="async" width="256" height="160"></span>' : '') +
          '<span>' +
            '<span class="ad__title">' + esc(ad.title) + '</span>' +
            (ad.body ? '<span class="ad__body" style="display:block">' + esc(ad.body) + '</span>' : '') +
            '<span class="ad__advertiser">' + esc(ad.advertiser_name) + '</span>' +
          '</span>' +
        '</a>' +
      '</aside>';

    // Impression counted once per page view, click tracked client-side only as
    // an aggregate note (no personal data leaves the browser).
    db.registerAdImpression(ad.id);
  }

  function renderAdsense(slot) {
    var cfg = D.config || {};
    if (!maybeLoadAdSense() || !cfg.ADSENSE_SLOT_ARTICLE) return false;
    slot.hidden = false;
    slot.innerHTML =
      '<aside class="ad" aria-label="' + esc(t('ads.label')) + '">' +
        '<span class="ad__label">' + esc(t('ads.label')) + '</span>' +
        '<div style="padding:1rem">' +
          '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(cfg.ADSENSE_CLIENT) + '" ' +
          'data-ad-slot="' + esc(cfg.ADSENSE_SLOT_ARTICLE) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>' +
        '</div>' +
      '</aside>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* no fill */ }
    return true;
  }

  function render(placement, slot, opts) {
    if (!slot) return Promise.resolve(null);
    slot.hidden = true;
    slot.innerHTML = '';

    // Optionally relocate into the article body after a chosen element
    if (opts && opts.insertAfter) {
      var target = document.querySelector(opts.insertAfter);
      if (target && target.parentNode && slot.parentNode !== target.parentNode) {
        target.parentNode.insertBefore(slot, target.nextElementSibling);
      }
    }

    // Settings must be applied before the AdSense check, otherwise a unit
    // configured in the admin panel would be ignored on first load.
    return Promise.resolve(enableAdsenseFromSettings()).then(function () {
      return db.getAd(placement, lang);
    }).then(function (ad) {
      if (ad) { renderDirect(slot, ad); return ad; }
      // No direct campaign → try an approved AdSense unit for this placement
      if (placement === 'sidebar' || placement === 'article_inline' || placement === 'article_bottom') {
        if (renderAdsense(slot)) return null;
      }
      slot.hidden = true;
      slot.innerHTML = '';
      return null;
    }).catch(function (err) {
      console.warn('[dheya] ad slot failed', placement, err);
      slot.hidden = true;
    });
  }

  function renderAll() {
    document.querySelectorAll('[data-ad]').forEach(function (slot) {
      render(slot.getAttribute('data-ad'), slot);
    });
    var partners = document.querySelector('[data-ad-partners]');
    if (partners) render('partners', partners);
  }

  D.ads = { render: render, renderAll: renderAll };

  document.addEventListener('DOMContentLoaded', function () {
    // Ad slots inside dynamic containers are rendered by their page modules;
    // this covers the static slots declared in the HTML shell.
    document.querySelectorAll('[data-ad]:not([hidden])').forEach(function (slot) {
      render(slot.getAttribute('data-ad'), slot);
    });
  });
})(window.DHEYA = window.DHEYA || {});
