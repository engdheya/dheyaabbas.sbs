/* ==========================================================================
   DHEYA ABBAS — preview-data.js
   Used ONLY when Supabase has not been configured yet, so the design can be
   reviewed without a backend.

   v2 (pre-release audit):
     · the three sample articles that read like the owner's own experience were
       removed. What is left is ONE clearly-labelled layout sample, shown as a
       draft preview and never presented as published writing.
     · the three project names are kept, but every unconfirmed fact (tagline,
       description, stack, features, dates, links) is empty. The UI states
       "not provided yet" instead of inventing content.
   ========================================================================== */
window.DHEYA_PREVIEW = (function () {
  'use strict';

  var categories = [
    { id: 'c1', slug: 'software-engineering', name_en: 'Software Engineering', name_ar: 'هندسة البرمجيات',
      description_en: 'Requirements, process and quality.', description_ar: 'المتطلبات والعمليات والجودة.', sort_order: 10 },
    { id: 'c2', slug: 'artificial-intelligence', name_en: 'Artificial Intelligence', name_ar: 'الذكاء الاصطناعي',
      description_en: 'Machine learning and applied systems.', description_ar: 'تعلّم الآلة والأنظمة التطبيقية.', sort_order: 20 },
    { id: 'c3', slug: 'generative-ai', name_en: 'Generative AI', name_ar: 'الذكاء الاصطناعي التوليدي',
      description_en: 'LLMs, prompting and retrieval.', description_ar: 'النماذج اللغوية والاستدعاء والاسترجاع.', sort_order: 30 },
    { id: 'c4', slug: 'programming', name_en: 'Programming', name_ar: 'البرمجة',
      description_en: 'Languages and day-to-day craft.', description_ar: 'اللغات والمهارة اليومية.', sort_order: 40 },
    { id: 'c5', slug: 'web-development', name_en: 'Web Development', name_ar: 'تطوير الويب',
      description_en: 'Front-end, back-end and standards.', description_ar: 'الواجهة والخلفية والمعايير.', sort_order: 50 },
    { id: 'c6', slug: 'mobile-development', name_en: 'Mobile Development', name_ar: 'تطوير التطبيقات',
      description_en: 'iOS, Android and cross-platform.', description_ar: 'iOS وAndroid والمنصات المتعددة.', sort_order: 60 },
    { id: 'c7', slug: 'database-systems', name_en: 'Database Systems', name_ar: 'أنظمة قواعد البيانات',
      description_en: 'Modelling, SQL and integrity.', description_ar: 'النمذجة وSQL والسلامة.', sort_order: 70 },
    { id: 'c8', slug: 'software-architecture', name_en: 'Software Architecture', name_ar: 'معمارية البرمجيات',
      description_en: 'Structure, boundaries and trade-offs.', description_ar: 'البنية والحدود والمقايضات.', sort_order: 80 },
    { id: 'c9', slug: 'technology-tutorials', name_en: 'Technology Tutorials', name_ar: 'دروس تقنية',
      description_en: 'Practical step-by-step guides.', description_ar: 'أدلة عملية خطوة بخطوة.', sort_order: 90 },
    { id: 'c10', slug: 'personal-insights', name_en: 'Personal Insights', name_ar: 'تأملات شخصية',
      description_en: 'Notes from studying and building.', description_ar: 'ملاحظات من الدراسة والبناء.', sort_order: 100 }
  ];

  var bySlug = function (s) { return categories.filter(function (c) { return c.slug === s; })[0]; };

  /*
     A single layout sample. It is deliberately written as placeholder content
     about the publishing system itself, carries `is_layout_sample`, and the
     renderer prints it as an unapproved draft — never as an article.
  */
  var articles = [
    {
      id: 'sample-1',
      slug: 'layout-sample-article',
      title_en: 'Layout sample — this is placeholder text, not a published article',
      title_ar: 'نموذج تخطيط — هذا نص تجريبي وليس مقالاً منشوراً',
      excerpt_en: 'Shown only because Supabase is not connected yet. It demonstrates how an article renders; it is not written by the site owner.',
      excerpt_ar: 'يظهر فقط لأن Supabase غير موصول بعد. يوضح كيف يُعرض المقال، وهو ليس من كتابة صاحب الموقع.',
      content_en: '## What this is\n\nA layout sample used while the content library is not connected. It exists to show headings, lists, code and tables. It is **not** published content.\n\n- Headings, lists, emphasis\n- `inline code` and fenced blocks\n- Tables and links\n\n```sql\nselect * from public.articles where status = \'published\';\n```\n\n| Element | Renders as |\n| --- | --- |\n| `## Heading` | a section heading |\n| `**bold**` | strong text |\n\nOnce Supabase is connected, real articles replace this sample.',
      content_ar: '## ما هذا\n\nنموذج تخطيط يُستخدم حين تكون مكتبة المحتوى غير موصولة. هدفه عرض العناوين والقوائم والكود والجداول. وهو **ليس** محتوى منشوراً.\n\n- العناوين والقوائم والتأكيد\n- `الكود` والكتل البرمجية\n- الجداول والروابط\n\nبمجرد ربط Supabase تحل المقالات الحقيقية محل هذا النموذج.',
      cover_image_url: '',
      category_id: 'c1',
      category: bySlug('software-engineering'),
      category_slug: 'software-engineering',
      status: 'draft',
      is_layout_sample: true,
      is_featured: false,
      published_at: null,
      reading_time_minutes: 2
    }
  ];

  /*
     The three real project names. Nothing else is known, so nothing else is
     filled in. `status: null` renders as "not stated".
  */
  function project(slug, name, order) {
    return {
      id: 'p-' + slug,
      slug: slug,
      name: name,
      tagline_en: '',
      tagline_ar: '',
      description_en: '',
      description_ar: '',
      features_en: [],
      features_ar: [],
      tech_stack: [],
      status: null,
      cover_image_url: '',
      gallery: [],
      github_url: null,
      live_url: null,
      project_date: null,
      is_published: false,
      is_featured: false,
      sort_order: order,
      is_placeholder: true
    };
  }

  return {
    articles: articles,
    projects: [
      project('al-kashif', 'Al-Kashif', 10),
      project('shop-wave', 'Shop Wave', 20),
      project('autodoctor', 'AutoDoctor', 30)
    ],
    categories: categories,
    tags: [],
    ads: []
  };
})();
