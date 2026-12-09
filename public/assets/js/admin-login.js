/* ==========================================================================
   DHEYA ABBAS — admin-login.js
   Sign-in form. On success the user is sent to ?next= (or the dashboard).
   A non-admin account is signed straight back out — the panel is not theirs.
   ========================================================================== */
(function (D) {
  'use strict';

  var db = D.db;

  function nextUrl() {
    var next = new URLSearchParams(location.search).get('next');
    // Only allow same-origin admin paths — prevents an open redirect.
    if (next && /^\/admin\//.test(next) && next.indexOf('//') === -1) return next;
    return '/admin/';
  }

  function init() {
    var form = document.querySelector('[data-login-form]');
    if (!form) return;
    var status = form.querySelector('[data-form-status]');
    var button = form.querySelector('[type="submit"]');

    function setStatus(msg, state) {
      status.hidden = !msg;
      status.textContent = msg || '';
      status.dataset.state = state || 'info';
    }

    if (!db.isConfigured) {
      setStatus('Supabase is not configured. Add your project URL and publishable key to assets/js/config.js ' +
        '(see docs/SUPABASE_SETUP.md in the project files).', 'error');
      button.disabled = true;
      return;
    }

    // Already signed in as an admin? Go straight through.
    db.getSession().then(function (session) {
      if (session && session.user && db.isAdminUser(session.user)) location.replace(nextUrl());
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.querySelector('#email').value.trim();
      var password = form.querySelector('#password').value;

      if (!email || !password) {
        setStatus('Enter your email and password.', 'error');
        return;
      }

      button.disabled = true;
      button.textContent = 'Signing in…';
      setStatus('', 'info');

      db.signIn(email, password).then(function (data) {
        var user = data && data.user;
        if (!db.isAdminUser(user)) {
          return db.signOut().then(function () {
            throw new Error('NOT_ADMIN');
          });
        }
        setStatus('Signed in. Opening the dashboard…', 'success');
        location.replace(nextUrl());
      }).catch(function (err) {
        var msg = (err && err.message === 'NOT_ADMIN')
          ? 'This account is not an administrator. The panel is limited to the site owner.'
          : (err && /invalid|credentials|password/i.test(err.message || '')
              ? 'Incorrect email or password.'
              : 'Sign-in failed. Check your connection and try again.');
        setStatus(msg, 'error');
        button.disabled = false;
        button.textContent = 'Sign in';
      });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.DHEYA = window.DHEYA || {});
