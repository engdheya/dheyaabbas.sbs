/* ==========================================================================
   DHEYA ABBAS — admin-ads.js
   Direct advertisement management: create, edit, activate, deactivate,
   schedule a start/end window, choose placement and target language, preview.

   The public renderer re-checks every condition, so an ad that is disabled or
   past its end date can never appear on the site — even if this table shows it.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;
  var esc = admin.esc;

  var state = { rows: [], filter: '', impressions: {} };

  var PLACEMENTS = [
    ['home_mid', 'Home — middle'],
    ['home_footer', 'Home — bottom'],
    ['article_inline', 'Article — inline'],
    ['article_bottom', 'Article — bottom'],
    ['sidebar', 'Sidebar (large screens)'],
    ['partners', 'Partners & sponsors']
  ];

  function liveNow(ad) {
    var now = new Date();
    return ad.is_active &&
      new Date(ad.starts_at) <= now &&
      (!ad.ends_at || new Date(ad.ends_at) > now);
  }

  function stateBadge(ad) {
    if (!ad.is_active) return '<span class="badge badge--off">inactive</span>';
    if (new Date(ad.starts_at) > new Date()) return '<span class="badge badge--scheduled">scheduled</span>';
    if (ad.ends_at && new Date(ad.ends_at) <= new Date()) return '<span class="badge badge--archived">expired</span>';
    return '<span class="badge badge--active">live</span>';
  }

  function render() {
    var host = document.querySelector('[data-ads-table]');
    if (!host) return;
    var rows = state.rows.filter(function (a) {
      return !state.filter || a.placement === state.filter;
    });

    var columns = [
      { label: 'Advertisement', className: 'title-cell', render: function (a) {
          return '<strong>' + esc(a.title) + '</strong><span>' + esc(a.advertiser_name) + '</span>';
        } },
      { label: 'Placement', render: function (a) {
          var label = (PLACEMENTS.filter(function (p) { return p[0] === a.placement; })[0] || [a.placement, a.placement])[1];
          return esc(label);
        } },
      { label: 'Language', render: function (a) {
          return '<span class="badge">' + esc(a.language) + '</span>';
        } },
      { label: 'Window', className: 'tiny faint', render: function (a) {
          return admin.date(a.starts_at) + ' → ' + (a.ends_at ? admin.date(a.ends_at) : 'open');
        } },
      { label: 'State', render: function (a) { return stateBadge(a); } },
      { label: 'Impressions', className: 'col-num', render: function (a) {
          var n = state.impressions[a.id];
          return typeof n === 'number' ? String(n) : '—';
        } },
      { label: '', className: 'col-actions', render: function (a) {
          return '<button class="btn btn--sm" type="button" data-edit="' + esc(a.id) + '">Edit</button> ' +
            '<button class="btn btn--sm" type="button" data-toggle="' + esc(a.id) + '">' +
              (a.is_active ? 'Deactivate' : 'Activate') + '</button> ' +
            '<button class="btn btn--sm btn--ghost" type="button" data-delete="' + esc(a.id) + '">Delete</button>';
        } }
    ];

    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, rows, columns, 'No advertisements yet. Direct sponsorships work without AdSense approval.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-edit');
      if (id) return openEditor(state.rows.filter(function (r) { return r.id === id; })[0]);
      id = e.target.getAttribute('data-toggle');
      if (id) return toggle(id);
      id = e.target.getAttribute('data-delete');
      if (id) return remove(id);
    });
  }

  function load() {
    return db.client.from('advertisements').select('*')
      .order('created_at', { ascending: false })
      .then(function (r) {
        if (r.error) throw r.error;
        state.rows = r.data || [];
        return loadImpressionTotals();
      }).then(render);
  }

  /**
   * Impression totals come from ad_impression_events through an admin-only
   * function. A missing value stays "—" rather than being shown as zero.
   */
  function loadImpressionTotals() {
    return db.client.rpc('ad_impression_totals').then(function (r) {
      if (r.error) return;                     // leave as "—"
      state.impressions = {};
      (r.data || []).forEach(function (row) {
        state.impressions[row.ad_id] = row.total;
      });
    }).catch(function () {});
  }

  function toggle(id) {
    var ad = state.rows.filter(function (r) { return r.id === id; })[0];
    if (!ad) return;
    db.client.from('advertisements').update({ is_active: !ad.is_active }).eq('id', id)
      .then(function (r) {
        if (r.error) throw r.error;
        return load();
      }).then(function () {
        admin.toast(ad.is_active ? 'Advertisement deactivated' : 'Advertisement activated', 'success');
      }).catch(function (err) { admin.toast('Update failed: ' + err.message, 'error'); });
  }

  function remove(id) {
    admin.confirm('Delete this advertisement permanently?', 'Delete').then(function (ok) {
      if (!ok) return;
      db.client.from('advertisements').delete().eq('id', id).then(function (r) {
        if (r.error) throw r.error;
        return load();
      }).then(function () { admin.toast('Advertisement deleted', 'success'); })
        .catch(function (err) { admin.toast('Delete failed: ' + err.message, 'error'); });
    });
  }

  function fieldsHtml(ad) {
    ad = ad || {};
    var starts = ad.starts_at ? new Date(ad.starts_at).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16);
    var ends = ad.ends_at ? new Date(ad.ends_at).toISOString().slice(0, 16) : '';

    return '' +
      '<div class="form-row">' +
        '<div class="field"><label for="a-advertiser">Advertiser <span class="req">*</span></label>' +
          '<input class="input" id="a-advertiser" type="text" required maxlength="80" value="' + esc(ad.advertiser_name || '') + '"></div>' +
        '<div class="field"><label for="a-language">Target language</label>' +
          '<select class="select" id="a-language">' +
            [['all', 'All languages'], ['en', 'English only'], ['ar', 'Arabic only']].map(function (o) {
              return '<option value="' + o[0] + '"' + (ad.language === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></div>' +
      '</div>' +
      '<div class="field"><label for="a-title">Ad title <span class="req">*</span></label>' +
        '<input class="input" id="a-title" type="text" required maxlength="120" value="' + esc(ad.title || '') + '"></div>' +
      '<div class="field"><label for="a-body">Short description</label>' +
        '<input class="input" id="a-body" type="text" maxlength="240" value="' + esc(ad.body || '') + '"></div>' +
      '<div class="field"><label for="a-url">Destination URL <span class="req">*</span></label>' +
        '<input class="input" id="a-url" type="url" required placeholder="https://" value="' + esc(ad.target_url || '') + '">' +
        '<p class="field__hint">Opens with <code>rel="sponsored noopener noreferrer"</code>.</p></div>' +
      '<div class="field"><label for="a-image">Creative image URL</label>' +
        '<input class="input" id="a-image" type="url" value="' + esc(ad.image_url || '') + '"></div>' +
      '<div class="dropzone" tabindex="0" role="button" data-dropzone data-bucket="ad-creatives" data-prefix="ads" aria-label="Upload ad creative">' +
        '<img data-preview alt=""' + (ad.image_url ? ' src="' + esc(ad.image_url) + '"' : ' hidden') + '>' +
        '<span data-label>Drop a creative, or click to choose (max 3 MB)</span>' +
        '<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label for="a-placement">Placement</label>' +
          '<select class="select" id="a-placement">' +
            PLACEMENTS.map(function (p) {
              return '<option value="' + p[0] + '"' + (ad.placement === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') + '</select></div>' +
        '<div class="field"><label for="a-priority">Priority</label>' +
          '<input class="input" id="a-priority" type="number" min="0" max="99" value="' + (ad.priority || 0) + '">' +
          '<p class="field__hint">Highest live priority wins the slot.</p></div>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label for="a-start">Starts</label>' +
          '<input class="input" id="a-start" type="datetime-local" value="' + starts + '"></div>' +
        '<div class="field"><label for="a-end">Ends (optional)</label>' +
          '<input class="input" id="a-end" type="datetime-local" value="' + ends + '">' +
          '<p class="field__hint">After this moment the ad stops rendering.</p></div>' +
      '</div>' +
      '<label class="cluster" style="gap:.5rem;cursor:pointer">' +
        '<input type="checkbox" id="a-active"' + (ad.is_active ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:var(--violet)">' +
        '<span>Active</span></label>' +
      '<p class="tiny faint" style="margin:0">Preview appears below once the required fields are filled. ' +
      'Impression totals are read from the events table; a dash means the value could not be read.</p>' +
      '<div data-ad-preview></div>';
  }

  function openEditor(ad) {
    var isNew = !ad;
    var modal = admin.modal({
      title: isNew ? 'New advertisement' : 'Edit advertisement',
      wide: true,
      body: '<form class="form" data-ad-form>' + fieldsHtml(ad) + '</form>',
      foot: '<button class="btn btn--sm" type="button" data-cancel>Cancel</button>' +
            '<button class="btn btn--sm btn--primary" type="button" data-save>Save advertisement</button>'
    });

    var form = modal.el.querySelector('[data-ad-form]');
    var imageInput = form.querySelector('#a-image');
    admin.dropzone(form.querySelector('[data-dropzone]'), function (url) { imageInput.value = url; });
    modal.el.querySelector('[data-cancel]').addEventListener('click', modal.close);

    function read() {
      return {
        advertiser_name: form.querySelector('#a-advertiser').value.trim(),
        title: form.querySelector('#a-title').value.trim(),
        body: form.querySelector('#a-body').value.trim() || null,
        target_url: form.querySelector('#a-url').value.trim(),
        image_url: imageInput.value.trim() || null,
        placement: form.querySelector('#a-placement').value,
        language: form.querySelector('#a-language').value,
        priority: Number(form.querySelector('#a-priority').value) || 0,
        starts_at: new Date(form.querySelector('#a-start').value).toISOString(),
        ends_at: form.querySelector('#a-end').value ? new Date(form.querySelector('#a-end').value).toISOString() : null,
        is_active: form.querySelector('#a-active').checked
      };
    }

    function paintPreview() {
      var p = read();
      var host = form.querySelector('[data-ad-preview]');
      if (!p.title) { host.innerHTML = ''; return; }
      host.innerHTML =
        '<aside class="ad" aria-label="Sponsored">' +
          '<span class="ad__label">Sponsored</span>' +
          '<span class="ad__link">' +
            (p.image_url ? '<span class="ad__img"><img src="' + esc(p.image_url) + '" alt="" loading="lazy"></span>' : '') +
            '<span><span class="ad__title">' + esc(p.title) + '</span>' +
            (p.body ? '<span class="ad__body" style="display:block">' + esc(p.body) + '</span>' : '') +
            '<span class="ad__advertiser">' + esc(p.advertiser_name) + '</span></span>' +
          '</span>' +
        '</aside>';
    }

    form.addEventListener('input', paintPreview);
    paintPreview();

    modal.el.querySelector('[data-save]').addEventListener('click', function () {
      var payload = read();
      if (!payload.advertiser_name) { admin.toast('Advertiser name is required', 'error'); return; }
      if (!payload.title) { admin.toast('Title is required', 'error'); return; }
      if (!/^https?:\/\//.test(payload.target_url)) { admin.toast('Destination URL must start with http(s)://', 'error'); return; }
      if (payload.ends_at && new Date(payload.ends_at) <= new Date(payload.starts_at)) {
        admin.toast('The end date must be after the start date', 'error'); return;
      }

      var btn = modal.el.querySelector('[data-save]');
      btn.disabled = true;
      btn.textContent = 'Saving…';

      var op = isNew
        ? db.client.from('advertisements').insert(payload)
        : db.client.from('advertisements').update(payload).eq('id', ad.id);

      op.then(function (r) {
        if (r.error) throw r.error;
        modal.close();
        admin.toast('Advertisement saved', 'success');
        return load();
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = 'Save advertisement';
        admin.toast('Save failed: ' + err.message, 'error');
      });
    });
  }

  function checkAdsense() {
    db.getSetting('adsense').then(function (cfg) {
      var el = document.querySelector('[data-adsense-state]');
      if (!el) return;
      if (!cfg || !cfg.enabled) { el.textContent = 'not configured'; return; }
      var valid = /^ca-pub-\d{10,20}$/.test(String(cfg.publisher_id || ''));
      el.textContent = valid ? cfg.publisher_id + ' (enabled)' : 'enabled but publisher ID invalid';
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('[data-ads-table]')) return;
    admin.guard().then(function (session) {
      if (!session) return;
      load().catch(function (err) {
        document.querySelector('[data-ads-table]').innerHTML =
          '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Advertisements could not be loaded. ' +
          esc(err.message || '') + '</p>';
      });
      checkAdsense();

      var newBtn = document.querySelector('[data-new-ad]');
      if (newBtn) newBtn.addEventListener('click', function () { openEditor(null); });

      var filter = document.querySelector('[data-ad-filter]');
      if (filter) filter.addEventListener('change', function () {
        state.filter = filter.value;
        render();
      });
    });
  });
})(window.DHEYA = window.DHEYA || {});
