/* ==========================================================================
   DHEYA ABBAS — admin-password-reset.js
   Password recovery for the admin panel. One page, two modes:
     · request — email a recovery link (db.resetPasswordForEmail)
     · update  — the emailed link opens this page with a recovery session
                 and the form sets a new password (db.updateUser)
   ========================================================================== */
(function (D) {
  'use strict';

  var db = D.db;

  // Recovery emails return here. This exact URL must also be listed under
  // Supabase → Authentication → URL Configuration → Redirect URLs.
  var RESET_REDIRECT = 'https://dheyaabbas.sbs/admin/reset-password/';

  function init() {
    var requestForm = document.querySelector('[data-request-form]');
    var updateForm = document.querySelector('[data-update-form]');
    if (!requestForm || !updateForm) return;

    var requestStatus = requestForm.querySelector('[data-form-status]');
    var updateStatus = updateForm.querySelector('[data-form-status]');

    function setStatus(el, msg, state) {
      if (!el) return;
      el.hidden = !msg;
      el.textContent = msg || '';
      el.dataset.state = state || 'info';
    }

    /** Reveals every [data-when="mode"] element and hides the other mode. */
    function showMode(mode) {
      document.querySelectorAll('[data-when]').forEach(function (el) {
        el.hidden = el.getAttribute('data-when') !== mode;
      });
      window.scrollTo(0, 0);
    }

    if (!db.isConfigured) {
      var note = 'Supabase is not configured. Add your project URL and publishable key ' +
        'to assets/js/config.js (see docs/SUPABASE_SETUP.md in the project files).';
      setStatus(requestStatus, note, 'error');
      setStatus(updateStatus, note, 'error');
      requestForm.querySelector('[type="submit"]').disabled = true;
      updateForm.querySelector('[type="submit"]').disabled = true;
      return;
    }

    // The emailed link carries recovery tokens in the URL, which supabase-js
    // consumes while initialising — possibly before this file runs. The live
    // session checked below is therefore the authoritative signal and the
    // URL test is only a fallback for an exchange that failed midway.
    var linkInUrl = /type=recovery/.test(location.hash) || /[?&]code=/.test(location.search);

    db.getSession().then(function (session) {
      showMode(linkInUrl || (session && session.user) ? 'update' : 'request');
    }).catch(function () {
      // The link could not be exchanged (expired or already used): fall back
      // to the request form so a fresh link can be sent.
      showMode('request');
      if (linkInUrl) {
        setStatus(requestStatus,
          'This reset link is invalid or has expired. Request a new one below.', 'error');
      }
    });

    /* ---------------- request a recovery link -------------------------- */
    requestForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = requestForm.querySelector('#reset-email').value.trim();
      var button = requestForm.querySelector('[type="submit"]');

      if (!email) {
        setStatus(requestStatus, 'Enter your account email.', 'error');
        return;
      }

      button.disabled = true;
      button.textContent = 'Sending…';
      setStatus(requestStatus, '', 'info');

      db.resetPasswordForEmail(email, { redirectTo: RESET_REDIRECT }).then(function () {
        setStatus(requestStatus,
          'Check your inbox — if an administrator account exists for that address, ' +
          'a reset link is on its way. The link expires soon; also check your spam folder.',
          'success');
        button.disabled = false;
        button.textContent = 'Send reset link';
      }).catch(function () {
        setStatus(requestStatus,
          'Could not send the reset link. Check the address and your connection, then try again.',
          'error');
        button.disabled = false;
        button.textContent = 'Send reset link';
      });
    });

    /* ---------------- set the new password ----------------------------- */
    updateForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var password = updateForm.querySelector('#new-password').value;
      var confirm = updateForm.querySelector('#confirm-password').value;
      var button = updateForm.querySelector('[type="submit"]');

      if (!password || password.length < 8) {
        setStatus(updateStatus, 'Use a password of at least 8 characters.', 'error');
        return;
      }
      if (password !== confirm) {
        setStatus(updateStatus, 'The two passwords do not match.', 'error');
        return;
      }

      button.disabled = true;
      button.textContent = 'Saving…';
      setStatus(updateStatus, '', 'info');

      db.updateUser({ password: password }).then(function () {
        setStatus(updateStatus, 'Password updated. Opening the sign-in page…', 'success');
        setTimeout(function () { location.replace('/admin/login/'); }, 1200);
      }).catch(function (err) {
        var msg = (err && err.message) || '';
        var code = (err && err.code) || '';

        // No usable recovery session is left — send the user back for a fresh link.
        if (/session|refresh_token|jwt/i.test(code) || /expired|invalid|not found|jwt|session/i.test(msg)) {
          showMode('request');
          setStatus(requestStatus,
            'This reset link is invalid or has expired. Request a new one below.', 'error');
          return;
        }

        setStatus(updateStatus,
          (code === 'validation_failed' && msg)
            ? msg
            : 'Could not set the new password. Check your connection and try again.',
          'error');
        button.disabled = false;
        button.textContent = 'Set new password';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
