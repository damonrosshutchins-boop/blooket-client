# Blooket via X-Client (Scramjet)

A static GitHub Pages page that loads [X-Client for Blooket](https://clients.x-network.lol/blooket) through [Scramjet](https://github.com/MercuryWorkshop/scramjet), the service-worker web proxy.

**Live site:** https://damonrosshutchins-boop.github.io/blooket-client/

## How it works

1. `index.html` loads `config.js`, `bootstrap-init.js`, and `app.js`.
2. `app.js` calls `initBootstrap()`, which registers `sw.js` and loads the Scramjet controller, Scramjet core, and libcurl transport from `scram/`, `controller/`, and `clients/`.
3. The controller creates a frame and navigates it to `https://clients.x-network.lol/blooket`.
4. `sw.js` intercepts requests under the `/~/sj/` frame prefix and routes them through Scramjet.
5. The real network traffic goes over a Wisp WebSocket to the relay configured in `config.js`.

The frame prefix is set at runtime from the page's base path, so the site works from `/blooket-client/` on GitHub Pages without hardcoding the repository name.

## The Wisp relay

GitHub Pages is static and cannot open the WebSocket relay that Scramjet needs. `config.js` points at:

```text
wss://admin.proxy.hydrovolter.com/scramjet/wisp/
```

That is a public Wisp relay, not a service this repository controls. It may rate-limit, change, or disappear. If the page reports that the proxy could not start, replace `window.WISP_URL` with your own Wisp endpoint (for example one running `wisp-js`) and redeploy. The direct link in the header always works without the proxy.

## Security notes

- X-Client is a third-party Blooket cheat client, not Blooket. It serves a reverse-proxied copy of Blooket under `clients-blooket.x-network.lol`, including the real login form at `/_b/id.blooket.com/login`. A password typed there is submitted through X-Network's server, which can read it.
- Scramjet adds a second third party in the path: the Wisp relay sees connection metadata and carries the proxied traffic. The target is HTTPS, so the relay does not terminate the target's TLS, but it is still an additional party.
- Do not enter your Blooket password in this client. The page shows the same warning permanently. For normal play, use https://play.blooket.com.

This project is not affiliated with Blooket, X-Network, or Mercury Workshop.

## Deploying

The site is plain static files at the repository root, deployed from `main` / `/` by GitHub Pages. Commit and push; Pages rebuilds automatically. `.nojekyll` keeps Jekyll from processing the Scramjet bundles.

To change the target, edit `TARGET_URL` in `app.js`. To change the relay, edit `config.js`.

## Third-party assets

`bootstrap-init.js`, `sw.js`, `scram/`, `controller/`, and `clients/` are built from the Scramjet packages via the static layout of [cappy-dev/scramjet-proxy](https://github.com/cappy-dev/scramjet-proxy). See `THIRD_PARTY_NOTICES.md` and `LICENSE-scramjet-proxy.txt`.
