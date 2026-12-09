/* ==========================================================================
   DHEYA ABBAS — contact.js
   Progressive-enhancement contact form.

   Layer 1 (no JS / JS failed): the form posts to Netlify Forms, which stores
   the submission server-side. Netlify's own spam filtering + honeypot apply.

   Layer 2 (JS available, Supabase configured): the message is inserted with a
   SECURITY DEFINER RPC (submit_contact_message) that validates lengths,
   normalises the email and applies a per-address rate limit. The anon key has
   no INSERT privilege on contact_messages.
   ========================================================================== */
(function (D) {
  'use strict';

  var ui = D.ui, db = D.db;
  var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  var t = function (k) { return D.i18n.t(k); };

  function init() {
    var form = document.querySelector('[data-contact-form]');
    if (!form) return;
    var status = form.querySelector('[data-form-status]');
    var submit = form.querySelector('[type="submit"]');
    var submitLabel = submit ? submit.textContent : '';

    function setStatus(msg, state) {
      if (!status) return;
      status.hidden = !msg;
      status.textContent = msg || '';
      status.dataset.state = state || 'info';
    }

    function field(name) { return form.querySelector('[name="' + name + '"]'); }

    function validate(values) {
      var errors = [];
      if (!values.name || values.name.trim().length < 2) errors.push('name');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) errors.push('email');
      if (!values.subject || values.subject.trim().length < 3) errors.push('subject');
      if (!values.message || values.message.trim().length < 10) errors.push('message');

      form.querySelectorAll('.field').forEach(function (f) { f.removeAttribute('data-invalid'); });
      errors.forEach(function (name) {
        var input = field(name);
        if (input && input.closest('.field')) input.closest('.field').setAttribute('data-invalid', 'true');
      });
      return errors;
    }

    form.addEventListener('submit', function (e) {
      var values = {
        name: (field('name') || {}).value || '',
        email: (field('email') || {}).value || '',
        subject: (field('subject') || {}).value || '',
        message: (field('message') || {}).value || '',
        honeypot: (field('company') || {}).value || ''
      };

      // Honeypot: silently accept but do nothing for bots
      if (values.honeypot) { e.preventDefault(); form.reset(); return; }

      var errors = validate(values);
      if (errors.length) {
        e.preventDefault();
        setStatus(t('contact.validation'), 'error');
        var first = field(errors[0]);
        if (first) first.focus();
        return;
      }

      // If Supabase is not configured the native Netlify POST continues.
      if (!db.isConfigured) {
        setStatus(t('admin.noConfig'), 'info');
        return; // allow native submit -> Netlify Forms
      }

      e.preventDefault();
      if (submit) { submit.disabled = true; submit.textContent = t('contact.sending'); }
      setStatus(t('contact.sending'), 'info');

      db.submitContact({
        name: values.name,
        email: values.email,
        subject: values.subject,
        message: values.message,
        locale: lang
      }).then(function () {
        setStatus(t('contact.success'), 'success');
        form.reset();
        ui.toast(t('contact.success'), 'success');
      }).catch(function (err) {
        var msg = (err && /RATE_LIMITED/.test(err.message || '')) ? t('contact.rateLimited') : t('contact.error');
        setStatus(msg, 'error');
      }).then(function () {
        if (submit) { submit.disabled = false; submit.textContent = submitLabel; }
      });
    });

    // Direct-email fallback link with the typed subject pre-filled
    var mailFallback = form.querySelector('[data-mail-fallback]');
    if (mailFallback) {
      form.addEventListener('input', function () {
        var s = (field('subject') || {}).value || '';
        mailFallback.href = 'mailto:eng.deay@gmail.com' + (s ? '?subject=' + encodeURIComponent(s) : '');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
