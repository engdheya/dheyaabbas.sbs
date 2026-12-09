/* ==========================================================================
   DHEYA ABBAS — tools/mock-supabase.js
   TEST ONLY. Not part of the production site.

   An in-memory stand-in for the small slice of the supabase-js query builder
   that the admin modules use, plus a fake admin session. It lets the admin UI
   (forms, tables, modals, validation) be exercised in a real browser without a
   Supabase project. It is injected by tools/test_admin.py and is never loaded
   by any page of the deployed site.
   ========================================================================== */
(function () {
  'use strict';

  var DB = window.__MOCK_DB__ = {
    articles: [],
    categories: [
      { id: 'c1', slug: 'software-engineering', name_en: 'Software Engineering', name_ar: 'هندسة البرمجيات', sort_order: 10 },
      { id: 'c7', slug: 'database-systems', name_en: 'Database Systems', name_ar: 'أنظمة قواعد البيانات', sort_order: 70 }
    ],
    tags: [],
    article_tags: [],
    projects: [],
    advertisements: [],
    contact_messages: [],
    site_settings: []
  };

  var uid = 0;
  function newId() { uid += 1; return 'mock-' + uid; }

  /* --- query builder ---------------------------------------------------- */
  function Builder(table, op) {
    this.table = table;
    this.op = op;                 // select | insert | update | delete
    this.payload = null;
    this.filters = [];
    this.orders = [];
    this.limitN = null;
    this.rangeFrom = null;
    this.rangeTo = null;
    this.countMode = null;
    this.headOnly = false;
    this.cols = '*';
    this.singleMode = null;
    this.onConflict = null;
  }

  Builder.prototype.select = function (cols, opts) {
    if (this.op === 'select') {
      this.cols = cols || '*';
      opts = opts || {};
      if (opts.count) this.countMode = opts.count;
      if (opts.head) this.headOnly = true;
    }
    return this;
  };
  Builder.prototype.eq = function (col, val) { this.filters.push(function (r) { return r[col] === val; }); return this; };
  Builder.prototype.neq = function (col, val) { this.filters.push(function (r) { return r[col] !== val; }); return this; };
  Builder.prototype.lte = function (col, val) { this.filters.push(function (r) { return !r[col] || r[col] <= val; }); return this; };
  Builder.prototype.gt = function (col, val) { this.filters.push(function (r) { return (r[col] || '') > val; }); return this; };
  Builder.prototype.in = function (col, vals) { this.filters.push(function (r) { return vals.indexOf(r[col]) > -1; }); return this; };
  Builder.prototype.or = function () { return this; };            // ignored in the mock
  Builder.prototype.order = function (col, opt) { this.orders.push([col, opt && opt.ascending === false ? -1 : 1]); return this; };
  Builder.prototype.limit = function (n) { this.limitN = n; return this; };
  Builder.prototype.range = function (from, to) { this.rangeFrom = from; this.rangeTo = to; return this; };
  Builder.prototype.single = function () { this.singleMode = 'single'; return this; };
  Builder.prototype.maybeSingle = function () { this.singleMode = 'maybe'; return this; };

  Builder.prototype.insert = function (rows) {
    this.op = 'insert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  };
  Builder.prototype.update = function (patch) { this.op = 'update'; this.payload = patch; return this; };
  Builder.prototype.delete = function () { this.op = 'delete'; return this; };
  Builder.prototype.upsert = function (rows, opts) {
    this.op = 'upsert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.onConflict = (opts && opts.onConflict) || 'id';
    this.ignoreDuplicates = !!(opts && opts.ignoreDuplicates);
    return this;
  };

  Builder.prototype._rows = function () {
    var rows = DB[this.table] || (DB[this.table] = []);
    var self = this;
    return rows.filter(function (r) {
      return self.filters.every(function (f) { return f(r); });
    });
  };

  Builder.prototype._sort = function (rows) {
    var orders = this.orders;
    if (!orders.length) return rows;
    return rows.slice().sort(function (a, b) {
      for (var i = 0; i < orders.length; i++) {
        var col = orders[i][0], dir = orders[i][1];
        if (a[col] < b[col]) return -1 * dir;
        if (a[col] > b[col]) return 1 * dir;
      }
      return 0;
    });
  };

  Builder.prototype.then = function (resolve, reject) {
    var self = this;
    var result;
    try {
      var store = DB[this.table] || (DB[this.table] = []);
      var matched = this._rows();

      if (this.op === 'insert') {
        var inserted = this.payload.map(function (row) {
          var record = Object.assign({ id: newId(), created_at: new Date().toISOString() }, row);
          store.push(record);
          return record;
        });
        result = { data: inserted, error: null };

      } else if (this.op === 'upsert') {
        var out = [];
        this.payload.forEach(function (row) {
          var key = self.onConflict;
          var existing = store.filter(function (r) { return r[key] === row[key]; })[0];
          if (existing) {
            if (!self.ignoreDuplicates) Object.assign(existing, row);
            out.push(existing);
          } else {
            var record = Object.assign({ id: newId() }, row);
            store.push(record);
            out.push(record);
          }
        });
        result = { data: out, error: null };

      } else if (this.op === 'update') {
        matched.forEach(function (r) { Object.assign(r, self.payload); });
        result = { data: matched, error: null };

      } else if (this.op === 'delete') {
        matched.forEach(function (r) { store.splice(store.indexOf(r), 1); });
        result = { data: matched, error: null };

      } else {
        var rows = this._sort(matched);
        if (this.rangeFrom !== null) rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
        if (this.limitN !== null) rows = rows.slice(0, this.limitN);
        result = {
          data: this.headOnly ? null : rows,
          error: null,
          count: this.countMode ? matched.length : null
        };
      }

      if (this.singleMode) {
        if (this.singleMode === 'single' && result.data.length !== 1) {
          result = { data: null, error: { message: 'Expected a single row' } };
        } else {
          result.data = result.data[0] || null;
        }
      }
    } catch (e) {
      result = { data: null, error: { message: e.message } };
    }
    return Promise.resolve(result).then(resolve, reject);
  };

  /* --- fake client ------------------------------------------------------ */
  var client = {
    from: function (table) { return new Builder(table, 'select'); },
    storage: {
      from: function () {
        return {
          upload: function () { return Promise.resolve({ data: { path: 'mock/upload.jpg' }, error: null }); },
          getPublicUrl: function (p) { return { data: { publicUrl: 'https://mock.local/' + p } }; }
        };
      }
    },
    rpc: function (fn, args) {
      // Only the functions the admin UI actually calls are emulated.
      if (fn === 'is_admin') {
        return Promise.resolve({ data: window.__MOCK_SERVER_ADMIN__ !== false, error: null });
      }
      if (fn === 'article_view_totals') return Promise.resolve({ data: [{ article_id: 'a-seed', total: 4 }], error: null });
      if (fn === 'ad_impression_totals') {
        return Promise.resolve({
          data: DB.advertisements.map(function (a) { return { ad_id: a.id, total: a._impressions || 0 }; }),
          error: null
        });
      }
      if (fn === 'get_article_views') return Promise.resolve({ data: 4, error: null });
      if (fn === 'register_article_view') return Promise.resolve({ data: 5, error: null });
      return Promise.resolve({ data: null, error: null });
    },
    auth: {
      signOut: function () { window.__SIGNED_OUT__ = true; return Promise.resolve({ error: null }); },
      getSession: function () {
        return Promise.resolve({
          data: {
            session: {
              user: {
                id: 'admin-1',
                email: 'owner@mock.local',
                app_metadata: { role: 'admin' }
              }
            }
          }
        });
      }
    }
  };

  /* --- replace the data layer ------------------------------------------ */
  var D = window.DHEYA = window.DHEYA || {};
  var real = D.db || {};

  D.db = {
    isConfigured: true,
    client: client,
    getSession: function () { return client.auth.getSession().then(function (r) { return r.data.session; }); },
    isAdminUser: function (u) { return !!(u && u.app_metadata && u.app_metadata.role === 'admin'); },
    requireAdmin: function () { return Promise.resolve({ ok: true }); },
    signIn: function () { return Promise.resolve({ user: { email: 'owner@mock.local' } }); },
    signOut: function () { return Promise.resolve(); },

    getCategories: function () { return Promise.resolve(DB.categories); },
    getCategoryCounts: function () { return Promise.resolve({}); },
    getTags: function () { return Promise.resolve(DB.tags.map(function (t) {
      return { id: t.id, slug: t.slug, name_en: t.name_en, name_ar: t.name_ar };
    })); },

    getSetting: function (key) {
      var row = DB.site_settings.filter(function (s) { return s.key === key; })[0];
      return Promise.resolve(row ? row.value : null);
    },

    listArticles: function () { return Promise.resolve({ rows: [], total: 0, preview: false }); },
    getArticleBySlug: function () { return Promise.resolve(null); },
    getArticleTags: function () { return Promise.resolve([]); },
    getRelatedArticles: function () { return Promise.resolve([]); },
    registerView: function () { return Promise.resolve(5); },
    listProjects: function () { return Promise.resolve([]); },
    getProjectBySlug: function () { return Promise.resolve(null); },
    search: function () { return Promise.resolve({ articles: [], projects: [] }); },
    getAd: function () { return Promise.resolve(null); },
    getClientId: function () { return Promise.resolve('mock-client-id-0123456789'); },
    getViewTotal: function () { return Promise.resolve(4); },
    registerAdImpression: function () { return Promise.resolve(); },
    submitContact: function () { return Promise.resolve(true); }
  };

  /* seed a couple of records so tables are not empty at start */
  DB.articles.push({
    id: 'a-seed', slug: 'seed-article', title_en: 'Seeded article', title_ar: 'مقال مبذور',
    excerpt_en: '', excerpt_ar: '', content_en: '## Hi', content_ar: '## مرحبا',
    status: 'draft', is_featured: false, category_id: 'c1', published_at: null,
    reading_time_minutes: 2, cover_image_url: null, updated_at: new Date().toISOString()
  });
  DB.articles.push({
    id: 'a-example', slug: 'example-row', title_en: 'Example row', title_ar: 'صف مثال',
    excerpt_en: '', excerpt_ar: '', content_en: '## Example', content_ar: '## مثال',
    status: 'draft', is_starter_example: true, is_featured: false, category_id: 'c1',
    published_at: null, reading_time_minutes: 1, cover_image_url: null,
    updated_at: new Date().toISOString()
  });
  DB.advertisements.push({
    id: 'ad-seed', advertiser_name: 'Mock Sponsor', title: 'Seeded ad', target_url: 'https://example.com',
    placement: 'sidebar', language: 'all', is_active: true,
    starts_at: new Date(Date.now() - 86400000).toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    _impressions: 12, created_at: new Date().toISOString()
  });
  DB.contact_messages.push({
    id: 'msg-seed', name: 'Test Sender', email: 'sender@example.com', subject: 'Hello',
    message: 'A seeded message body.', locale: 'en', status: 'new', source: 'site',
    created_at: new Date().toISOString()
  });
})();
