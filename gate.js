// Access gate for the static site. Only a salted PBKDF2-SHA256 hash is stored
// here; the access password is not in this repository or its history.
(function () {
  'use strict';

  window.__xclientGateLoaded = true;

  // Old Gimkit links go to the dedicated client before asking for a password.
  try {
    if (new URLSearchParams(location.search).get('site') === 'gimkit') {
      location.replace('https://damonrosshutchins-boop.github.io/Private-Gimkit/');
      return;
    }
  } catch (e) { /* keep the normal gate */ }

  var unlockKey = document.querySelector('meta[name="xclient-unlock-key"]');
  var STORAGE_KEY = unlockKey ? unlockKey.content : '';
  var ITERATIONS = 600000;
  var SALT = '2dfc38f65377de5fef78ffb86c2ff7da';
  var HASH = 'ba7e0d212dce4308699ca1cdf9705359a0bef8b02c04a068e2eb422e63a643f4';

  var gate = document.getElementById('gate');
  var site = document.getElementById('site');
  var form = document.getElementById('gate-form');
  var input = document.getElementById('gate-password');
  var errorEl = document.getElementById('gate-error');
  var button = document.getElementById('gate-submit');
  var busy = false;
  var appLoaded = false;

  function loadApp() {
    if (appLoaded) return;
    appLoaded = true;
    var script = document.createElement('script');
    script.src = 'app.js?v=5';
    script.onerror = function () {
      var status = document.getElementById('status');
      var hint = document.getElementById('hint');
      var retry = document.getElementById('retry');
      if (status) status.textContent = 'The proxy script could not load.';
      if (hint) {
        hint.textContent = 'Reload the page to try again.';
        hint.hidden = false;
      }
      if (retry) {
        retry.hidden = false;
        retry.addEventListener('click', function () { location.reload(); }, { once: true });
      }
    };
    document.body.appendChild(script);
  }

  function openSite(remember) {
    if (remember) {
      try { sessionStorage.setItem(STORAGE_KEY, '1'); } catch (e) { /* private mode */ }
    }
    if (site) {
      site.removeAttribute('inert');
      site.setAttribute('aria-hidden', 'false');
    }
    if (gate) gate.hidden = true;
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
    var main = site ? site.querySelector('main') : null;
    if (main) main.focus();
    loadApp();
  }

  function hexToBytes(hex) {
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  function toHex(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  async function verify(password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto is unavailable');
    }
    var key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(SALT), iterations: ITERATIONS, hash: 'SHA-256' },
      key,
      256
    );
    return toHex(new Uint8Array(bits)) === HASH;
  }

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function setBusy(value) {
    busy = value;
    if (!button) return;
    button.disabled = value;
    button.textContent = value ? 'Checking\u2026' : 'Enter';
  }

  if (document.documentElement.classList.contains('unlocked')) {
    openSite(false);
    return;
  }

  if (!gate || !form || !input || !button) {
    showError('The access gate is unavailable. Reload the page.');
    return;
  }

  async function attemptUnlock() {
    if (busy) return;
    if (!input.value) {
      showError('Enter the access password.');
      input.focus();
      return;
    }
    if (errorEl) errorEl.hidden = true;
    setBusy(true);
    try {
      if (await verify(input.value)) {
        input.value = '';
        openSite(true);
        return;
      }
      showError('Incorrect password. Try again.');
      input.value = '';
      input.focus();
    } catch (e) {
      input.value = '';
      showError('This browser cannot verify the password. Try a current browser.');
      input.focus();
      console.error('Access gate error:', e);
    } finally {
      setBusy(false);
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    attemptUnlock();
  });

  // Also handle the button and Enter explicitly, so the gate still works in
  // contexts that do not fire a form submission for synthetic clicks.
  button.addEventListener('click', function (event) {
    event.preventDefault();
    attemptUnlock();
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      attemptUnlock();
    }
  });

  input.focus();
})();
