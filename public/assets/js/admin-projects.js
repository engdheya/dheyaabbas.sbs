/* ==========================================================================
   DHEYA ABBAS — admin-projects.js
   Project CRUD in a modal editor. Bilingual fields, tech stack, features,
   gallery and links — links stay empty unless the owner provides a real one.
   ========================================================================== */
(function (D) {
  'use strict';

  var admin = D.admin, db = D.db;
  var esc = admin.esc;

  var state = { rows: [] };

  function fieldsHtml(p) {
    p = p || {};
    var featuresEn = (p.features_en || []).join('\n');
    var featuresAr = (p.features_ar || []).join('\n');

    return '' +
      '<div class="form-row">' +
        '<div class="field"><label for="p-name">Name <span class="req">*</span></label>' +
          '<input class="input" id="p-name" name="name" type="text" required maxlength="80" value="' + esc(p.name || '') + '"></div>' +
        '<div class="field"><label for="p-slug">Slug</label>' +
          '<input class="input" id="p-slug" name="slug" type="text" pattern="[a-z0-9-]+" value="' + esc(p.slug || '') + '" placeholder="auto"></div>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label for="p-status">Status</label>' +
          '<select class="select" id="p-status" name="status">' +
            ['concept', 'in_development', 'completed', 'archived'].map(function (s) {
              return '<option value="' + s + '"' + (p.status === s ? ' selected' : '') + '>' +
                s.replace('_', ' ') + '</option>';
            }).join('') + '</select></div>' +
        '<div class="field"><label for="p-date">Project date</label>' +
          '<input class="input" id="p-date" name="project_date" type="date" value="' + esc((p.project_date || '').slice(0, 10)) + '"></div>' +
      '</div>' +
      '<div class="field"><label for="p-tagline-en">Tagline (English)</label>' +
        '<input class="input" id="p-tagline-en" name="tagline_en" type="text" maxlength="160" value="' + esc(p.tagline_en || '') + '"></div>' +
      '<div class="field"><label for="p-tagline-ar">Tagline (Arabic)</label>' +
        '<input class="input" id="p-tagline-ar" name="tagline_ar" type="text" maxlength="160" dir="rtl" value="' + esc(p.tagline_ar || '') + '"></div>' +
      '<div class="field"><label for="p-desc-en">Technical notes (English, Markdown)</label>' +
        '<textarea class="textarea" id="p-desc-en" name="description_en" rows="5">' + esc(p.description_en || '') + '</textarea></div>' +
      '<div class="field"><label for="p-desc-ar">Technical notes (Arabic, Markdown)</label>' +
        '<textarea class="textarea" id="p-desc-ar" name="description_ar" rows="5" dir="rtl">' + esc(p.description_ar || '') + '</textarea></div>' +
      '<div class="field"><label for="p-features-en">Key features (English, one per line)</label>' +
        '<textarea class="textarea" id="p-features-en" name="features_en" rows="3">' + esc(featuresEn) + '</textarea></div>' +
      '<div class="field"><label for="p-features-ar">Key features (Arabic, one per line)</label>' +
        '<textarea class="textarea" id="p-features-ar" name="features_ar" rows="3" dir="rtl">' + esc(featuresAr) + '</textarea></div>' +
      '<div class="field"><label for="p-tech">Tech stack (comma separated)</label>' +
        '<input class="input" id="p-tech" name="tech_stack" type="text" value="' + esc((p.tech_stack || []).join(', ')) + '"></div>' +
      '<div class="form-row">' +
        '<div class="field"><label for="p-github">GitHub URL</label>' +
          '<input class="input" id="p-github" name="github_url" type="url" placeholder="https://github.com/engdheya/…" value="' + esc(p.github_url || '') + '">' +
          '<p class="field__hint">Leave empty if the repository is not public.</p></div>' +
        '<div class="field"><label for="p-live">Live URL</label>' +
          '<input class="input" id="p-live" name="live_url" type="url" placeholder="https://…" value="' + esc(p.live_url || '') + '">' +
          '<p class="field__hint">Only if a working deployment exists.</p></div>' +
      '</div>' +
      '<div class="field"><label for="p-cover">Cover image URL</label>' +
        '<input class="input" id="p-cover" name="cover_image_url" type="url" value="' + esc(p.cover_image_url || '') + '"></div>' +
      '<div class="dropzone" tabindex="0" role="button" data-dropzone data-bucket="project-images" data-prefix="projects" aria-label="Upload project image">' +
        '<img data-preview alt=""' + (p.cover_image_url ? ' src="' + esc(p.cover_image_url) + '"' : ' hidden') + '>' +
        '<span data-label>Drop a project image, or click to choose</span>' +
        '<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden>' +
      '</div>' +
      '<div class="form-row">' +
        '<label class="cluster" style="gap:.5rem;cursor:pointer"><input type="checkbox" id="p-published"' + (p.is_published !== false ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:var(--violet)"><span>Published</span></label>' +
        '<label class="cluster" style="gap:.5rem;cursor:pointer"><input type="checkbox" id="p-featured"' + (p.is_featured ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:var(--violet)"><span>Featured</span></label>' +
      '</div>';
  }

  function renderTable(host) {
    var columns = [
      { label: 'Project', className: 'title-cell', render: function (p) {
          return '<strong>' + esc(p.name) + '</strong><span>/' + esc(p.slug) + '</span>';
        } },
      { label: 'Status', render: function (p) {
          return '<span class="badge">' + esc((p.status || '').replace('_', ' ')) + '</span>';
        } },
      { label: 'Stack', className: 'tiny faint', render: function (p) {
          return esc((p.tech_stack || []).join(', ') || '—');
        } },
      { label: 'Links', render: function (p) {
          var out = [];
          if (p.github_url) out.push('<a class="text-link tiny" href="' + esc(p.github_url) + '" target="_blank" rel="noopener">repo</a>');
          if (p.live_url) out.push('<a class="text-link tiny" href="' + esc(p.live_url) + '" target="_blank" rel="noopener">live</a>');
          return out.length ? out.join(' · ') : '<span class="faint tiny">none</span>';
        } },
      { label: 'Public', render: function (p) {
          return p.is_published ? '<span class="badge badge--active">yes</span>' : '<span class="badge badge--off">no</span>';
        } },
      { label: '', className: 'col-actions', render: function (p) {
          return '<button class="btn btn--sm" type="button" data-edit="' + esc(p.id) + '">Edit</button> ' +
            '<button class="btn btn--sm btn--ghost" type="button" data-delete="' + esc(p.id) + '">Delete</button>';
        } }
    ];
    var wrap = admin.table({ columns: columns });
    host.innerHTML = '';
    host.appendChild(wrap);
    admin.fillTable(wrap, state.rows, columns, 'No projects yet.');

    wrap.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-edit');
      if (id) return openEditor(state.rows.filter(function (r) { return r.id === id; })[0]);
      id = e.target.getAttribute('data-delete');
      if (id) return remove(id);
    });
  }

  function load() {
    return db.client.from('projects').select('*').order('sort_order').then(function (r) {
      if (r.error) throw r.error;
      state.rows = r.data || [];
      var host = document.querySelector('[data-projects-table]');
      if (host) renderTable(host);
    });
  }

  function remove(id) {
    var row = state.rows.filter(function (r) { return r.id === id; })[0];
    admin.confirm('Delete “' + (row ? row.name : 'this project') + '” permanently?', 'Delete').then(function (ok) {
      if (!ok) return;
      db.client.from('projects').delete().eq('id', id).then(function (r) {
        if (r.error) throw r.error;
        return load();
      }).then(function () { admin.toast('Project deleted', 'success'); })
        .catch(function (err) { admin.toast('Delete failed: ' + err.message, 'error'); });
    });
  }

  function openEditor(project) {
    var isNew = !project;
    var modal = admin.modal({
      title: isNew ? 'New project' : 'Edit — ' + project.name,
      wide: true,
      body: '<form class="form" data-project-form>' + fieldsHtml(project) + '</form>',
      foot: '<button class="btn btn--sm" type="button" data-cancel>Cancel</button>' +
            '<button class="btn btn--sm btn--primary" type="button" data-save>Save project</button>'
    });

    var form = modal.el.querySelector('[data-project-form]');
    var coverInput = form.querySelector('#p-cover');
    admin.dropzone(form.querySelector('[data-dropzone]'), function (url) { coverInput.value = url; });
    modal.el.querySelector('[data-cancel]').addEventListener('click', modal.close);

    // Auto slug
    var nameInput = form.querySelector('#p-name');
    var slugInput = form.querySelector('#p-slug');
    nameInput.addEventListener('input', function () {
      if (!slugInput.value) slugInput.value = admin.slugify(nameInput.value);
    });

    modal.el.querySelector('[data-save]').addEventListener('click', function () {
      var payload = {
        name: form.querySelector('#p-name').value.trim(),
        slug: admin.slugify(form.querySelector('#p-slug').value || nameInput.value),
        status: form.querySelector('#p-status').value,
        project_date: form.querySelector('#p-date').value || null,
        tagline_en: form.querySelector('#p-tagline-en').value.trim(),
        tagline_ar: form.querySelector('#p-tagline-ar').value.trim(),
        description_en: form.querySelector('#p-desc-en').value,
        description_ar: form.querySelector('#p-desc-ar').value,
        features_en: splitLines(form.querySelector('#p-features-en').value),
        features_ar: splitLines(form.querySelector('#p-features-ar').value),
        tech_stack: splitCommas(form.querySelector('#p-tech').value),
        github_url: form.querySelector('#p-github').value.trim() || null,
        live_url: form.querySelector('#p-live').value.trim() || null,
        cover_image_url: coverInput.value.trim() || null,
        is_published: form.querySelector('#p-published').checked,
        is_featured: form.querySelector('#p-featured').checked
      };

      if (payload.name.length < 2) { admin.toast('A project name is required', 'error'); return; }
      if (!payload.slug) { admin.toast('A slug is required', 'error'); return; }
      if (payload.github_url && !/^https:\/\//.test(payload.github_url)) {
        admin.toast('GitHub URL must start with https://', 'error'); return;
      }
      if (payload.live_url && !/^https:\/\//.test(payload.live_url)) {
        admin.toast('Live URL must start with https://', 'error'); return;
      }

      var btn = modal.el.querySelector('[data-save]');
      btn.disabled = true;
      btn.textContent = 'Saving…';

      var op = isNew
        ? db.client.from('projects').insert(payload)
        : db.client.from('projects').update(payload).eq('id', project.id);

      op.then(function (r) {
        if (r.error) throw r.error;
        modal.close();
        admin.toast('Project saved', 'success');
        return load();
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = 'Save project';
        admin.toast('Save failed: ' + err.message, 'error');
      });
    });
  }

  function splitLines(v) {
    return String(v || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function splitCommas(v) {
    return String(v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('[data-projects-table]')) return;
    admin.guard().then(function (session) {
      if (!session) return;
      load().catch(function (err) {
        var host = document.querySelector('[data-projects-table]');
        host.innerHTML = '<p style="padding:1.5rem;color:var(--ink-dim);margin:0">Projects could not be loaded. ' +
          esc(err.message || '') + '</p>';
      });
      var newBtn = document.querySelector('[data-new-project]');
      if (newBtn) newBtn.addEventListener('click', function () { openEditor(null); });
    });
  });
})(window.DHEYA = window.DHEYA || {});
