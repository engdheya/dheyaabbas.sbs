/* ==========================================================================
   DHEYA ABBAS — i18n.js
   Static page copy lives in the HTML (so it is crawlable and renders without
   JS). This file holds the dictionary for *runtime* strings: errors, empty
   states, form feedback, share labels and admin UI messages.
   ========================================================================== */
(function (D) {
  'use strict';

  var dict = {
    en: {
      'common.readMore': 'Read article',
      'common.viewAll': 'View all',
      'common.loading': 'Loading…',
      'common.retry': 'Try again',
      'common.close': 'Close',
      'common.copy': 'Copy',
      'common.copied': 'Link copied',
      'common.minutes': 'min read',
      'common.by': 'By',
      'common.published': 'Published',
      'common.updated': 'Updated',
      'common.sponsored': 'Sponsored',
      'common.related': 'Related articles',
      'common.tags': 'Tags',
      'common.share': 'Share',
      'common.empty': 'Nothing here yet',
      'common.notFound': 'Not found',
      'common.page': 'Page',

      'state.loadingTitle': 'Loading content',
      'state.emptyTitle': 'No content yet',
      'state.emptyBody': 'Published articles will appear here as soon as they are available.',
      'state.errorTitle': 'Content could not be loaded',
      'state.errorBody': 'The content library did not respond. Check your connection and try again.',
      'state.unconfiguredTitle': 'Content library not connected',
      'state.unconfiguredBody': 'This installation is showing preview content. Connect Supabase to load live articles and projects.',
      'state.previewNotice': 'Preview content — connect Supabase to publish live data.',

      'articles.title': 'Articles',
      'articles.all': 'All articles',
      'articles.filterCategory': 'Filter by category',
      'articles.sortNewest': 'Newest first',
      'articles.sortOldest': 'Oldest first',
      'articles.count': '{n} articles',
      'articles.noMatch': 'No articles match this filter.',

      'article.degradedNote': 'The article above was delivered by the server and is complete. The contents list, share buttons and related articles could not be loaded — reload to try again.',
      'article.notFoundTitle': 'Article not found',
      'article.notFoundBody': 'This article may have been unpublished, moved, or the link may be incorrect.',
      'article.backToArticles': 'Back to all articles',
      'article.copyLink': 'Copy link',
      'article.shareX': 'Share on X',
      'article.shareLinkedIn': 'LinkedIn',
      'article.shareWhatsApp': 'WhatsApp',
      'article.shareEmail': 'Email',
      'article.toc': 'In this article',
      'article.details': 'Details',
      'article.category': 'Category',
      'article.readTime': 'Reading time',
      'article.views': 'Views',
      'article.layoutSampleNote': 'Layout sample — this is placeholder text used because the content library is not connected. It is a draft, not a published article, and it is not the owner\'s writing.',
      'article.layoutSampleTitle': 'Layout sample',

      'projects.notFoundTitle': 'Project not found',
      'projects.notFoundBody': 'This project is not published or the link is incorrect.',
      'projects.tech': 'Built with',
      'projects.features': 'Key features',
      'projects.details': 'Technical notes',
      'projects.status': 'Status',
      'projects.repo': 'View repository',
      'projects.live': 'Live preview',
      'projects.noRepo': 'Repository not public yet',
      'projects.noDetails': 'No description has been provided for this project yet.',
      'projects.notProvided': 'not provided',
      'projects.statusUnstated': 'Status not stated',
      'projects.year': 'Year',
      'projects.all': 'All projects',

      'status.concept': 'Concept',
      'status.in_development': 'In development',
      'status.completed': 'Completed',
      'status.archived': 'Archived',

      'search.placeholder': 'Search articles, projects and topics',
      'search.button': 'Search',
      'search.resultsFor': 'Results for “{q}”',
      'search.noResultsTitle': 'No results',
      'search.noResultsBody': 'Try a different keyword, or browse the categories instead.',
      'search.hint': 'Search covers article titles, summaries and tags in both languages.',
      'search.tooShort': 'Type at least two characters.',

      'contact.success': 'Your message was sent. Thank you — I will reply as soon as I can.',
      'contact.error': 'The message could not be sent. Please try again, or email directly.',
      'contact.rateLimited': 'Too many messages from this address. Please try again later.',
      'contact.validation': 'Please check the highlighted fields.',
      'contact.sending': 'Sending…',
      'contact.invalidEmail': 'Enter a valid email address.',
      'contact.required': 'This field is required.',
      'contact.tooShort': 'Please write a little more.',

      'ads.label': 'Sponsored',
      'ads.disclosure': 'Sponsored placement. Advertisers do not influence editorial content.',

      'admin.sessionExpired': 'Your session expired. Sign in again.',
      'admin.unauthorised': 'This account does not have administrator access.',
      'admin.saved': 'Saved',
      'admin.deleted': 'Deleted',
      'admin.failed': 'The operation failed',
      'admin.confirmDelete': 'Delete permanently? This cannot be undone.',
      'admin.noConfig': 'Supabase is not configured yet. See docs/SUPABASE_SETUP.md in the project files.'
    },

    ar: {
      'common.readMore': 'اقرأ المقال',
      'common.viewAll': 'عرض الكل',
      'common.loading': 'جارٍ التحميل…',
      'common.retry': 'إعادة المحاولة',
      'common.close': 'إغلاق',
      'common.copy': 'نسخ',
      'common.copied': 'تم نسخ الرابط',
      'common.minutes': 'دقيقة قراءة',
      'common.by': 'بقلم',
      'common.published': 'نُشر',
      'common.updated': 'حُدِّث',
      'common.sponsored': 'إعلان ممول',
      'common.related': 'مقالات ذات صلة',
      'common.tags': 'الوسوم',
      'common.share': 'مشاركة',
      'common.empty': 'لا يوجد محتوى بعد',
      'common.notFound': 'غير موجود',
      'common.page': 'صفحة',

      'state.loadingTitle': 'جارٍ تحميل المحتوى',
      'state.emptyTitle': 'لا يوجد محتوى بعد',
      'state.emptyBody': 'ستظهر المقالات المنشورة هنا بمجرد توفرها.',
      'state.errorTitle': 'تعذّر تحميل المحتوى',
      'state.errorBody': 'لم تستجب مكتبة المحتوى. تحقق من اتصالك ثم أعد المحاولة.',
      'state.unconfiguredTitle': 'مكتبة المحتوى غير موصولة',
      'state.unconfiguredBody': 'يعرض هذا التنصيب محتوى معاينة. اربط Supabase لتحميل المقالات والمشاريع الحيّة.',
      'state.previewNotice': 'محتوى معاينة — اربط Supabase لنشر البيانات الحيّة.',

      'articles.title': 'المقالات',
      'articles.all': 'كل المقالات',
      'articles.filterCategory': 'تصفية حسب التصنيف',
      'articles.sortNewest': 'الأحدث أولاً',
      'articles.sortOldest': 'الأقدم أولاً',
      'articles.count': '{n} مقالاً',
      'articles.noMatch': 'لا توجد مقالات مطابقة لهذا التصنيف.',

      'article.degradedNote': 'نص المقال أعلاه وصل كاملاً من الخادم. تعذّر تحميل فهرس المحتويات وأزرار المشاركة والمقالات ذات الصلة — أعد التحميل للمحاولة مرة أخرى.',
      'article.notFoundTitle': 'المقال غير موجود',
      'article.notFoundBody': 'قد يكون هذا المقال غير منشور أو نُقل، أو قد يكون الرابط غير صحيح.',
      'article.backToArticles': 'العودة إلى كل المقالات',
      'article.copyLink': 'نسخ الرابط',
      'article.shareX': 'مشاركة على X',
      'article.shareLinkedIn': 'لينكدإن',
      'article.shareWhatsApp': 'واتساب',
      'article.shareEmail': 'البريد',
      'article.toc': 'في هذا المقال',
      'article.details': 'التفاصيل',
      'article.category': 'التصنيف',
      'article.readTime': 'وقت القراءة',
      'article.views': 'المشاهدات',
      'article.layoutSampleNote': 'نموذج تخطيط — هذا نص تجريبي يُستخدم لأن مكتبة المحتوى غير موصولة. وهو مسودة وليس مقالاً منشوراً، وليس من كتابة صاحب الموقع.',
      'article.layoutSampleTitle': 'نموذج تخطيط',

      'projects.notFoundTitle': 'المشروع غير موجود',
      'projects.notFoundBody': 'هذا المشروع غير منشور أو أن الرابط غير صحيح.',
      'projects.tech': 'التقنيات',
      'projects.features': 'أبرز الميزات',
      'projects.details': 'تفاصيل فنية',
      'projects.status': 'الحالة',
      'projects.repo': 'عرض المستودع',
      'projects.live': 'معاينة مباشرة',
      'projects.noRepo': 'المستودع غير متاح للعموم بعد',
      'projects.noDetails': 'لم يُقدَّم وصف لهذا المشروع بعد.',
      'projects.notProvided': 'غير مُدخَل',
      'projects.statusUnstated': 'الحالة غير مذكورة',
      'projects.year': 'السنة',
      'projects.all': 'كل المشاريع',

      'status.concept': 'تصوّر',
      'status.in_development': 'قيد التطوير',
      'status.completed': 'مكتمل',
      'status.archived': 'مؤرشف',

      'search.placeholder': 'ابحث في المقالات والمشاريع والمواضيع',
      'search.button': 'بحث',
      'search.resultsFor': 'نتائج البحث عن «{q}»',
      'search.noResultsTitle': 'لا نتائج',
      'search.noResultsBody': 'جرّب كلمة أخرى، أو تصفّح التصنيفات.',
      'search.hint': 'يشمل البحث عناوين المقالات وملخصاتها ووسومها باللغتين.',
      'search.tooShort': 'اكتب حرفين على الأقل.',

      'contact.success': 'أُرسلت رسالتك. شكراً لك — سأرد في أقرب وقت ممكن.',
      'contact.error': 'لم يتم إرسال الرسالة. حاول مرة أخرى أو راسلني على البريد مباشرة.',
      'contact.rateLimited': 'رسائل كثيرة من هذا العنوان. حاول لاحقاً.',
      'contact.validation': 'يرجى مراجعة الحقول المميّزة.',
      'contact.sending': 'جارٍ الإرسال…',
      'contact.invalidEmail': 'أدخل بريداً إلكترونياً صحيحاً.',
      'contact.required': 'هذا الحقل مطلوب.',
      'contact.tooShort': 'يرجى كتابة المزيد.',

      'ads.label': 'إعلان ممول',
      'ads.disclosure': 'مساحة ممولة. لا يؤثر المعلنون على المحتوى التحريري.',

      'admin.sessionExpired': 'انتهت الجلسة. سجّل الدخول مجدداً.',
      'admin.unauthorised': 'هذا الحساب لا يملك صلاحية الإدارة.',
      'admin.saved': 'تم الحفظ',
      'admin.deleted': 'تم الحذف',
      'admin.failed': 'فشلت العملية',
      'admin.confirmDelete': 'حذف نهائي؟ لا يمكن التراجع.',
      'admin.noConfig': 'Supabase غير مهيأ بعد. راجع docs/SUPABASE_SETUP.md داخل ملفات المشروع.'
    }
  };

  var lang = 'en';

  D.i18n = {
    dict: dict,

    setLang: function (l) {
      lang = dict[l] ? l : 'en';
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
      document.body && document.body.classList.toggle('is-ar', lang === 'ar');
      return lang;
    },

    get lang() { return lang; },

    /** Translate a key, with {placeholders}. Falls back to English, then the key. */
    t: function (key, vars) {
      var table = dict[lang] || dict.en;
      var str = table[key] || dict.en[key] || key;
      if (vars) {
        Object.keys(vars).forEach(function (k) {
          str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
        });
      }
      return str;
    },

    /** Localised value from a bilingual db row: pick('title', row) → title_ar/title_en */
    pick: function (base, row) {
      if (!row) return '';
      var v = row[base + '_' + lang];
      if (v === null || v === undefined || v === '') v = row[base + '_en'];
      return v || '';
    },

    /** Date formatting per locale. */
    formatDate: function (iso) {
      if (!iso) return '';
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      try {
        return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en-GB', {
          year: 'numeric', month: 'long', day: 'numeric'
        }).format(d);
      } catch (e) {
        return d.toISOString().slice(0, 10);
      }
    }
  };
})(window.DHEYA = window.DHEYA || {});
