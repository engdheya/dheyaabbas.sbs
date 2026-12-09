/* ==========================================================================
   DHEYA ABBAS — admin-settings.js
   Edits site_settings rows (JSONB). Values are namespaced with dots, e.g.
   "seo.default_title_en", and saved back into the matching JSON object.

   AdSense fields are validated here as well as in the public renderer: a
   placeholder or malformed publisher ID is refused rather than stored.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;
  var esc = admin.esc;

  // These are the rows the admin panel reads and writes. All of them are
  // is_public = true today; a future private row (secrets, API keys, internal
  // notes) must NOT be added here, because anything read here is fetched with
  // the admin session but rendered in the browser.
  var GROUPS = ['site', 'seo', 'adsense', 'features'];
  var current = {};

  function setStatus(msg, state) {
    var el = document.querySelector('[data-form-status]');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.dataset.state = state || 'info';
  }

  function readInput(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number') return Number(el.value) || 0;
    return el.value.trim();
  }

  /** Collects every [data-setting-key] input into { group: { key: value } }. */
  function collect() {
    var out = {};
    document.querySelectorAll('[data-setting-key]').forEach(function (el) {
      var path = el.getAttribute('data-setting-key').split('.');
      var group = path[0], key = path[1];
      out[group] = out[group] || {};
      out[group][key] = readInput(el);
    });
    return out;
  }

  function applyToForm(settings) {
    document.querySelectorAll('[data-setting-key]').forEach(function (el) {
      var path = el.getAttribute('data-setting-key').split('.');
      var group = path[0], key = path[1];
      var value = settings[group] ? settings[group][key] : undefined;
      if (value === undefined && group !== 'site') value = settings[group] ? settings[group][key] : value;
      if (el.type === 'checkbox') el.checked = !!value;
      else el.value = value === undefined || value === null ? '' : value;
    });
    // Current value arrives via JSONB merge only if the row exists.
  }

  function loadSettings() {
    return Promise.all(GROUPS.map(function (g) { return db.getSetting(g); })).then(function (values) {
      GROUPS.forEach(function (g, i) { current[g] = values[i] || {}; });
      applyToForm(current);

      var dbState = document.querySelector('[data-db-state]');
      if (dbState) dbState.textContent = 'connected';
      var roleState = document.querySelector('[data-role-state]');
      if (roleState) {
        admin.verifyServerRole().then(function (ok) {
          roleState.innerHTML = ok
            ? '<span class="badge badge--active">admin (verified by database)</span>'
            : '<span class="badge badge--off">not verified</span>';
        });
      }
    });
  }

  function save(e) {
    e.preventDefault();
    var payload = collect();

    // Validate AdSense configuration honestly
    var ads = payload.adsense || {};
    var pid = String(ads.publisher_id || '').trim();
    if (ads.enabled) {
      if (!/^ca-pub-\d{10,20}$/.test(pid)) {
        setStatus('AdSense could not be enabled: the publisher ID must look like ca-pub-1234567890123456 ' +
          '(the ID Google issues after approval). The setting was not saved.', 'error');
        return;
      }
    }

    var button = document.querySelector('[data-settings-form] [type="submit"]');
    button.disabled = true;
    button.textContent = 'Saving…';
    setStatus('Saving…', 'info');

    // Merge with existing JSON so unknown keys are preserved
    var writes = GROUPS.map(function (group) {
      var merged = Object.assign({}, current[group] || {}, payload[group] || {});
      return db.client.from('site_settings').upsert(
        { key: group, value: merged },
        { onConflict: 'key' }
      ).then(function (r) {
        if (r.error) throw r.error;
        current[group] = merged;
      });
    });

    Promise.all(writes).then(function () {
      setStatus('Settings saved. They apply on the next page load — no redeploy needed.', 'success');
      admin.toast('Settings saved', 'success');
    }).catch(function (err) {
      console.error('[settings] save', err);
      setStatus('Save failed: ' + (err.message || 'unknown error'), 'error');
    }).then(function () {
      button.disabled = false;
      button.textContent = 'Save settings';
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('[data-settings-form]');
    if (!form) return;

    admin.guard().then(function (session) {
      if (!session) return;
      loadSettings().catch(function (err) {
        console.error('[settings] load', err);
        var dbState = document.querySelector('[data-db-state]');
        if (dbState) dbState.textContent = 'error';
        setStatus('Settings could not be loaded: ' + (err.message || '') , 'error');
      });
      form.addEventListener('submit', save);
    });
  });
})(window.DHEYA = window.DHEYA || {});
