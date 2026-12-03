// Loads the X-Client through Scramjet. The Scramjet bundles are pulled in by
// bootstrap-init.js; this file only wires the controller to the frame.
(function () {
  'use strict';

  // Each preset is a known X-Network client. Only these targets are exposed;
  // the page is not a general-purpose URL proxy.
  var SERVICES = {
    xclient: {
      name: 'X-Client',
      brand: 'X-Client',
      via: 'all sites',
      target: 'https://clients.x-network.lol/',
      direct: 'https://clients.x-network.lol/',
      color: '#7c5cff',
      title: 'X-Client hub via Scramjet',
      warning: 'This is the X-Network hub; every site it opens is a third-party client.'
    },
    kahoot: {
      name: 'Kahoot',
      brand: 'Kahoot',
      via: 'via X-Client',
      target: 'https://clients.x-network.lol/kahoot',
      direct: 'https://clients.x-network.lol/kahoot',
      color: '#46178f',
      title: 'Kahoot via X-Client (Scramjet)',
      warning: 'Never enter your Kahoot password here \u2014 logins are routed through X-Network, not Kahoot.'
    },
    blooket: {
      name: 'Blooket',
      brand: 'Blooket',
      via: 'via X-Client',
      target: 'https://clients.x-network.lol/blooket',
      direct: 'https://clients.x-network.lol/blooket',
      color: '#0bc2cf',
      title: 'Blooket via X-Client (Scramjet)',
      warning: 'Never enter your Blooket password here \u2014 logins are routed through X-Network, not Blooket.'
    },
    'blooket-bots': {
      name: 'Blooket Bots',
      brand: 'X-Bot',
      via: 'via X-Bot proxy',
      // X-Bot is a path-routed React app; Scramjet's URL prefix breaks its
      // router. Use the path-preserving Worker directly, inside this frame.
      target: 'https://xbot-client-proxy.damonrosshutchins.workers.dev/',
      direct: 'https://xbot.x-network.lol/',
      directFrame: true,
      color: '#ff5c5c',
      title: 'Blooket Bots via X-Bot',
      warning: 'Never enter your Blooket password here \u2014 bot traffic is routed through X-Network, not Blooket.'
    },
    gimkit: {
      name: 'Gimkit',
      brand: 'Gimkit',
      via: 'via X-Client',
      // The launcher at clients.x-network.lol/gimkit redirects its own frame to
      // clients-gimkit.x-network.lol/undefined under Scramjet. Target the
      // actual Valence-Client directly so its router sees its own root.
      target: 'https://clients-gimkit.x-network.lol/',
      direct: 'https://clients-gimkit.x-network.lol/',
      color: '#4b2de0',
      title: 'Gimkit via Valence-Client (Scramjet)',
      warning: 'This preset is X-Network\u2019s Valence-Client and may include cheat tools. Using cheats can get your Gimkit account banned, reset, or permanently lost. Never enter your Gimkit password here \u2014 logins are routed through X-Network, not Gimkit.'
    }
  };
  var DEFAULT_SERVICE = 'blooket';
  var params = new URLSearchParams(location.search);
  var requested = params.get('site');
  var serviceKey = Object.prototype.hasOwnProperty.call(SERVICES, requested)
    ? requested
    : DEFAULT_SERVICE;
  var SERVICE = SERVICES[serviceKey];

  var frameEl = document.getElementById('game');
  var loading = document.getElementById('loading');
  var statusEl = document.getElementById('status');
  var hintEl = document.getElementById('hint');
  var retryEl = document.getElementById('retry');
  var serviceSelect = document.getElementById('service');
  var started = false;
  var done = false;
  var failed = false;
  var recoveryTimer;

  function applyService() {
    document.title = SERVICE.title;
    document.documentElement.style.setProperty('--accent', SERVICE.color);
    var theme = document.querySelector('meta[name="theme-color"]');
    if (theme) theme.setAttribute('content', SERVICE.color);
    var brand = document.getElementById('brand-name');
    if (brand) brand.textContent = SERVICE.brand;
    var via = document.getElementById('brand-via');
    if (via) via.textContent = SERVICE.via;
    var direct = document.getElementById('direct-link');
    if (direct) direct.href = SERVICE.direct;
    if (frameEl) frameEl.title = SERVICE.name + ' through Scramjet';
    var warning = document.getElementById('footer-warning');
    if (warning) {
      warning.innerHTML = '<strong>Third-party client.</strong> ' + SERVICE.warning;
    }
    var proxyNote = document.getElementById('proxy-note');
    if (proxyNote) {
      proxyNote.textContent = SERVICE.directFrame
        ? 'Loaded through the path-preserving X-Bot proxy.'
        : 'Proxied with Scramjet through a public Wisp relay.';
    }
    if (serviceSelect) serviceSelect.value = serviceKey;
  }

  applyService();

  if (serviceSelect) {
    serviceSelect.addEventListener('change', function () {
      var url = new URL(location.href);
      if (serviceSelect.value === DEFAULT_SERVICE) {
        url.searchParams.delete('site');
      } else {
        url.searchParams.set('site', serviceSelect.value);
      }
      location.href = url.toString();
    });
  }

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
    statusEl.textContent = 'The Scramjet proxy could not load ' + SERVICE.name + '.';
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
      var hasNested = !!(doc && doc.getElementById('game'));
      var topMeaningful =
        topText.replace(/\s+/g, '') && !/Starting X-Client/i.test(topText);
      if (nestedText.replace(/\s+/g, '') || (!hasNested && topMeaningful)) {
        if (splash) hideSplash(splash);
        reveal();
      }
      if (
        !nestedText.replace(/\s+/g, '') &&
        !(!hasNested && topMeaningful) &&
        Date.now() - startedAt > 90000
      ) {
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
      if (SERVICE.directFrame) {
        started = true;
        statusEl.textContent = 'Loading ' + SERVICE.name + '\u2026';
        var directTimer = setTimeout(function () {
          fail(new Error('The X-Bot proxy did not load.'));
        }, 30000);
        frameEl.addEventListener('load', function () {
          clearTimeout(directTimer);
          setTimeout(reveal, 250);
        }, { once: true });
        frameEl.src = SERVICE.target;
        return;
      }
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

      statusEl.textContent = 'Loading ' + SERVICE.name + '\u2026';
      started = true;
      await frame.go(SERVICE.target);
    } catch (err) {
      fail(err);
    }
  })();
})();
