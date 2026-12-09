-- =============================================================================
-- DHEYA ABBAS — Seed data
-- File: database/seed.sql
-- Run AFTER schema.sql and policies.sql
--
-- v2 (pre-release audit): every claim about the owner, the projects and the
-- articles that could not be confirmed has been removed. What remains is:
--   · the ten content categories (supplied by the owner)
--   · site settings, marked explicitly public or private
--   · the three project names ONLY — no dates, descriptions, stacks or links
--   · three template drafts, marked is_starter_example = true, never published
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Categories — supplied by the owner, safe to publish
-- ---------------------------------------------------------------------------
insert into public.categories (slug, name_en, name_ar, description_en, description_ar, sort_order)
values
  ('software-engineering', 'Software Engineering', 'هندسة البرمجيات',
   'Requirements, process, quality and the engineering discipline behind software.',
   'المتطلبات والعمليات والجودة والانضباط الهندسي خلف بناء البرمجيات.', 10),
  ('artificial-intelligence', 'Artificial Intelligence', 'الذكاء الاصطناعي',
   'Machine learning, models and the systems built around them.',
   'تعلّم الآلة والنماذج والأنظمة المبنية حولها.', 20),
  ('generative-ai', 'Generative AI', 'الذكاء الاصطناعي التوليدي',
   'LLMs, prompting, retrieval and applied generative systems.',
   'النماذج اللغوية الكبيرة والاستدعاء والاسترجاع والأنظمة التوليدية التطبيقية.', 30),
  ('programming', 'Programming', 'البرمجة',
   'Languages, paradigms, patterns and day-to-day craft.',
   'اللغات والنماذج البرمجية والأنماط والمهارة اليومية.', 40),
  ('web-development', 'Web Development', 'تطوير الويب',
   'Front-end, back-end and the standards that hold them together.',
   'الواجهة والخلفية والمعايير التي تجمعهما.', 50),
  ('mobile-development', 'Mobile Development', 'تطوير التطبيقات',
   'iOS, Android, cross-platform tooling and mobile architecture.',
   'iOS وAndroid والأدوات متعددة المنصات ومعمارية التطبيقات.', 60),
  ('database-systems', 'Database Systems', 'أنظمة قواعد البيانات',
   'Modelling, SQL, indexing, transactions and data integrity.',
   'النمذجة وSQL والفهرسة والمعاملات وسلامة البيانات.', 70),
  ('software-architecture', 'Software Architecture', 'معمارية البرمجيات',
   'Structure, boundaries, trade-offs and technical decision making.',
   'البنية والحدود والمقايضات واتخاذ القرار التقني.', 80),
  ('technology-tutorials', 'Technology Tutorials', 'دروس تقنية',
   'Step-by-step practical guides with working code.',
   'أدلة عملية خطوة بخطوة مع كود قابل للتشغيل.', 90),
  ('personal-insights', 'Personal Insights', 'تأملات شخصية',
   'Notes from studying, building and learning in public.',
   'ملاحظات من الدراسة والبناء والتعلّم العلني.', 100)
on conflict (slug) do update
  set name_en = excluded.name_en,
      name_ar = excluded.name_ar,
      description_en = excluded.description_en,
      description_ar = excluded.description_ar,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- Tags — generic technical vocabulary only (no personal claims)
-- ---------------------------------------------------------------------------
insert into public.tags (slug, name_en, name_ar) values
  ('requirements', 'Requirements Engineering', 'هندسة المتطلبات'),
  ('architecture', 'Architecture', 'المعمارية'),
  ('supabase', 'Supabase', 'Supabase'),
  ('postgresql', 'PostgreSQL', 'PostgreSQL'),
  ('javascript', 'JavaScript', 'JavaScript'),
  ('security', 'Security', 'الأمن')
on conflict (slug) do update
  set name_en = excluded.name_en, name_ar = excluded.name_ar;

-- ---------------------------------------------------------------------------
-- Site settings
--   is_public = true  → exposed to anonymous readers (RLS allow-list)
--   is_public = false → admin-only
-- ---------------------------------------------------------------------------
insert into public.site_settings (key, value, is_public) values
  ('site', jsonb_build_object(
      'email', 'eng.deay@gmail.com',
      'github', 'https://github.com/engdheya',
      'domain', 'https://dheyaabbas.sbs'
  ), true),
  ('seo', jsonb_build_object(
      'default_title_en', 'Dheya Abbas — Software Engineering, AI & Applied Systems',
      'default_title_ar', 'ضياء عباس — هندسة البرمجيات والذكاء الاصطناعي',
      'default_description_en', 'A personal technical publication by Dheya Abbas on software engineering, generative AI, architecture and full-stack development.',
      'default_description_ar', 'منصة تقنية شخصية لضياء عباس حول هندسة البرمجيات والذكاء الاصطناعي التوليدي والمعمارية وتطوير الويب المتكامل.'
  ), true),
  ('adsense', jsonb_build_object(
      'enabled', false,
      'publisher_id', '',
      'slot_article', '',
      'auto_ads', false
  ), true),
  ('features', jsonb_build_object(
      'show_view_counts', true,
      'comments', false
  ), true)
on conflict (key) do update
  set value = excluded.value,
      is_public = excluded.is_public;

-- ---------------------------------------------------------------------------
-- Projects — names only.
--
-- Every field below that is left empty or NULL is a fact the owner has not
-- supplied yet. The public site shows "repository not public yet" rather than
-- inventing a link, and the project stays unpublished until the owner fills it
-- in from /admin/projects.html.
--
-- NOTE: 'status' is NULL on purpose — the schema allows NULL to mean
-- "not stated", so no development stage is implied.
-- ---------------------------------------------------------------------------
insert into public.projects
  (slug, name, tagline_en, tagline_ar, description_en, description_ar,
   features_en, features_ar, tech_stack, status, project_date,
   is_published, is_featured, sort_order)
values
  ('al-kashif', 'Al-Kashif', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
   null, null, false, false, 10),
  ('shop-wave', 'Shop Wave', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
   null, null, false, false, 20),
  ('autodoctor', 'AutoDoctor', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
   null, null, false, false, 30)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Template articles — DRAFTS, marked as examples.
--
-- These are not the owner's writing and are not attributed to him. They exist
-- only so the editor has something to look at and the layout can be tested.
-- Constraints guarantee they can never be published while flagged as examples:
--   articles_starter_examples_stay_drafts
--
-- Delete them all in one statement once you no longer need them:
--   delete from public.articles where is_starter_example;
-- ---------------------------------------------------------------------------
insert into public.articles
  (slug, title_en, title_ar, excerpt_en, excerpt_ar,
   content_en, content_ar, category_id, status, is_starter_example,
   is_featured, published_at, reading_time_minutes)
values
('example-draft-architecture',
 'Example draft — replace this title',
 'مسودة مثال — استبدل هذا العنوان',
 'A template draft created during setup. Not written by or approved by the site owner.',
 'مسودة قالب أُنشئت أثناء التنصيب. لم يكتبها صاحب الموقع ولم يعتمدها.',
 E'> This is a template draft generated during setup. It is **not** the owner''s writing and it is **not** approved for publication. Replace it with a real article or delete it.\n\n## How to use this draft\n\n1. Replace the English and Arabic titles.\n2. Write the body in both languages (Markdown is supported).\n3. Choose a category, then publish from the sidebar.\n\n## Formatting that works\n\n- Headings, lists and **bold** text\n- `inline code` and fenced blocks\n- [links](/articles.html) and tables\n\n| Element | Syntax |\n| --- | --- |\n| Heading | `## Title` |\n| Bold | `**text**` |',
 E'> هذه مسودة قالب أُنشئت أثناء التنصيب. وهي **ليست** من كتابة صاحب الموقع ولا معتمدة للنشر. استبدلها بمقال حقيقي أو احذفها.\n\n## كيف تستخدم هذه المسودة\n\n1. استبدل العنوانين العربي والإنجليزي.\n2. اكتب المحتوى باللغتين (يدعم Markdown).\n3. اختر التصنيف ثم انشر من الشريط الجانبي.\n\n## التنسيق المدعوم\n\n- العناوين والقوائم والنص **العريض**\n- `الكود` والكتل البرمجية\n- [الروابط](/ar/articles.html) والجداول',
 (select id from public.categories where slug = 'software-engineering'),
 'draft', true, false, null, 2),

('example-draft-database',
 'Example draft — second template',
 'مسودة مثال — قالب ثانٍ',
 'A second template draft. Not written by or approved by the site owner.',
 'مسودة قالب ثانية. لم يكتبها صاحب الموقع ولم يعتمدها.',
 E'> Template draft. Not the owner''s writing. Replace or delete.\n\nUse this one to see how a longer body behaves in the editor and in the public article layout.',
 E'> مسودة قالب. ليست من كتابة صاحب الموقع. استبدلها أو احذفها.\n\nاستخدم هذه لمعاينة سلوك نص أطول في المحرر وفي صفحة المقال العامة.',
 (select id from public.categories where slug = 'database-systems'),
 'draft', true, false, null, 1),

('example-draft-notes',
 'Example draft — third template',
 'مسودة مثال — قالب ثالث',
 'A third template draft. Not written by or approved by the site owner.',
 'مسودة قالب ثالثة. لم يكتبها صاحب الموقع ولم يعتمدها.',
 E'> Template draft. Not the owner''s writing. Replace or delete.',
 E'> مسودة قالب. ليست من كتابة صاحب الموقع. استبدلها أو احذفها.',
 (select id from public.categories where slug = 'personal-insights'),
 'draft', true, false, null, 1)
on conflict (slug) do nothing;

-- Attach one tag to the first template so the tag UI has something to show.
insert into public.article_tags (article_id, tag_id)
select a.id, t.id
from public.articles a
join public.tags t on t.slug = 'architecture'
where a.slug = 'example-draft-architecture'
on conflict do nothing;
