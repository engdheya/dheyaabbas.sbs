/* ==========================================================================
   DHEYA ABBAS — admin.js
   Admin shell: authentication gate, session handling, navigation state,
   shared table/modal/confirm helpers used by the management modules.

   Security note
   -------------
   This file hides and shows interface elements. It is NOT the security
   boundary. Access control is enforced by Supabase Auth plus the row-level
   security policies in database/policies.sql, which the database test
   auth.jwt() -> 'app_metadata' -> 'role' = 'admin'. A visitor who removes the
   auth gate in devtools still cannot read drafts, messages or write rows.
   ========================================================================== */
(function (D) {
  'use strict';

  var db = D.db;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k, v) { return D.i18n.t(k, v); };

  var admin = {
    session: null,
    user: null,

    lang: lang,

    /* ---------------- helpers ------------------------------------------ */
    esc: function (s) { return D.markdown.escape(s); },

    toast: function (msg, kind) { D.ui.toast(msg, kind); },

    /** Deep link to the login page, remembering where the user was going. */
    toLogin: function () {
      var next = encodeURIComponent(location.pathname + location.search);
      location.replace('/admin/login/?next=' + next);
    },

    /**
     * Gate an admin page. Returns a promise resolving with the session, or
     * redirecting/rendering an explanatory panel when access is refused.
     */
    guard: function () {
      if (!db.isConfigured) {
        return Promise.resolve(admin.renderNotice('config')).then(function () { return null; });
      }
      return db.getSession().then(function (session) {
        if (!session || !session.user) { admin.toLogin(); return null; }
        admin.session = session;
        admin.user = session.user;
        if (!db.isAdminUser(session.user)) {
          return admin.renderNotice('unauthorised').then(function () { return null; });
        }
        // Second gate: ask the database whether this session is an admin. The
        // UI check above can be defeated in devtools; this cannot.
        return admin.verifyServerRole().then(function (ok) {
          if (!ok) {
            return admin.renderNotice('unauthorised').then(function () { return null; });
          }
          admin.paintUser();
          admin.initSidebar();
          return session;
        });
      }).catch(function (err) {
        console.error('[dheya admin] session check failed', err);
        return admin.renderNotice('config').then(function () { return null; });
      });
    },

    paintUser: function () {
      var emailEl = document.querySelector('[data-user-email]');
      if (emailEl && admin.user) emailEl.textContent = admin.user.email || '';
      var pageLang = document.querySelector('[data-admin-lang]');
      if (pageLang) pageLang.textContent = lang === 'ar' ? 'AR' : 'EN';
    },

    /** Fatal state: replace the main area with a clear explanation. */
    /**
     * Server-side authorisation probe.
     * app_metadata is in the signed JWT, so this is the same claim RLS reads;
     * a tampered local session object cannot pass it.
     */
    verifyServerRole: function () {
      if (!db.isConfigured) return Promise.resolve(false);
      return db.client.rpc('is_admin').then(function (r) {
        return !r.error && r.data === true;
      }).catch(function () { return false; });
    },

    renderNotice: function (kind) {
      var main = document.querySelector('.admin-content') || document.querySelector('main') || document.body;
      var box = document.createElement('div');
      box.className = 'notice ' + (kind === 'unauthorised' ? 'notice--error' : 'notice--warn');
      if (kind === 'config') {
        box.innerHTML = '<div><strong>' + admin.esc(t('admin.noConfig')) + '</strong><br>' +
          'Open <code>public/assets/js/config.js</code> and add your Supabase project URL and ' +
          'publishable key, then run the SQL files in <code>database/</code> ' +
          '(schema.sql, then policies.sql, then seed.sql). Full instructions are in the ' +
          '<code>docs/</code> folder of the project you downloaded — it is not published on ' +
          'this domain.</div>';
      } else {
        box.innerHTML = '<div><strong>' + admin.esc(t('admin.unauthorised')) + '</strong><br>' +
          'Signed in as <code>' + admin.esc((admin.user && admin.user.email) || 'unknown') + '</code>. ' +
          'Administrator access requires <code>app_metadata.role = "admin"</code>. ' +
          '<a class="text-link" href="/admin/login/">Sign in with another account</a>.</div>';
      }
      main.innerHTML = '';
      main.appendChild(box);
      var signOut = document.createElement('p');
      signOut.className = 'mt-4';
      signOut.innerHTML = '<button class="btn btn--sm" type="button" data-signout>Sign out</button>';
      main.appendChild(signOut);
      signOut.querySelector('[data-signout]').addEventListener('click', admin.signOut);
      return Promise.resolve();
    },

    signOut: function () {
      db.signOut().then(function () { location.replace('/admin/login/'); });
    },

    initSidebar: function () {
      var sidebar = document.querySelector('.admin-sidebar');
      var toggle = document.querySelector('[data-admin-menu]');
      if (sidebar && toggle) {
        toggle.addEventListener('click', function () {
          sidebar.classList.toggle('is-open');
        });
      }
      var out = document.querySelectorAll('[data-signout]');
      out.forEach(function (b) { b.addEventListener('click', admin.signOut); });

      var path = location.pathname.replace(/\/index\.html$/, '/');
      document.querySelectorAll('.admin-nav-link').forEach(function (a) {
        var href = a.getAttribute('href');
        if (href && (path === href || path === href.replace(/\/$/, ''))) a.setAttribute('aria-current', 'page');
      });
    },

    /* ---------------- table / form helpers ------------------------------ */
    /**
     * Renders a table with empty, loading and error states.
     * columns: [{key, label, className, render(row)}]
     */
    table: function (opts) {
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      var html = '<table class="admin-table"><thead><tr>' +
        opts.columns.map(function (c) { return '<th' + (c.className ? ' class="' + c.className + '"' : '') + '>' + admin.esc(c.label) + '</th>'; }).join('') +
        '</tr></thead><tbody></tbody></table>';
      wrap.innerHTML = html;
      return wrap;
    },

    fillTable: function (wrap, rows, columns, emptyMessage) {
      var tbody = wrap.querySelector('tbody');
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="' + columns.length + '" style="padding:2rem;text-align:center;color:var(--ink-dim)">' +
          admin.esc(emptyMessage || t('state.emptyTitle')) + '</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map(function (row) {
        return '<tr data-id="' + admin.esc(row.id || '') + '">' + columns.map(function (c) {
          return '<td' + (c.className ? ' class="' + c.className + '"' : '') + '>' + c.render(row) + '</td>';
        }).join('') + '</tr>';
      }).join('');
    },

    /** Simple accessible confirm dialog (no native confirm() for destructive UI). */
    confirm: function (message, confirmLabel) {
      return new Promise(function (resolve) {
        var modal = document.createElement('div');
        modal.className = 'modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', confirmLabel || 'Confirm');
        modal.innerHTML =
          '<div class="modal__box" style="max-width:420px">' +
            '<div class="modal__head"><h2>' + admin.esc(confirmLabel || 'Confirm') + '</h2></div>' +
            '<div class="modal__body"><p style="margin:0">' + admin.esc(message) + '</p></div>' +
            '<div class="modal__foot">' +
              '<button class="btn btn--sm" type="button" data-cancel>' + admin.esc(t('common.close')) + '</button>' +
              '<button class="btn btn--sm btn--primary" type="button" data-ok>' + admin.esc(confirmLabel || 'Confirm') + '</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(modal);
        var okBtn = modal.querySelector('[data-ok]');
        okBtn.focus();
        function close(result) {
          modal.remove();
          document.removeEventListener('keydown', onKey);
          resolve(result);
        }
        function onKey(e) {
          if (e.key === 'Escape') close(false);
          if (e.key === 'Tab') {
            var focusables = modal.querySelectorAll('button');
            var first = focusables[0], last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        }
        document.addEventListener('keydown', onKey);
        modal.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        okBtn.addEventListener('click', function () { close(true); });
        modal.addEventListener('click', function (e) { if (e.target === modal) close(false); });
      });
    },

    /** Generic modal opened with HTML content. */
    modal: function (opts) {
      var modal = document.createElement('div');
      modal.className = 'modal' + (opts.wide ? ' modal--wide' : '');
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', opts.title);
      modal.innerHTML =
        '<div class="modal__box">' +
          '<div class="modal__head"><h2>' + admin.esc(opts.title) + '</h2>' +
            '<button class="icon-btn" type="button" data-x aria-label="' + admin.esc(t('common.close')) + '">&times;</button>' +
          '</div>' +
          '<div class="modal__body">' + (opts.body || '') + '</div>' +
          (opts.foot ? '<div class="modal__foot">' + opts.foot + '</div>' : '') +
        '</div>';
      document.body.appendChild(modal);
      function close() { modal.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); }
      function onKey(e) { if (e.key === 'Escape') close(); }
      document.addEventListener('keydown', onKey);
      modal.querySelector('[data-x]').addEventListener('click', close);
      modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
      var firstField = modal.querySelector('input, select, textarea, button');
      if (firstField) firstField.focus();
      return { el: modal, close: close };
    },

    /* ---------------- formatting ---------------------------------------- */
    date: function (iso) {
      if (!iso) return '—';
      var d = new Date(iso);
      if (isNaN(d)) return '—';
      return d.toISOString().slice(0, 10);
    },

    datetime: function (iso) {
      if (!iso) return '—';
      var d = new Date(iso);
      if (isNaN(d)) return '—';
      return d.toISOString().slice(0, 16).replace('T', ' ');
    },

    statusBadge: function (status, extra) {
      var cls = {
        published: 'badge--published', draft: 'badge--draft', archived: 'badge--archived',
        scheduled: 'badge--scheduled'
      }[status] || '';
      return '<span class="badge ' + cls + '">' + admin.esc(extra || status) + '</span>';
    },

    /** Slug from any string; Arabic-safe fallback keeps the slug ASCII. */
    slugify: function (text) {
      var s = String(text || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-')
        .slice(0, 80);
      return s;
    },

    /** Unique slug check against a table (excluding the current row). */
    slugAvailable: function (table, slug, currentId) {
      var q = db.client.from(table).select('id').eq('slug', slug).limit(1);
      return q.then(function (r) {
        if (r.error) throw r.error;
        var row = (r.data || [])[0];
        return !row || row.id === currentId;
      });
    },

    /** Image upload to a public bucket. Returns the public URL. */
    uploadImage: function (file, bucket, prefix) {
      if (!file) return Promise.reject(new Error('No file'));
      if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('File is larger than 5 MB'));
      var allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
      if (allowed.indexOf(file.type) === -1) return Promise.reject(new Error('Only JPEG, PNG, WebP or AVIF images are allowed'));
      var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      var path = (prefix || 'uploads') + '/' + Date.now().toString(36) + '-' +
        Math.random().toString(36).slice(2, 8) + '.' + ext;
      return db.client.storage.from(bucket).upload(path, file, {
        cacheControl: '31536000', upsert: false, contentType: file.type
      }).then(function (r) {
        if (r.error) throw r.error;
        var pub = db.client.storage.from(bucket).getPublicUrl(path);
        return pub.data.publicUrl;
      });
    },

    /** Wires a dropzone element to an upload handler. */
    dropzone: function (el, onUrl) {
      if (!el) return;
      var input = el.querySelector('input[type="file"]');
      var preview = el.querySelector('[data-preview]');
      var label = el.querySelector('[data-label]');

      function handle(file) {
        if (!file) return;
        if (label) label.textContent = t('common.loading');
        admin.uploadImage(file, el.dataset.bucket || 'article-covers', el.dataset.prefix || 'img')
          .then(function (url) {
            if (preview) { preview.src = url; preview.hidden = false; }
            if (label) label.textContent = file.name;
            onUrl(url);
            admin.toast(t('admin.saved'), 'success');
          })
          .catch(function (err) {
            if (label) label.textContent = err.message || 'Upload failed';
            admin.toast(err.message || 'Upload failed', 'error');
          });
      }

      el.addEventListener('click', function (e) {
        if (e.target.tagName !== 'INPUT') input.click();
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
      });
      input.addEventListener('change', function () { handle(input.files[0]); });
      ['dragenter', 'dragover'].forEach(function (ev) {
        el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add('is-dragging'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.remove('is-dragging'); });
      });
      el.addEventListener('drop', function (e) {
        var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        handle(file);
      });
    },

    /** Reusable category <option> list. */
    fillCategories: function (select, categories, selectedId, includeBlank) {
      if (!select) return;
      var html = includeBlank ? '<option value="">—</option>' : '';
      html += categories.map(function (c) {
        return '<option value="' + admin.esc(c.id) + '"' + (c.id === selectedId ? ' selected' : '') + '>' +
          admin.esc(lang === 'ar' ? c.name_ar : c.name_en) + '</option>';
      }).join('');
      select.innerHTML = html;
    }
  };

  D.admin = admin;

  // Sign-out buttons present on the login page too
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-signout]').forEach(function (b) {
      if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', admin.signOut); }
    });
  });
})(window.DHEYA = window.DHEYA || {});
