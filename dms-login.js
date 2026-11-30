/* Cloud login for the booker app. Runs before the app and stores a normal
   supabase-js session, which the app then picks up by itself. */
(function () {
  'use strict';
  var DEFAULT_URL = 'https://fbbzbwihvhiwapkffdge.supabase.co';
  var DEFAULT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiYnpid2lodmhpd2Fwa2ZmZGdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM2MjM1NTQsImV4cCI6MjEwOTE5OTU1NH0.vznUHGRkLZxLeV8s2XWRVu74Zw-k_MMyftRE-SVoDoc';
  var DOMAIN = '@marhaba.local';
  var SKIP = 'dms_login_skip';
  var TOAST = 'dms_login_toast';

  var local, tab, url, apiKey, sessionKey;
  try {
    local = window.localStorage;
    tab = window.sessionStorage;
    url = (local.getItem('dms_supabase_url') || DEFAULT_URL).trim().replace(/\/+$/, '');
    apiKey = (local.getItem('dms_supabase_anon_key') || DEFAULT_KEY).trim();
    sessionKey = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token';
  } catch (e) {
    return; // no storage: a login could not be kept, so leave the app as it is
  }

  // Open the app with ?relogin to log out and log in again.
  var query = new URLSearchParams(location.search);
  if (query.has('relogin')) {
    local.removeItem(sessionKey);
    tab.removeItem(SKIP);
    query.delete('relogin');
    var rest = query.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  }

  function hasSession() {
    try {
      var s = JSON.parse(local.getItem(sessionKey));
      return !!(s && s.access_token && s.refresh_token);
    } catch (e) {
      return false;
    }
  }

  function el(tag, props, css) {
    var node = document.createElement(tag);
    for (var k in props) node[k] = props[k];
    node.style.cssText = css || '';
    return node;
  }

  function showToast(name) {
    var t = el('div', { id: 'dms-login-toast', textContent: 'Login ho gaya: ' + name },
      'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:2147483647;' +
      'background:#065f46;color:#ecfdf5;padding:10px 16px;border-radius:10px;font:600 14px system-ui,sans-serif;white-space:nowrap');
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }

  function showLogin() {
    var field = 'display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:12px;border-radius:10px;' +
      'border:1px solid #334155;background:#020617;color:#f8fafc;font:16px system-ui,sans-serif';
    var button = 'display:block;width:100%;padding:12px;border-radius:10px;border:0;font:700 15px system-ui,sans-serif;';
    var overlay = el('div', { id: 'dms-login' },
      'position:fixed;inset:0;z-index:2147483646;background:#0f172a;display:flex;padding:24px;overflow:auto');
    var form = el('form', {}, 'margin:auto;width:100%;max-width:340px;color:#e2e8f0;font:14px system-ui,sans-serif');
    var title = el('div', { textContent: 'ND Booker Login' }, 'font:700 20px system-ui,sans-serif;margin-bottom:6px');
    var hint = el('div', { textContent: 'Apna naam aur password likhein. Sirf ek dafa.' }, 'color:#94a3b8;margin-bottom:16px');
    var user = el('input', { id: 'dms-login-user', placeholder: 'Naam (username)', autocomplete: 'username' }, field);
    user.setAttribute('autocapitalize', 'none');
    var pass = el('input', { id: 'dms-login-pass', type: 'password', placeholder: 'Password', autocomplete: 'current-password' }, field);
    var msg = el('div', { id: 'dms-login-msg' }, 'min-height:20px;margin-bottom:10px;color:#fda4af');
    var ok = el('button', { id: 'dms-login-btn', type: 'submit', textContent: 'Login' }, button + 'background:#2563eb;color:#fff');
    var skip = el('button', { id: 'dms-login-skip', type: 'button', textContent: 'Baad mein' },
      button + 'background:transparent;color:#94a3b8;margin-top:8px');
    var note = el('div', { textContent: 'Account abhi nahi mila? "Baad mein" dabayein.' }, 'color:#64748b;text-align:center;margin-top:8px;font-size:12px');
    [title, hint, user, pass, msg, ok, skip, note].forEach(function (n) { form.appendChild(n); });
    overlay.appendChild(form);
    document.body.appendChild(overlay);

    skip.addEventListener('click', function () {
      try { tab.setItem(SKIP, '1'); } catch (e) { /* only skips this once */ }
      overlay.remove();
    });

    var busy = false;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var name = user.value.trim().toLowerCase();
      if (busy) return;
      if (!name || !pass.value) { msg.textContent = 'Naam aur password dono likhein'; return; }
      busy = true;
      ok.disabled = true;
      msg.textContent = 'Login ho raha hai...';
      var stop = new AbortController();
      var timer = setTimeout(function () { stop.abort(); }, 20000);
      fetch(url + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        signal: stop.signal,
        headers: { apikey: apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: name.indexOf('@') < 0 ? name + DOMAIN : name, password: pass.value })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (res.ok && body.access_token && body.refresh_token) {
            body.expires_at = body.expires_at || Math.floor(Date.now() / 1000) + Number(body.expires_in || 3600);
            local.setItem(sessionKey, JSON.stringify(body));
            tab.setItem(TOAST, name.split('@')[0]);
            location.reload();
            return;
          }
          var code = body.error_code || body.code;
          if (code === 'email_not_confirmed') msg.textContent = 'Account confirm nahi hua. Office ko batayein.';
          else if (res.status === 429) msg.textContent = 'Bohat koshishen ho gayin, thori der baad karein';
          else if (res.status >= 500 || res.ok) msg.textContent = 'Server mein masla hai, thori der baad karein';
          else msg.textContent = 'Naam ya password ghalat hai';
        });
      }, function () {
        msg.textContent = 'Internet nahi chal raha, dobara koshish karein';
      }).catch(function () {
        msg.textContent = 'Login mehfooz nahi ho saka. "Baad mein" dabayein.';
      }).then(function () {
        clearTimeout(timer);
        busy = false;
        ok.disabled = false;
      });
    });
  }

  function start() {
    var name = tab.getItem(TOAST);
    if (name) { tab.removeItem(TOAST); showToast(name); }
    if (!hasSession() && !tab.getItem(SKIP)) showLogin();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
