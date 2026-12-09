/* ==========================================================================
   DHEYA ABBAS — settings.js
   Applies editable site settings (from the site_settings table) to the pages
   that declare [data-setting="…"] hooks, and folds the AdSense configuration
   into the public config object before the ad renderer runs.

   If Supabase is not configured, the values already written into the HTML
   remain in place — nothing breaks.
   ========================================================================== */
(function (D) {
  'use strict';

  var db = D.db;

  function applySite(site) {
    if (!site) return;
    document.querySelectorAll('[data-setting]').forEach(function (el) {
      var key = el.getAttribute('data-setting');
      var value = site[key];
      if (!value) return;
      if (el.tagName === 'A') {
        el.href = key === 'email' ? 'mailto:' + value : value;
        if (key !== 'email') { el.target = '_blank'; el.rel = 'noopener noreferrer'; }
        if (!el.textContent.trim() || el.hasAttribute('data-setting-text')) el.textContent = value;
      } else {
        el.textContent = value;
      }
    });
  }

  function applyAdsense(adsense) {
    if (!adsense || !D.config) return;
    var id = String(adsense.publisher_id || '').trim();
    var valid = /^ca-pub-\d{10,20}$/.test(id);
    D.config.ADSENSE_ENABLED = !!(adsense.enabled && valid);
    D.config.ADSENSE_CLIENT = valid ? id : '';
    if (adsense.slot_article) D.config.ADSENSE_SLOT_ARTICLE = String(adsense.slot_article);
  }

  function init() {
    if (!db || !db.isConfigured) return;
    db.getSetting('site').then(applySite).catch(function () { /* keep static values */ });
    db.getSetting('adsense').then(applyAdsense).catch(function () { /* ads stay off */ });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
