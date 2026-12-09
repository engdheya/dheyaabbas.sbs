/* ==========================================================================
   DHEYA ABBAS — admin-overview.js
   Dashboard counts. Every figure is a real query result — when the database
   is empty the dashboard says zero instead of inventing a number.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;

  function setStat(key, value) {
    var el = document.querySelector('[data-stat="' + key + '"]');
    if (!el) return;
    if (typeof value === 'number' && isFinite(value)) {
      el.textContent = value.toLocaleString('en-GB');
    } else {
      el.textContent = '—';
      el.title = 'This figure could not be read from the database.';
    }
  }

  /* Supabase returns count in the response when head:true + count:'exact'. */
  function count(table, apply) {
    var q = db.client.from(table).select('id', { count: 'exact', head: true });
    if (apply) q = apply(q);
    return q.then(function (r) {
      if (r.error) throw r.error;
      return r.count || 0;
    });
  }

  function loadStats() {
    var nowIso = new Date().toISOString();

    Promise.all([
      count('articles', function (q) { return q.eq('status', 'published').lte('published_at', nowIso); }),
      count('articles', function (q) { return q.eq('status', 'draft'); }),
      count('articles', function (q) { return q.eq('status', 'published').gt('published_at', nowIso); }),
      count('projects', null),
      count('contact_messages', function (q) { return q.eq('status', 'new'); }),
      count('advertisements', function (q) {
        return q.eq('is_active', true).lte('starts_at', nowIso)
          .or('ends_at.is.null,ends_at.gt.' + nowIso);
      })
    ]).then(function (values) {
      setStat('published', values[0]);
      setStat('drafts', values[1]);
      setStat('scheduled', values[2]);
      setStat('projects', values[3]);
      setStat('messages', values[4]);
      // Number(value) rather than truthiness: zero live ads is a real answer,
      // not a missing one.
      setStat('advertisements', Number(values[5]));
    }).catch(function (err) {
      console.error('[admin overview] stats', err);
      ['published', 'drafts', 'scheduled', 'projects', 'messages', 'advertisements'].forEach(function (k) {
        setStat(k, '—');
      });
      var notice = document.querySelector('[data-setup-notice]');
      if (notice) {
        notice.hidden = false;
        notice.querySelector('strong').textContent = 'Counts could not be read.';
      }
    });

    // Views: counted from article_view_events through an admin-only function.
    // "—" means the figure could not be read — never a made-up zero.
    db.client.rpc('article_view_totals').then(function (r) {
      if (r.error) throw r.error;
      var total = (r.data || []).reduce(function (sum, row) { return sum + (row.total || 0); }, 0);
      setStat('views', total);
    }).catch(function () { setStat('views', '—'); });
  }

  function loadRecent() {
    var host = document.querySelector('[data-recent-articles]');
    if (!host) return;

    db.client.from('articles')
      .select('id,slug,title_en,status,is_starter_example,published_at,updated_at')
      .order('updated_at', { ascending: false })
      .limit(6)
      .then(function (r) {
        if (r.error) throw r.error;
        var rows = r.data || [];
        if (!rows.length) {
          host.innerHTML = '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">' +
            'No articles yet. <a class="text-link" href="/admin/article-editor.html">Write the first one</a>.</p>';
          return;
        }
        host.innerHTML = '<div class="table-wrap"><table class="admin-table" style="min-width:0">' +
          '<thead><tr><th>Title</th><th>Status</th><th>Updated</th></tr></thead><tbody>' +
          rows.map(function (a) {
            var status = a.status === 'published' && new Date(a.published_at) > new Date() ? 'scheduled' : a.status;
            return '<tr>' +
              '<td class="title-cell"><strong><a href="/admin/article-editor.html?id=' + encodeURIComponent(a.id) + '">' +
                admin.esc(a.title_en || '(untitled)') + '</a></strong><span>' + admin.esc(a.slug) + '</span></td>' +
              '<td>' + admin.statusBadge(status) +
                (a.is_starter_example ? ' <span class="badge badge--off">example</span>' : '') + '</td>' +
              '<td class="faint tiny">' + admin.datetime(a.updated_at) + '</td>' +
            '</tr>';
          }).join('') + '</tbody></table></div>';
      })
      .catch(function (err) {
        console.error('[admin overview] recent', err);
        host.innerHTML = '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Recent articles could not be loaded.</p>';
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    admin.guard().then(function (session) {
      if (!session) {
        var notice = document.querySelector('[data-setup-notice]');
        if (notice) notice.hidden = false;
        return;
      }
      loadStats();
      loadRecent();
    });
  });
})(window.DHEYA = window.DHEYA || {});
