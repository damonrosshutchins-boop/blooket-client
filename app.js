// Loads the X-Client through Scramjet. The Scramjet bundles are pulled in by
// bootstrap-init.js; this file only wires the controller to the frame.
(function () {
  'use strict';

  var TARGET_URL = 'https://clients.x-network.lol/blooket';

  var frameEl = document.getElementById('game');
  var loading = document.getElementById('loading');
  var statusEl = document.getElementById('status');
  var hintEl = document.getElementById('hint');
  var revealTimer;
  var started = false;
  var done = false;

  function reveal() {
    if (done) return;
    done = true;
    if (revealTimer) clearTimeout(revealTimer);
    loading.classList.add('done');
    loading.setAttribute('aria-hidden', 'true');
    setTimeout(function () { loading.hidden = true; }, 400);
  }

  function fail(err) {
    console.error('Scramjet failed to start:', err);
    statusEl.textContent = 'The Scramjet proxy could not start.';
    hintEl.innerHTML = 'Use <strong>Open direct&nbsp;&#8599;</strong> above, or reload to try again.';
    hintEl.hidden = false;
  }

  frameEl.addEventListener('load', function () {
    if (started) reveal();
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
    if (!navigator.serviceWorker.controller) {
      await new Promise(function (resolve) {
        var timer = setTimeout(resolve, 2000);
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }

  // The X-Client page shows its own splash until a nested iframe fires load.
  // Under a proxy that event can be delayed indefinitely even after the Blooket
  // login is usable, so dismiss the splash once the nested document has content.
  function revealProxiedSplash(frameEl) {
    var started = Date.now();
    var timer = setInterval(function () {
      var doc;
      try { doc = frameEl.contentDocument; } catch (e) { return; }
      if (!doc) return;
      var splash = doc.getElementById('splash');
      if (!splash) {
        if (Date.now() - started > 45000) clearInterval(timer);
        return;
      }
      var ready = false;
      var inner = doc.getElementById('game');
      if (inner) {
        try {
          var innerDoc = inner.contentDocument;
          ready = !!(innerDoc && innerDoc.body && innerDoc.body.children.length);
        } catch (e) { ready = false; }
      }
      if (ready || Date.now() - started > 45000) {
        splash.classList.add('done');
        splash.style.opacity = '0';
        splash.style.pointerEvents = 'none';
        clearInterval(timer);
      }
    }, 500);
  }

  (async function start() {
    try {
      await primeWorker();
      var controller = await initBootstrap();

      // The service worker is scoped to this project path. Keep the frame
      // prefix inside that scope so the worker intercepts its requests.
      var base = new URL('.', location.href).pathname;
      var prefix = base + '~/sj/';

      // The controller announces itself in its constructor using the default
      // prefix. Rebuild the full prefix (base + controller id) and re-announce
      // it so the worker registration and the frame URLs agree.
      controller.config.prefix = prefix;
      controller.prefix = prefix + controller.id + '/';
      controller.setupMessagePort();

      var frame = controller.createFrame(frameEl, {
        plugins: [new $scramjetUtils.HttpCachePlugin()]
      });
      revealProxiedSplash(frameEl);

      statusEl.textContent = 'Loading Blooket\u2026';
      started = true;
      await frame.go(TARGET_URL);

      // The proxied page can keep loading subresources for a long time.
      revealTimer = setTimeout(reveal, 30000);
    } catch (err) {
      fail(err);
    }
  })();
})();
