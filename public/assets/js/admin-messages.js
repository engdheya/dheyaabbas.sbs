/* ==========================================================================
   DHEYA ABBAS — admin-messages.js
   Contact form inbox. Read-only except for the status field; messages are
   deleted deliberately, never automatically.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;
  var esc = admin.esc;

  var state = { rows: [], filter: '' };

  function statusBadge(status) {
    var cls = { new: 'badge--new', read: 'badge--off', replied: 'badge--active', archived: 'badge--archived' }[status] || '';
    return '<span class="badge ' + cls + '">' + esc(status) + '</span>';
  }

  function render() {
    var host = document.querySelector('[data-messages-table]');
    if (!host) return;
    var rows = state.rows.filter(function (m) { return !state.filter || m.status === state.filter; });

    var count = document.querySelector('[data-msg-count]');
    if (count) count.textContent = rows.length + ' of ' + state.rows.length + ' messages';

    var columns = [
      { label: 'From', className: 'title-cell', render: function (m) {
          return '<strong>' + esc(m.name) + '</strong><span>' + esc(m.email) + '</span>';
        } },
      { label: 'Subject', render: function (m) { return esc(m.subject); } },
      { label: 'Received', className: 'faint tiny', render: function (m) { return admin.datetime(m.created_at); } },
      { label: 'Lang', render: function (m) { return '<span class="badge">' + esc(m.locale) + '</span>'; } },
      { label: 'Status', render: function (m) { return statusBadge(m.status); } },
      { label: '', className: 'col-actions', render: function (m) {
          return '<button class="btn btn--sm" type="button" data-view="' + esc(m.id) + '">Open</button> ';
        } }
    ];

    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, rows, columns, 'No messages in this view.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-view');
      if (id) open(state.rows.filter(function (m) { return m.id === id; })[0]);
    });
  }

  function load() {
    return db.client.from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .then(function (r) {
        if (r.error) throw r.error;
        state.rows = r.data || [];
        render();
      });
  }

  function open(msg) {
    if (!msg) return;
    var modal = admin.modal({
      title: msg.subject,
      wide: true,
      body:
        '<dl class="fact-list" style="margin:0">' +
          '<li><span>From</span><span>' + esc(msg.name) + ' &lt;' + esc(msg.email) + '&gt;</span></li>' +
          '<li><span>Received</span><span>' + admin.datetime(msg.created_at) + '</span></li>' +
          '<li><span>Language</span><span>' + esc(msg.locale) + '</span></li>' +
          '<li><span>Source</span><span>' + esc(msg.source) + '</span></li>' +
        '</dl>' +
        '<div class="prose" style="max-width:none;white-space:pre-wrap;font-size:var(--fs-300)">' +
          esc(msg.message) + '</div>' +
        '<div class="field"><label for="m-status">Status</label>' +
          '<select class="select" id="m-status">' +
            ['new', 'read', 'replied', 'archived'].map(function (s) {
              return '<option value="' + s + '"' + (msg.status === s ? ' selected' : '') + '>' + s + '</option>';
            }).join('') + '</select></div>',
      foot:
        '<a class="btn btn--sm" href="mailto:' + esc(msg.email) + '?subject=' +
          encodeURIComponent('Re: ' + msg.subject) + '">Reply by email</a>' +
        '<button class="btn btn--sm btn--ghost" type="button" data-delete>Delete</button>' +
        '<button class="btn btn--sm btn--primary" type="button" data-save>Save status</button>'
    });

    if (msg.status === 'new') {
      db.client.from('contact_messages').update({ status: 'read' }).eq('id', msg.id)
        .then(function () { return load(); });
    }

    modal.el.querySelector('[data-save]').addEventListener('click', function () {
      var value = modal.el.querySelector('#m-status').value;
      db.client.from('contact_messages').update({ status: value }).eq('id', msg.id).then(function (r) {
        if (r.error) throw r.error;
        modal.close();
        admin.toast('Message updated', 'success');
        return load();
      }).catch(function (err) { admin.toast('Update failed: ' + err.message, 'error'); });
    });

    modal.el.querySelector('[data-delete]').addEventListener('click', function () {
      admin.confirm('Delete this message permanently?', 'Delete').then(function (ok) {
        if (!ok) return;
        db.client.from('contact_messages').delete().eq('id', msg.id).then(function (r) {
          if (r.error) throw r.error;
          modal.close();
          admin.toast('Message deleted', 'success');
          return load();
        }).catch(function (err) { admin.toast('Delete failed: ' + err.message, 'error'); });
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('[data-messages-table]')) return;
    admin.guard().then(function (session) {
      if (!session) return;
      load().catch(function (err) {
        document.querySelector('[data-messages-table]').innerHTML =
          '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Messages could not be loaded. ' +
          esc(err.message || '') + '</p>';
      });
      var filter = document.querySelector('[data-msg-filter]');
      if (filter) filter.addEventListener('change', function () {
        state.filter = filter.value;
        render();
      });
    });
  });
})(window.DHEYA = window.DHEYA || {});
