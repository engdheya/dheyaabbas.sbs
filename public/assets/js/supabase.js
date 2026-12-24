/* ==========================================================================
   DHEYA ABBAS — supabase.js
   Data access layer. Every call goes through here so that:
     · the browser only ever holds the publishable key
     · authentication state is checked in one place
     · a missing/failed backend degrades to a clearly-labelled preview mode
       instead of an empty or broken page
   ========================================================================== */
(function (D) {
  'use strict';

  var cfg = D.config || (window.DHEYA_CONFIG || {});
  var client = null;
  var configured = false;

  function looksReal(v) {
    return typeof v === 'string' && v.length > 20 &&
      v.indexOf('YOUR-') !== 0 && v.indexOf('YOUR_') !== 0;
  }

  configured = looksReal(cfg.SUPABASE_URL) && looksReal(cfg.SUPABASE_ANON_KEY);

  if (configured) {
    if (!window.supabase || !window.supabase.createClient) {
      console.error('[dheya] supabase-js UMD bundle missing; falling back to preview mode.');
      configured = false;
    } else {
      try {
        client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      } catch (e) {
        console.error('[dheya] could not create Supabase client', e);
        configured = false;
      }
    }
  }

  /* ---------------------------------------------------------------------
     Preview dataset (used only when Supabase is not configured).
     It is always surfaced with a visible "preview" notice — never presented
     as live production data.
     --------------------------------------------------------------------- */
  var preview = window.DHEYA_PREVIEW || { articles: [], projects: [], categories: [], tags: [] };

  function delay(value, ms) {
    return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms || 120); });
  }

  function fail(error) {
    var e = new Error(error && error.message ? error.message : 'Request failed');
    e.code = error && error.code;
    e.details = error && error.details;
    return e;
  }

  var ARTICLE_FIELDS = [
    'id', 'slug', 'title_en', 'title_ar', 'excerpt_en', 'excerpt_ar',
    'content_en', 'content_ar', 'cover_image_url', 'cover_image_alt_en', 'cover_image_alt_ar',
    'category_id', 'author_id', 'status', 'is_featured', 'is_starter_example',
    'published_at', 'reading_time_minutes', 'created_at', 'updated_at'
  ].join(',');

  var ARTICLE_LIST_FIELDS = [
    'id', 'slug', 'title_en', 'title_ar', 'excerpt_en', 'excerpt_ar',
    'cover_image_url', 'cover_image_alt_en', 'cover_image_alt_ar',
    'category_id', 'status', 'is_featured', 'is_starter_example', 'published_at',
    'reading_time_minutes', 'created_at'
  ].join(',');

  function withCategory(select) {
    return select + ',category:categories(id,slug,name_en,name_ar)';
  }

  var api = {
    get isConfigured() { return configured; },
    get client() { return client; },

    /* ---------------- authentication ---------------------------------- */
    signIn: function (email, password) {
      if (!configured) return Promise.reject(fail({ message: 'Supabase is not configured' }));
      return client.auth.signInWithPassword({ email: email, password: password }).then(function (r) {
        if (r.error) throw fail(r.error);
        return r.data;
      });
    },

    /** Emails a password-recovery link. `options.redirectTo` must be an allow-listed URL. */
    resetPasswordForEmail: function (email, options) {
      if (!configured) return Promise.reject(fail({ message: 'Supabase is not configured' }));
      return client.auth.resetPasswordForEmail(email, options || {}).then(function (r) {
        if (r.error) throw fail(r.error);
        return true;
      });
    },

    /** Updates the signed-in user — the reset page uses it to set a new password. */
    updateUser: function (attributes) {
      if (!configured) return Promise.reject(fail({ message: 'Supabase is not configured' }));
      return client.auth.updateUser(attributes).then(function (r) {
        if (r.error) throw fail(r.error);
        return r.data;
      });
    },

    signOut: function () {
      if (!configured) return Promise.resolve();
      return client.auth.signOut();
    },

    getSession: function () {
      if (!configured) return Promise.resolve(null);
      return client.auth.getSession().then(function (r) { return r.data ? r.data.session : null; });
    },

    /** Authoritative admin test: app_metadata.role is set with the service role only. */
    isAdminUser: function (user) {
      return !!(user && user.app_metadata && user.app_metadata.role === 'admin');
    },

    requireAdmin: function () {
      return api.getSession().then(function (session) {
        if (!session || !session.user) return { ok: false, reason: 'no-session' };
        if (!api.isAdminUser(session.user)) return { ok: false, reason: 'not-admin' };
        return { ok: true, session: session };
      });
    },

    /* ---------------- settings ---------------------------------------- */
    /**
     * Reads one settings row. RLS only exposes is_public rows to anonymous
     * readers, so a private key quietly resolves to null here — the private
     * values are simply not present in the browser.
     */
    getSetting: function (key) {
      if (!configured) return delay(null);
      return client.from('site_settings').select('key,value,is_public').eq('key', key).maybeSingle()
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return r.data ? r.data.value : null;
        });
    },

    /* ---------------- categories / tags -------------------------------- */
    getCategories: function () {
      if (!configured) return delay(preview.categories);
      return client.from('categories').select('id,slug,name_en,name_ar,description_en,description_ar,sort_order')
        .order('sort_order', { ascending: true })
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return r.data || [];
        });
    },

    /** Category counts via the published article list (RLS already limits rows). */
    getCategoryCounts: function () {
      if (!configured) {
        var m = {};
        preview.articles.forEach(function (a) { m[a.category_slug] = (m[a.category_slug] || 0) + 1; });
        return delay(m);
      }
      return client.from('articles').select('category_id')
        .eq('status', 'published').lte('published_at', new Date().toISOString())
        .then(function (r) {
          if (r.error) throw fail(r.error);
          var m = {};
          (r.data || []).forEach(function (row) {
            if (row.category_id) m[row.category_id] = (m[row.category_id] || 0) + 1;
          });
          return m;
        });
    },

    getTags: function () {
      if (!configured) return delay(preview.tags);
      return client.from('tags').select('id,slug,name_en,name_ar').order('name_en')
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return r.data || [];
        });
    },

    /* ---------------- articles ---------------------------------------- */
    listArticles: function (opts) {
      opts = opts || {};
      var limit = opts.limit || 12;
      var offset = opts.offset || 0;

      if (!configured) {
        // Only genuinely published samples may appear in a listing. The layout
        // sample is a draft, so a listing without sample content is empty —
        // which is the honest result.
        var rows = preview.articles.filter(function (a) {
          return a.status === 'published' && a.published_at && !a.is_layout_sample;
        });
        if (opts.categorySlug) rows = rows.filter(function (a) { return a.category_slug === opts.categorySlug; });
        if (opts.featured) rows = rows.filter(function (a) { return a.is_featured; });
        if (opts.excludeSlug) rows = rows.filter(function (a) { return a.slug !== opts.excludeSlug; });
        rows.sort(function (a, b) {
          var d = new Date(b.published_at) - new Date(a.published_at);
          return opts.order === 'oldest' ? -d : d;
        });
        return delay({ rows: rows.slice(offset, offset + limit), total: rows.length, preview: true });
      }

      // The category slug is resolved to an id first: filtering on an embedded
      // resource would silently change the join into an inner join and hide
      // uncategorised articles.
      var categoryIdPromise = opts.categorySlug
        ? client.from('categories').select('id').eq('slug', opts.categorySlug).maybeSingle()
            .then(function (r) {
              if (r.error) throw fail(r.error);
              return r.data ? r.data.id : null;
            })
        : Promise.resolve(undefined);

      return categoryIdPromise.then(function (categoryId) {
        if (categoryId === null) {
          return { rows: [], total: 0, preview: false };   // unknown category slug
        }

        var q = client.from('articles')
          .select(withCategory(ARTICLE_LIST_FIELDS), { count: 'exact' })
          .eq('status', 'published')
          .lte('published_at', new Date().toISOString());

        if (categoryId) q = q.eq('category_id', categoryId);
        if (opts.featured) q = q.eq('is_featured', true);
        if (opts.excludeSlug) q = q.neq('slug', opts.excludeSlug);

        q = q.order('published_at', { ascending: opts.order === 'oldest' })
             .range(offset, offset + limit - 1);

        return q.then(function (r) {
          if (r.error) throw fail(r.error);
          return { rows: r.data || [], total: r.count || 0, preview: false };
        });
      });
    },

    getArticleBySlug: function (slug) {
      if (!configured) {
        var found = preview.articles.filter(function (a) { return a.slug === slug; })[0] || null;
        if (found && found.is_layout_sample) {
          found = Object.assign({}, found, {
            _previewSample: true,
            status: 'draft',
            published_at: null
          });
        }
        return delay(found, 100);
      }
      return client.from('articles')
        .select(withCategory(ARTICLE_FIELDS))
        .eq('slug', slug)
        .maybeSingle()
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return r.data;
        });
    },

    getArticleTags: function (articleId) {
      if (!configured) return delay([]);
      return client.from('article_tags')
        .select('tags(id,slug,name_en,name_ar)')
        .eq('article_id', articleId)
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return (r.data || []).map(function (row) { return row.tags; }).filter(Boolean);
        });
    },

    getRelatedArticles: function (article, limit) {
      limit = limit || 3;
      if (!configured) {
        return delay(preview.articles
          .filter(function (a) { return a.slug !== article.slug && a.category_slug === article.category_slug; })
          .slice(0, limit));
      }
      var q = client.from('articles')
        .select(withCategory(ARTICLE_LIST_FIELDS))
        .eq('status', 'published')
        .lte('published_at', new Date().toISOString())
        .neq('id', article.id)
        .order('published_at', { ascending: false })
        .limit(limit);

      if (article.category_id) q = q.eq('category_id', article.category_id);
      return q.then(function (r) {
        if (r.error) throw fail(r.error);
        return r.data || [];
      });
    },

    /**
     * Records one view. The database deduplicates per client per article per
     * day and rate-limits the call, so this can only ever add a bounded amount.
     * Returns the current total, or null when counting is unavailable.
     */
    registerView: function (slug) {
      if (!configured) return Promise.resolve(null);
      return api.getClientId().then(function (clientId) {
        return client.rpc('register_article_view', {
          p_slug: slug,
          p_client_id: clientId
        });
      }).then(function (r) {
        if (r.error) return null;         // never break the article view
        return typeof r.data === 'number' ? r.data : null;
      }).catch(function () { return null; });
    },

    getViewTotal: function (slug) {
      if (!configured) return Promise.resolve(null);
      return client.rpc('get_article_views', { p_slug: slug }).then(function (r) {
        if (r.error) return null;
        return typeof r.data === 'number' ? r.data : null;
      }).catch(function () { return null; });
    },

    /**
     * Stable random id kept in localStorage. Not a fingerprint and not personal
     * data: the server hashes it before storing, and it is only used to avoid
     * counting the same visitor twice per day.
     */
    getClientId: function () {
      var key = 'dheya:client';
      var existing = null;
      try { existing = localStorage.getItem(key); } catch (e) { /* storage blocked */ }
      if (existing && /^[A-Za-z0-9_-]{16,100}$/.test(existing)) return Promise.resolve(existing);

      var bytes = new Uint8Array(16);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      var id = Array.prototype.map.call(bytes, function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
      try { localStorage.setItem(key, id); } catch (e) { /* private mode: new id each load */ }
      return Promise.resolve(id);
    },

    /* ---------------- projects ----------------------------------------- */
    listProjects: function (opts) {
      opts = opts || {};
      if (!configured) {
        var rows = preview.projects.filter(function (p) { return p.is_published !== false; });
        if (opts.featured) rows = rows.filter(function (p) { return p.is_featured; });
        rows.sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
        return delay(rows);
      }
      var q = client.from('projects')
        .select('id,slug,name,tagline_en,tagline_ar,description_en,description_ar,' +
                'features_en,features_ar,tech_stack,status,cover_image_url,gallery,' +
                'github_url,live_url,project_date,is_published,is_featured,sort_order')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('project_date', { ascending: false });
      if (opts.featured) q = q.eq('is_featured', true);
      return q.then(function (r) {
        if (r.error) throw fail(r.error);
        return r.data || [];
      });
    },

    getProjectBySlug: function (slug) {
      if (!configured) {
        // Mirror the live query, which filters on is_published. The preview
        // projects are placeholders with nothing confirmed, so they resolve to
        // null and the page reports "not found" rather than presenting them.
        var p = preview.projects.filter(function (x) {
          return x.slug === slug && x.is_published !== false;
        })[0] || null;
        return delay(p, 100);
      }
      return client.from('projects')
        .select('*')
        .eq('slug', slug)
        .eq('is_published', true)
        .maybeSingle()
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return r.data;
        });
    },

    /* ---------------- search ------------------------------------------- */
    search: function (term) {
      var t = String(term || '').trim();
      if (t.length < 2) return Promise.resolve({ articles: [], projects: [], preview: !configured });

      if (!configured) {
        var lower = t.toLowerCase();
        var match = function (o) {
          return [o.title_en, o.title_ar, o.excerpt_en, o.excerpt_ar, o.name, o.tagline_en, o.tagline_ar]
            .filter(Boolean).join(' ').toLowerCase().indexOf(lower) > -1;
        };
        return delay({
          articles: preview.articles.filter(match),
          projects: preview.projects.filter(match),
          preview: true
        });
      }

      var like = '%' + t.replace(/[%_]/g, '') + '%';
      var articlesQ = client.from('articles')
        .select(withCategory(ARTICLE_LIST_FIELDS))
        .eq('status', 'published')
        .lte('published_at', new Date().toISOString())
        .or(['title_en', 'title_ar', 'excerpt_en', 'excerpt_ar', 'content_en', 'content_ar']
          .map(function (c) { return c + '.ilike.' + like; }).join(','))
        .order('published_at', { ascending: false })
        .limit(20);

      var projectsQ = client.from('projects')
        .select('id,slug,name,tagline_en,tagline_ar,tech_stack,cover_image_url,status')
        .eq('is_published', true)
        .or(['name', 'tagline_en', 'tagline_ar', 'description_en', 'description_ar']
          .map(function (c) { return c + '.ilike.' + like; }).join(','))
        .limit(10);

      return Promise.all([articlesQ, projectsQ]).then(function (res) {
        if (res[0].error) throw fail(res[0].error);
        if (res[1].error) throw fail(res[1].error);
        return { articles: res[0].data || [], projects: res[1].data || [], preview: false };
      });
    },

    /* ---------------- advertisements ----------------------------------- */
    /**
     * Returns at most one live ad for a placement, or null.
     * Filters are applied twice: in SQL (cheap) and in JS (defensive), so an
     * expired or deactivated ad can never render even if the cache is stale.
     */
    getAd: function (placement, locale) {
      var now = new Date();
      var lang = locale === 'ar' ? 'ar' : 'en';

      function pick(rows) {
        var live = (rows || []).filter(function (ad) {
          if (!ad.is_active) return false;
          if (new Date(ad.starts_at) > now) return false;
          if (ad.ends_at && new Date(ad.ends_at) <= now) return false;
          if (ad.language && ad.language !== 'all' && ad.language !== lang) return false;
          return true;
        });
        live.sort(function (a, b) { return (b.priority || 0) - (a.priority || 0); });
        return live[0] || null;
      }

      if (!configured) return delay(pick(preview.ads), 60);

      return client.from('advertisements')
        .select('id,advertiser_name,title,body,image_url,target_url,placement,language,is_active,starts_at,ends_at,priority,created_at')
        .eq('placement', placement)
        .eq('is_active', true)
        .lte('starts_at', now.toISOString())
        .order('priority', { ascending: false })
        .limit(5)
        .then(function (r) {
          if (r.error) throw fail(r.error);
          return pick(r.data);
        });
    },

    registerAdImpression: function (id) {
      if (!configured || !id) return Promise.resolve();
      return api.getClientId().then(function (clientId) {
        return client.rpc('register_ad_impression', { p_ad_id: id, p_client_id: clientId });
      }).then(function () {}).catch(function () { /* never breaks the page */ });
    },

    /* ---------------- contact ------------------------------------------ */
    submitContact: function (payload) {
      if (!configured) {
        return Promise.reject(fail({
          message: 'Supabase is not configured — the message was not delivered. Email eng.deay@gmail.com directly.'
        }));
      }
      return client.rpc('submit_contact_message', {
        p_name: payload.name,
        p_email: payload.email,
        p_subject: payload.subject,
        p_message: payload.message,
        p_locale: payload.locale
      }).then(function (r) {
        if (r.error) throw fail(r.error);
        return true;
      });
    }
  };

  D.db = api;
})(window.DHEYA = window.DHEYA || {});
