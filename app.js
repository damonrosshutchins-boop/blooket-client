// Loads the X-Client through Scramjet. The Scramjet bundles are pulled in by
// bootstrap-init.js; this file only wires the controller to the frame.
(function () {
  'use strict';

  var TARGET_URL = 'https://clients.x-network.lol/blooket';

  var frameEl = document.getElementById('game');
  var loading = document.getElementById('loading');
  var statusEl = document.getElementById('status');
  var hintEl = document.getElementById('hint');
  var retryEl = document.getElementById('retry');
  var started = false;
  var done = false;
  var failed = false;
  var recoveryTimer;

  function hideSplash(splash) {
    splash.classList.add('done');
    splash.style.opacity = '0';
    splash.style.pointerEvents = 'none';
    splash.style.display = 'none';
  }

  function reveal() {
    if (done || failed) return;
    done = true;
    loading.classList.add('done');
    loading.setAttribute('aria-hidden', 'true');
    setTimeout(function () { if (!failed) loading.hidden = true; }, 400);
  }

  function isProxyError(text) {
    return /Internal Service Worker Error|Service Worker error|SSL connect error|Request failed|Could not connect|Failed to fetch|net::ERR|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ERR_SSL|ERR_CONNECTION|ERR_TIMED_OUT/i.test(text || '');
  }

  function isBlankFrame(el) {
    var doc;
    try { doc = el.contentDocument; } catch (e) { return true; }
    if (!doc) return true;
    var href = '';
    try { href = el.contentWindow.location.href; } catch (e) { /* keep looking at the document */ }
    if (href === 'about:blank') return true;
    var body = doc.body;
    return !body || (!(body.innerText || '').trim() && body.children.length === 0);
  }

  // If content finally appears after the timeout, take the failure state back
  // down instead of leaving the usable page behind an error overlay.
  function watchForRecovery() {
    if (recoveryTimer) clearInterval(recoveryTimer);
    recoveryTimer = setInterval(function () {
      var doc;
      try { doc = frameEl.contentDocument; } catch (e) { return; }
      var nested = doc && doc.getElementById('game');
      var nestedDoc = null;
      try { nestedDoc = nested && nested.contentDocument; } catch (e) { nestedDoc = null; }
      var nestedText = (nestedDoc && nestedDoc.body && nestedDoc.body.innerText) || '';
      if (isProxyError(nestedText) || !nestedText.replace(/\s+/g, '')) return;
      clearInterval(recoveryTimer);
      recoveryTimer = null;
      failed = false;
      var splash = doc.getElementById('splash');
      if (splash) hideSplash(splash);
      loading.classList.add('done');
      loading.setAttribute('aria-hidden', 'true');
      setTimeout(function () { if (!failed) loading.hidden = true; }, 400);
    }, 1000);
  }

  function fail(err) {
    if (failed) return;
    failed = true;
    console.error('Scramjet failed to load:', err);
    done = false;
    loading.hidden = false;
    loading.classList.remove('done');
    loading.setAttribute('aria-hidden', 'false');
    statusEl.textContent = 'The Scramjet proxy could not load Blooket.';
    hintEl.innerHTML = 'The public relay may be busy. Try again, or use <strong>Open direct&nbsp;&#8599;</strong> above.';
    hintEl.hidden = false;
    retryEl.hidden = false;
    watchForRecovery();
  }

  retryEl.addEventListener('click', function () { location.reload(); });

  frameEl.addEventListener('load', function () {
    if (!started || failed) return;
    var text = '';
    try {
      text = (frameEl.contentDocument && frameEl.contentDocument.body && frameEl.contentDocument.body.innerText) || '';
    } catch (e) { /* cross-origin until the proxy responds */ }
    if (isProxyError(text)) {
      fail(new Error('The proxy returned an error page.'));
      return;
    }
    // The iframe's initial about:blank load must not uncover the blank frame.
    if (isBlankFrame(frameEl)) return;
    reveal();
  });

  // On a first visit (or after a service-worker update) the frame must not be
  // created until the new worker is active; otherwise its route table is empty
  // and the frame request falls through to the static host as a 404.
  async function primeWorker() {
    if (!('serviceWorker' in navigator)) return;
    var registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    try { await registration.update(); } catch (e) { /* offline: keep the active worker */ }
    var worker = registration.installing || registration.waiting;
    if (worker) {
      await new Promise(function (resolve) {
        function check() {
          if (worker.state === 'activated' || worker.state === 'redundant') {
            worker.removeEventListener('statechange', check);
            resolve();
          }
        }
        worker.addEventListener('statechange', check);
        check();
      });
    }
    await navigator.serviceWorker.ready;
    // ready can resolve before this page is controlled; the iframe of a page
    // that is not controlled is not intercepted either.
    if (navigator.serviceWorker.controller !== registration.active) {
      await new Promise(function (resolve, reject) {
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          navigator.serviceWorker.removeEventListener('controllerchange', onChange);
          reject(new Error('The service worker did not take control of the page.'));
        }, 15000);
        function onChange() {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          navigator.serviceWorker.removeEventListener('controllerchange', onChange);
          resolve();
        }
        navigator.serviceWorker.addEventListener('controllerchange', onChange);
        if (navigator.serviceWorker.controller === registration.active) onChange();
      });
    }
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }

  // The X-Client wrapper's own splash waits on a nested iframe load, and the
  // wrapper's scripts are outside the proxied prefix. Keep that splash until
  // the nested Blooket document has content, then remove it. Also surface relay
  // or transport failures that would otherwise leave a blank frame.
  function watchProxiedFrame(el) {
    var startedAt = Date.now();
    var timer = setInterval(function () {
      if (failed) { clearInterval(timer); return; }
      var doc;
      try { doc = el.contentDocument; } catch (e) { doc = null; }
      var topText = (doc && doc.body && doc.body.innerText) || '';
      if (isProxyError(topText)) {
        clearInterval(timer);
        fail(new Error('The proxy returned an error page.'));
        return;
      }
      var nested = doc && doc.getElementById('game');
      var nestedDoc = null;
      try { nestedDoc = nested && nested.contentDocument; } catch (e) { nestedDoc = null; }
      var nestedText = (nestedDoc && nestedDoc.body && nestedDoc.body.innerText) || '';
      if (isProxyError(nestedText)) {
        clearInterval(timer);
        fail(new Error('The proxied page returned an error.'));
        return;
      }
      var splash = doc && doc.getElementById('splash');
      if (nestedText.replace(/\s+/g, '')) {
        if (splash) hideSplash(splash);
        reveal();
      }
      if (!nestedText.replace(/\s+/g, '') && Date.now() - startedAt > 90000) {
        clearInterval(timer);
        fail(new Error('The proxied page did not load.'));
      }
    }, 500);
  }

  // The bundled controller announces the default prefix in its constructor.
  // Re-announce the project-scoped prefix and wait for the worker to confirm it
  // before any frame request can race ahead of the registration.
  function announceController(controller, prefix) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        navigator.serviceWorker.removeEventListener('message', onMessage);
        reject(new Error('The proxy worker did not acknowledge the controller.'));
      }, 5000);
      function onMessage(event) {
        var ack = event.data && event.data.$controller$initAck;
        if (!ack || ack.id !== controller.id) return;
        clearTimeout(timer);
        navigator.serviceWorker.removeEventListener('message', onMessage);
        resolve();
      }
      navigator.serviceWorker.addEventListener('message', onMessage);
      controller.config.prefix = prefix;
      controller.prefix = prefix + controller.id + '/';
      controller.setupMessagePort();
    });
  }

  (async function start() {
    try {
      await primeWorker();
      var controller = await initBootstrap();

      // The service worker is scoped to this project path. Keep the frame
      // prefix inside that scope so the worker intercepts its requests.
      var base = new URL('.', location.href).pathname;
      var prefix = base + '~/sj/';

      await announceController(controller, prefix);

      var frame = controller.createFrame(frameEl, {
        plugins: [new $scramjetUtils.HttpCachePlugin()]
      });
      watchProxiedFrame(frameEl);

      statusEl.textContent = 'Loading Blooket\u2026';
      started = true;
      await frame.go(TARGET_URL);
    } catch (err) {
      fail(err);
    }
  })();
})();
