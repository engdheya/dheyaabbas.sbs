/* ==========================================================================
   DHEYA ABBAS — admin-taxonomy.js
   Categories and tags. Both carry English and Arabic names; slugs are stable
   and validated because they appear in URLs and filters.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;
  var esc = admin.esc;

  var state = { categories: [], tags: [], categoryCounts: {} };

  /* ---------------- categories ---------------------------------------- */
  function renderCategories() {
    var host = document.querySelector('[data-categories-table]');
    if (!host) return;
    var columns = [
      { label: 'Name (EN)', className: 'title-cell', render: function (c) {
          return '<strong>' + esc(c.name_en) + '</strong><span>/' + esc(c.slug) + '</span>';
        } },
      { label: 'Name (AR)', render: function (c) {
          return '<span dir="rtl" style="font-family:var(--font-arabic)">' + esc(c.name_ar) + '</span>';
        } },
      { label: 'Articles', className: 'col-num', render: function (c) {
          return String(state.categoryCounts[c.slug] || 0);
        } },
      { label: 'Order', className: 'col-num', render: function (c) { return String(c.sort_order || 0); } },
      { label: '', className: 'col-actions', render: function (c) {
          return '<button class="btn btn--sm" type="button" data-edit="' + esc(c.id) + '">Edit</button> ' +
            '<button class="btn btn--sm btn--ghost" type="button" data-delete="' + esc(c.id) + '">Delete</button>';
        } }
    ];
    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, state.categories, columns, 'No categories yet.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-edit');
      if (id) return openCategory(state.categories.filter(function (c) { return c.id === id; })[0]);
      id = e.target.getAttribute('data-delete');
      if (id) return removeCategory(id);
    });
  }

  function openCategory(cat) {
    var isNew = !cat;
    cat = cat || {};
    var modal = admin.modal({
      title: isNew ? 'New category' : 'Edit category',
      body:
        '<form class="form" data-cat-form>' +
          '<div class="field"><label for="c-en">Name (English) <span class="req">*</span></label>' +
            '<input class="input" id="c-en" type="text" required maxlength="80" value="' + esc(cat.name_en || '') + '"></div>' +
          '<div class="field"><label for="c-ar">Name (Arabic) <span class="req">*</span></label>' +
            '<input class="input" id="c-ar" type="text" required maxlength="80" dir="rtl" value="' + esc(cat.name_ar || '') + '"></div>' +
          '<div class="field"><label for="c-slug">Slug</label>' +
            '<input class="input" id="c-slug" type="text" pattern="[a-z0-9-]+" value="' + esc(cat.slug || '') + '" placeholder="auto">' +
            '<p class="field__hint">Used in /articles.html?category=… links.</p></div>' +
          '<div class="field"><label for="c-desc-en">Description (English)</label>' +
            '<input class="input" id="c-desc-en" type="text" maxlength="160" value="' + esc(cat.description_en || '') + '"></div>' +
          '<div class="field"><label for="c-desc-ar">Description (Arabic)</label>' +
            '<input class="input" id="c-desc-ar" type="text" maxlength="160" dir="rtl" value="' + esc(cat.description_ar || '') + '"></div>' +
          '<div class="field"><label for="c-order">Sort order</label>' +
            '<input class="input" id="c-order" type="number" min="0" max="999" value="' + (cat.sort_order || 0) + '"></div>' +
        '</form>',
      foot: '<button class="btn btn--sm" type="button" data-cancel>Cancel</button>' +
            '<button class="btn btn--sm btn--primary" type="button" data-save>Save</button>'
    });

    var form = modal.el.querySelector('[data-cat-form]');
    var nameEn = form.querySelector('#c-en'), slug = form.querySelector('#c-slug');
    nameEn.addEventListener('input', function () { if (!slug.value) slug.value = admin.slugify(nameEn.value); });
    modal.el.querySelector('[data-cancel]').addEventListener('click', modal.close);

    modal.el.querySelector('[data-save]').addEventListener('click', function () {
      var payload = {
        name_en: nameEn.value.trim(),
        name_ar: form.querySelector('#c-ar').value.trim(),
        slug: admin.slugify(slug.value || nameEn.value),
        description_en: form.querySelector('#c-desc-en').value.trim() || null,
        description_ar: form.querySelector('#c-desc-ar').value.trim() || null,
        sort_order: Number(form.querySelector('#c-order').value) || 0
      };
      if (!payload.name_en || !payload.name_ar || !payload.slug) {
        admin.toast('English name, Arabic name and a slug are required', 'error'); return;
      }
      var op = isNew
        ? db.client.from('categories').insert(payload)
        : db.client.from('categories').update(payload).eq('id', cat.id);
      op.then(function (r) {
        if (r.error) throw r.error;
        modal.close();
        admin.toast('Category saved', 'success');
        return loadCategories();
      }).catch(function (err) {
        admin.toast(/duplicate|unique/i.test(err.message) ? 'That slug already exists' : 'Save failed: ' + err.message, 'error');
      });
    });
  }

  function removeCategory(id) {
    var c = state.categories.filter(function (x) { return x.id === id; })[0];
    var count = c ? (state.categoryCounts[c.slug] || 0) : 0;
    admin.confirm('Delete “' + (c ? c.name_en : '') + '”?' +
      (count ? ' ' + count + ' published article(s) will lose this category (they stay published).' : ''),
      'Delete').then(function (ok) {
      if (!ok) return;
      db.client.from('categories').delete().eq('id', id).then(function (r) {
        if (r.error) throw r.error;
        return loadCategories();
      }).then(function () { admin.toast('Category deleted', 'success'); })
        .catch(function (err) { admin.toast('Delete failed: ' + err.message, 'error'); });
    });
  }

  function loadCategories() {
    return Promise.all([db.getCategories(), db.getCategoryCounts()]).then(function (res) {
      state.categories = res[0];
      state.categoryCounts = res[1] || {};
      renderCategories();
    });
  }

  /* ---------------- tags ---------------------------------------------- */
  function renderTags() {
    var host = document.querySelector('[data-tags-table]');
    if (!host) return;
    var columns = [
      { label: 'Tag (EN)', className: 'title-cell', render: function (t) {
          return '<strong>' + esc(t.name_en) + '</strong><span>/' + esc(t.slug) + '</span>';
        } },
      { label: 'Tag (AR)', render: function (t) {
          return '<span dir="rtl" style="font-family:var(--font-arabic)">' + esc(t.name_ar) + '</span>';
        } },
      { label: '', className: 'col-actions', render: function (t) {
          return '<button class="btn btn--sm" type="button" data-edit="' + esc(t.id) + '">Edit</button> ' +
            '<button class="btn btn--sm btn--ghost" type="button" data-delete="' + esc(t.id) + '">Delete</button>';
        } }
    ];
    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, state.tags, columns, 'No tags yet. Tags can also be created while editing an article.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-edit');
      if (id) return openTag(state.tags.filter(function (t) { return t.id === id; })[0]);
      id = e.target.getAttribute('data-delete');
      if (id) return removeTag(id);
    });
  }

  function openTag(tag) {
    var isNew = !tag;
    tag = tag || {};
    var modal = admin.modal({
      title: isNew ? 'New tag' : 'Edit tag',
      body:
        '<form class="form" data-tag-form>' +
          '<div class="field"><label for="t-en">Name (English) <span class="req">*</span></label>' +
            '<input class="input" id="t-en" type="text" required maxlength="60" value="' + esc(tag.name_en || '') + '"></div>' +
          '<div class="field"><label for="t-ar">Name (Arabic) <span class="req">*</span></label>' +
            '<input class="input" id="t-ar" type="text" required maxlength="60" dir="rtl" value="' + esc(tag.name_ar || '') + '"></div>' +
          '<div class="field"><label for="t-slug">Slug</label>' +
            '<input class="input" id="t-slug" type="text" pattern="[a-z0-9-]+" value="' + esc(tag.slug || '') + '" placeholder="auto"></div>' +
        '</form>',
      foot: '<button class="btn btn--sm" type="button" data-cancel>Cancel</button>' +
            '<button class="btn btn--sm btn--primary" type="button" data-save>Save</button>'
    });

    var form = modal.el.querySelector('[data-tag-form]');
    var nameEn = form.querySelector('#t-en'), slug = form.querySelector('#t-slug');
    nameEn.addEventListener('input', function () { if (!slug.value) slug.value = admin.slugify(nameEn.value); });
    modal.el.querySelector('[data-cancel]').addEventListener('click', modal.close);

    modal.el.querySelector('[data-save]').addEventListener('click', function () {
      var payload = {
        name_en: nameEn.value.trim(),
        name_ar: form.querySelector('#t-ar').value.trim(),
        slug: admin.slugify(slug.value || nameEn.value)
      };
      if (!payload.name_en || !payload.name_ar || !payload.slug) {
        admin.toast('English name, Arabic name and a slug are required', 'error'); return;
      }
      var op = isNew
        ? db.client.from('tags').insert(payload)
        : db.client.from('tags').update(payload).eq('id', tag.id);
      op.then(function (r) {
        if (r.error) throw r.error;
        modal.close();
        admin.toast('Tag saved', 'success');
        return loadTags();
      }).catch(function (err) {
        admin.toast(/duplicate|unique/i.test(err.message) ? 'That slug already exists' : 'Save failed: ' + err.message, 'error');
      });
    });
  }

  function removeTag(id) {
    admin.confirm('Delete this tag? It is removed from any article that uses it.', 'Delete').then(function (ok) {
      if (!ok) return;
      db.client.from('tags').delete().eq('id', id).then(function (r) {
        if (r.error) throw r.error;
        return loadTags();
      }).then(function () { admin.toast('Tag deleted', 'success'); })
        .catch(function (err) { admin.toast('Delete failed: ' + err.message, 'error'); });
    });
  }

  function loadTags() {
    return db.getTags().then(function (tags) {
      state.tags = tags;
      renderTags();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('[data-categories-table]') && !document.querySelector('[data-tags-table]')) return;
    admin.guard().then(function (session) {
      if (!session) return;
      loadCategories().catch(function (err) {
        document.querySelector('[data-categories-table]').innerHTML =
          '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Could not load categories. ' + esc(err.message || '') + '</p>';
      });
      loadTags().catch(function (err) {
        document.querySelector('[data-tags-table]').innerHTML =
          '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Could not load tags. ' + esc(err.message || '') + '</p>';
      });
      var addC = document.querySelector('[data-new-category]');
      if (addC) addC.addEventListener('click', function () { openCategory(null); });
      var addT = document.querySelector('[data-new-tag]');
      if (addT) addT.addEventListener('click', function () { openTag(null); });
    });
  });
})(window.DHEYA = window.DHEYA || {});
