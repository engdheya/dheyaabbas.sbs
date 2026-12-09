/* ==========================================================================
   DHEYA ABBAS — admin-articles.js
   Two screens share this module:
     · the article list  (/admin/articles.html)
     · the editor        (/admin/article-editor.html)
   Both operate only through Supabase with the signed-in admin session; the
   RLS policies decide whether the writes are allowed.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db, md = D.markdown;
  var esc = admin.esc;

  /* =======================================================================
     LIST
     ======================================================================= */
  var listState = { rows: [], categories: [], filters: { q: '', status: '', category: '' } };

  function renderList(host) {
    var columns = [
      { label: 'Title', className: 'title-cell', render: function (a) {
          return '<strong><a href="/admin/article-editor.html?id=' + encodeURIComponent(a.id) + '">' +
            esc(a.title_en || '—') + '</a></strong>' +
            '<span>' + esc(a.slug) + '</span>';
        } },
      { label: 'Arabic title', render: function (a) {
          return '<span dir="rtl" style="font-family:var(--font-arabic)">' + esc(a.title_ar || '—') + '</span>';
        } },
      { label: 'Category', render: function (a) {
          return esc(a.category ? (a.category.name_en || '—') : '—');
        } },
      { label: 'Status', render: function (a) {
          var status = a.status === 'published' && a.published_at && new Date(a.published_at) > new Date()
            ? 'scheduled' : a.status;
          return admin.statusBadge(status, status === 'scheduled' ? 'scheduled' : status) +
            (a.is_starter_example ? ' <span class="badge badge--off" title="Example row — replace or delete">example</span>' : '');
        } },
      { label: 'Featured', render: function (a) {
          return a.is_featured ? '<span class="badge badge--scheduled">featured</span>' : '<span class="faint">—</span>';
        } },
      { label: 'Published', className: 'faint tiny', render: function (a) { return admin.datetime(a.published_at); } },
      { label: '', className: 'col-actions', render: function (a) {
          return '<a class="btn btn--sm" href="/admin/article-editor.html?id=' + encodeURIComponent(a.id) + '">Edit</a> ' +
            (a.status === 'published'
              ? '<button class="btn btn--sm" type="button" data-unpublish="' + esc(a.id) + '">Unpublish</button> '
              : (a.is_starter_example
                  ? '<button class="btn btn--sm" type="button" disabled title="Example rows must stay drafts — edit and clear the example flag first">Publish</button> '
                  : '<button class="btn btn--sm" type="button" data-publish="' + esc(a.id) + '">Publish</button> ')) +
            '<button class="btn btn--sm btn--ghost" type="button" data-delete="' + esc(a.id) + '" ' +
            'aria-label="Delete ' + esc(a.title_en) + '">Delete</button>';
        } }
    ];

    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, filtered(), columns, 'No articles match this filter.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-delete');
      if (id) return removeArticle(id);

      id = e.target.getAttribute('data-publish');
      if (id) return setStatus(id, 'published');

      id = e.target.getAttribute('data-unpublish');
      if (id) return setStatus(id, 'draft');
    });
  }

  function filtered() {
    var f = listState.filters;
    return listState.rows.filter(function (a) {
      if (f.status && a.status !== f.status) return false;
      if (f.category && a.category_id !== f.category) return false;
      if (f.q) {
        var hay = (a.title_en + ' ' + a.title_ar + ' ' + a.slug).toLowerCase();
        if (hay.indexOf(f.q.toLowerCase()) === -1) return false;
      }
      return true;
    });
  }

  function removeArticle(id) {
    var row = listState.rows.filter(function (r) { return r.id === id; })[0];
    admin.confirm('Delete “' + (row ? row.title_en : 'this article') + '” permanently? ' +
      'Tags attached to it are removed too. This cannot be undone.', 'Delete').then(function (ok) {
      if (!ok) return;
      db.client.from('articles').delete().eq('id', id).then(function (r) {
        if (r.error) throw r.error;
        listState.rows = listState.rows.filter(function (x) { return x.id !== id; });
        renderList(document.querySelector('[data-articles-table]'));
        admin.toast('Article deleted', 'success');
      }).catch(function (err) {
        admin.toast('Delete failed: ' + err.message, 'error');
      });
    });
  }

  function setStatus(id, status) {
    var patch = { status: status };
    if (status === 'published') patch.published_at = new Date().toISOString();
    db.client.from('articles').update(patch).eq('id', id).then(function (r) {
      if (r.error) throw r.error;
      return loadArticles();
    }).then(function () {
      admin.toast(status === 'published' ? 'Article published' : 'Article unpublished', 'success');
    }).catch(function (err) {
      admin.toast('Update failed: ' + err.message, 'error');
    });
  }

  function loadArticles() {
    return db.client.from('articles')
      .select('id,slug,title_en,title_ar,status,is_featured,is_starter_example,category_id,published_at,updated_at,category:categories(id,name_en)')
      .order('updated_at', { ascending: false })
      .then(function (r) {
        if (r.error) throw r.error;
        listState.rows = r.data || [];
        var host = document.querySelector('[data-articles-table]');
        if (host) renderList(host);
      });
  }

  function initList() {
    var host = document.querySelector('[data-articles-table]');
    if (!host) return;

    Promise.all([
      loadArticles(),
      db.getCategories().then(function (cats) {
        listState.categories = cats;
        var sel = document.querySelector('[data-filter-category]');
        if (sel) {
          sel.innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
            return '<option value="' + esc(c.id) + '">' + esc(c.name_en) + '</option>';
          }).join('');
        }
      })
    ]).catch(function (err) {
      console.error('[admin articles] load', err);
      host.innerHTML = '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">' +
        'Articles could not be loaded. ' + esc(err.message || '') + '</p>';
    });

    var search = document.querySelector('[data-filter-search]');
    var status = document.querySelector('[data-filter-status]');
    var cat = document.querySelector('[data-filter-category]');

    function apply() {
      listState.filters.q = search ? search.value : '';
      listState.filters.status = status ? status.value : '';
      listState.filters.category = cat ? cat.value : '';
      renderList(host);
    }

    [search, status, cat].forEach(function (el) {
      if (el) el.addEventListener('input', apply);
    });
  }

  /* =======================================================================
     EDITOR
     ======================================================================= */
  var editor = {
    id: null,
    categories: [],
    dirty: false
  };

  function field(sel) { return document.querySelector(sel); }

  function setStatusMessage(msg, state) {
    var el = field('[data-form-status]');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.dataset.state = state || 'info';
  }

  function updateStats() {
    var en = field('[data-content="en"]').value;
    var ar = field('[data-content="ar"]').value;
    var words = Math.max(D.ui.wordCount(en), D.ui.wordCount(ar));
    var minutes = Math.max(1, Math.round(words / 220));
    field('[data-wordcount]').textContent = words + ' words';
    field('[data-readtime]').textContent = minutes + ' min read';
    var rt = field('[data-reading-time]');
    if (rt && !rt.dataset.touched) rt.value = minutes;
  }

  function wireMarkdownBar() {
    document.querySelectorAll('[data-mdbar]').forEach(function (bar) {
      var langKey = bar.getAttribute('data-mdbar');
      var area = field('[data-content="' + langKey + '"]');
      bar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-md]');
        if (!btn || !area) return;
        var kind = btn.getAttribute('data-md');
        var start = area.selectionStart, end = area.selectionEnd;
        var text = area.value;
        var selected = text.slice(start, end);
        var before = '', after = '', wrapNewlineBefore = false, wrapNewlineAfter = false;

        switch (kind) {
          case 'h2': before = '## '; break;
          case 'bold': before = '**'; after = '**'; break;
          case 'italic': before = '*'; after = '*'; break;
          case 'link': before = '['; after = '](https://)'; break;
          case 'code': before = '`'; after = '`'; break;
          case 'pre': before = '```\n'; after = '\n```'; wrapNewlineBefore = true; wrapNewlineAfter = true; break;
          case 'ul': before = '- '; break;
          case 'quote': before = '> '; break;
          case 'table':
            before = '| Column | Column |\n| --- | --- |\n| ';
            after = ' |  |';
            wrapNewlineBefore = true;
            break;
        }

        var insert = (wrapNewlineBefore && start > 0 && text[start - 1] !== '\n' ? '\n' : '') +
          before + (selected || '') + after;
        area.value = text.slice(0, start) + insert + text.slice(end);
        area.focus();
        var caret = start + insert.length - after.length;
        area.setSelectionRange(caret, caret);
        updateStats();
      });
    });
  }

  function wireLangTabs() {
    document.querySelectorAll('[data-lang-tab]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var langKey = tab.getAttribute('data-lang-tab');
        document.querySelectorAll('[data-lang-tab]').forEach(function (t) {
          t.setAttribute('aria-selected', String(t === tab));
        });
        document.querySelectorAll('[data-lang-pane]').forEach(function (p) {
          p.hidden = p.getAttribute('data-lang-pane') !== langKey;
        });
      });
    });
  }

  function wirePreview() {
    var btn = field('[data-toggle-preview]');
    var wrap = field('[data-preview-wrap]');
    var out = field('[data-preview]');
    if (!btn || !wrap) return;

    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      wrap.hidden = open;
      btn.textContent = open ? 'Show preview' : 'Hide preview';
      if (!open) {
        var activePane = document.querySelector('[data-lang-pane]:not([hidden])');
        var key = activePane ? activePane.getAttribute('data-lang-pane') : 'en';
        out.innerHTML = md.render(field('[data-content="' + key + '"]').value);
        out.setAttribute('dir', key === 'ar' ? 'rtl' : 'ltr');
        if (document.body) out.style.fontFamily = key === 'ar' ? 'var(--font-arabic)' : '';
      }
    });
  }

  function autoSlug() {
    var slug = field('[data-slug]');
    var titleEn = field('[data-title="en"]');
    if (!slug || !titleEn) return;
    var manual = false;
    slug.addEventListener('input', function () { manual = true; });
    titleEn.addEventListener('input', function () {
      if (manual || slug.value) return;
      slug.value = admin.slugify(titleEn.value);
    });
  }

  function collect() {
    var publishedAt = field('#published_at').value;
    var status = field('[data-status-select]').value;
    return {
      slug: admin.slugify(field('#slug').value || field('[data-title="en"]').value),
      title_en: field('[data-title="en"]').value.trim(),
      title_ar: field('[data-title="ar"]').value.trim(),
      excerpt_en: field('[data-excerpt="en"]').value.trim(),
      excerpt_ar: field('[data-excerpt="ar"]').value.trim(),
      content_en: field('[data-content="en"]').value,
      content_ar: field('[data-content="ar"]').value,
      category_id: field('[data-category-select]').value || null,
      status: status,
      is_featured: field('#is_featured').checked,
      is_starter_example: !!field('#is_starter_example').checked,
      published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
      reading_time_minutes: Number(field('[data-reading-time]').value) || 1,
      cover_image_url: field('[data-cover-url]').value.trim() || null,
      cover_image_alt_en: field('#cover_alt_en').value.trim() || null,
      cover_image_alt_ar: field('#cover_alt_ar').value.trim() || null
    };
  }

  function validate(data) {
    var problems = [];
    if (data.title_en.length < 3) problems.push('English title is required (3+ characters).');
    if (data.title_ar.length < 3) problems.push('Arabic title is required (3+ characters).');
    if (!data.slug) problems.push('A URL slug is required.');
    if (data.status === 'published' && !data.published_at) {
      problems.push('A publish date is required before an article can be published.');
    }
    if (data.is_starter_example && data.status === 'published') {
      problems.push('This row is flagged as an example. Clear that flag before publishing it.');
    }
    if (data.cover_image_url && !/^https?:\/\//.test(data.cover_image_url)) {
      problems.push('The cover image URL must start with http:// or https://');
    }
    return problems;
  }

  /**
   * Replaces the article's tags.
   * Existing tags are reused by slug; new ones are inserted with
   * "ignore duplicates" so a concurrent create cannot fail the save.
   */
  function saveTags(articleId, raw) {
    var names = String(raw || '').split(',')
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .slice(0, 12);

    var clear = db.client.from('article_tags').delete().eq('article_id', articleId);
    if (!names.length) return clear;

    var wanted = [];
    names.forEach(function (name) {
      var slug = admin.slugify(name);
      if (slug && !wanted.some(function (w) { return w.slug === slug; })) {
        wanted.push({ slug: slug, name_en: name, name_ar: name });
      }
    });

    return clear.then(function (del) {
      if (del.error) throw del.error;
      // Create anything missing; ignoreDuplicates keeps existing rows intact.
      return db.client.from('tags').upsert(wanted, {
        onConflict: 'slug', ignoreDuplicates: true
      });
    }).then(function (r) {
      if (r.error) throw r.error;
      return db.client.from('tags').select('id,slug')
        .in('slug', wanted.map(function (w) { return w.slug; }));
    }).then(function (r) {
      if (r.error) throw r.error;
      var rows = r.data || [];
      if (!rows.length) return;
      return db.client.from('article_tags').insert(rows.map(function (t) {
        return { article_id: articleId, tag_id: t.id };
      }));
    });
  }

  function submit(e) {
    e.preventDefault();
    var data = collect();
    var problems = validate(data);
    if (problems.length) {
      setStatusMessage(problems.join(' '), 'error');
      return;
    }

    var saveBtn = field('[data-save]');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    setStatusMessage('Saving…', 'info');

    var tagsValue = field('[data-tags]').value;

    var unique = admin.slugAvailable('articles', data.slug, editor.id).then(function (ok) {
      if (!ok) throw new Error('That slug is already used by another article. Choose a different one.');
    });

    unique.then(function () {
      if (editor.id) {
        return db.client.from('articles').update(data).eq('id', editor.id).select('id').single();
      }
      return db.client.from('articles').insert(data).select('id').single();
    }).then(function (r) {
      if (r.error) throw r.error;
      var id = r.data.id;
      editor.id = id;
      return saveTags(id, tagsValue).then(function () { return id; });
    }).then(function (id) {
      setStatusMessage('Saved. ' + (data.status === 'published'
        ? (new Date(data.published_at) > new Date() ? 'Scheduled for ' + admin.datetime(data.published_at) + '.' : 'Published.')
        : 'Kept as ' + data.status + '.'), 'success');
      admin.toast('Article saved', 'success');
      if (!location.search.match(/[?&]id=/)) {
        history.replaceState(null, '', '/admin/article-editor.html?id=' + encodeURIComponent(id));
      }
      editor.dirty = false;
    }).catch(function (err) {
      console.error('[admin editor] save', err);
      setStatusMessage('Save failed: ' + (err.message || 'unknown error'), 'error');
    }).then(function () {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save article';
    });
  }

  /** Keeps the example-row warning visible while the flag is set. */
  function syncExampleNotice() {
    var flag = field('#is_starter_example');
    var notice = field('[data-example-notice]');
    if (!flag || !notice) return;
    notice.hidden = !flag.checked;
  }

  function loadEditor(id, quiet) {
    return Promise.all([
      db.client.from('articles').select('*').eq('id', id).single(),
      db.getCategories(),
      db.client.from('article_tags').select('tags(name_en,slug)').eq('article_id', id)
    ]).then(function (res) {
      var r = res[0], cats = res[1], tags = res[2];
      if (r.error) throw r.error;
      var a = r.data;
      editor.id = a.id;

      field('[data-title="en"]').value = a.title_en || '';
      field('[data-title="ar"]').value = a.title_ar || '';
      field('[data-excerpt="en"]').value = a.excerpt_en || '';
      field('[data-excerpt="ar"]').value = a.excerpt_ar || '';
      field('[data-content="en"]').value = a.content_en || '';
      field('[data-content="ar"]').value = a.content_ar || '';
      field('#slug').value = a.slug || '';
      field('#status').value = a.status || 'draft';
      field('#is_featured').checked = !!a.is_featured;
      var exampleFlag = field('#is_starter_example');
      if (exampleFlag) exampleFlag.checked = !!a.is_starter_example;
      syncExampleNotice();
      field('#published_at').value = a.published_at
        ? new Date(a.published_at).toISOString().slice(0, 16) : '';
      field('[data-cover-url]').value = a.cover_image_url || '';
      field('#cover_alt_en').value = a.cover_image_alt_en || '';
      field('#cover_alt_ar').value = a.cover_image_alt_ar || '';
      field('[data-reading-time]').value = a.reading_time_minutes || 1;

      admin.fillCategories(field('[data-category-select]'), cats, a.category_id, true);
      editor.categories = cats;

      if (!tags.error && tags.data) {
        field('[data-tags]').value = tags.data.map(function (row) {
          return row.tags ? row.tags.name_en : '';
        }).filter(Boolean).join(', ');
      }

      var preview = field('[data-dropzone] [data-preview]');
      if (preview && a.cover_image_url) { preview.src = a.cover_image_url; preview.hidden = false; }

      updateStats();
      if (!quiet) setStatusMessage('', 'info');
      document.title = (a.title_en || 'Article') + ' — Editor';
    });
  }

  function initEditor() {
    var form = document.querySelector('[data-article-form]');
    if (!form) return;

    wireLangTabs();
    wireMarkdownBar();
    wirePreview();
    autoSlug();
    field('#published_at').value = '' ;

    form.querySelectorAll('[data-content]').forEach(function (el) {
      el.addEventListener('input', updateStats);
    });
    var rt = field('[data-reading-time]');
    if (rt) rt.addEventListener('input', function () { rt.dataset.touched = '1'; });

    var exampleFlag = field('#is_starter_example');
    if (exampleFlag) exampleFlag.addEventListener('change', syncExampleNotice);

    admin.dropzone(field('[data-dropzone]'), function (url) {
      field('[data-cover-url]').value = url;
    });
    var urlField = field('[data-cover-url]');
    if (urlField) urlField.addEventListener('input', function () {
      if (!urlField.value) return;
      var preview = field('[data-dropzone] [data-preview]');
      if (preview) { preview.src = urlField.value; preview.hidden = false; }
    });

    form.addEventListener('submit', submit);

    form.addEventListener('input', function () {
      if (editor.id || field('[data-title="en"]').value) editor.dirty = true;
    });
    window.addEventListener('beforeunload', function (e) {
      if (editor.dirty) { e.preventDefault(); e.returnValue = ''; }
    });

    db.getCategories().then(function (cats) {
      editor.categories = cats;
      admin.fillCategories(field('[data-category-select]'), cats, null, true);
    }).catch(function () { /* categories are optional */ });

    var id = new URLSearchParams(location.search).get('id');
    if (id) {
      loadEditor(id).catch(function (err) {
        setStatusMessage('Article could not be loaded: ' + err.message, 'error');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var isList = document.querySelector('[data-articles-table]');
    var isEditor = document.querySelector('[data-article-form]');
    if (!isList && !isEditor) return;

    admin.guard().then(function (session) {
      if (!session) return;
      if (isList) initList();
      if (isEditor) initEditor();
    });
  });
})(window.DHEYA = window.DHEYA || {});
