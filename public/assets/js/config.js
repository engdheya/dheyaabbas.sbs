/* ==========================================================================
   DHEYA ABBAS — config.js
   Public browser configuration.

   These two values are SAFE to expose: they are the project URL and the
   *publishable / anon* key. They carry no privileges of their own — every
   read and write is governed by the Row Level Security policies in
   database/policies.sql. The private/superuser key must NEVER appear here or
   in any other file that ships to the browser — it bypasses every policy.

   Fill them in by hand after creating the Supabase project — see
   docs/SUPABASE_SETUP.md in the project files. Nothing is injected at build
   time: this folder is deployed exactly as it is.
   ========================================================================== */
window.DHEYA_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-PUBLISHABLE-ANON-KEY',

  SITE_URL: 'https://dheyaabbas.sbs',

  /* AdSense is loaded ONLY when the site settings record has
     adsense.enabled = true AND a real publisher id (ca-pub-…).
     No placeholder script is injected by default. */
  ADSENSE_ENABLED: false,
  ADSENSE_CLIENT: ''
};

// Expose through the shared namespace so the data layer can read it.
window.DHEYA = window.DHEYA || {};
window.DHEYA.config = window.DHEYA_CONFIG;
