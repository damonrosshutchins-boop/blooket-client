# X-Client games via Scramjet

A static GitHub Pages page that loads the X-Network game clients through [Scramjet](https://github.com/MercuryWorkshop/scramjet), the service-worker web proxy. Blooket is the default; the same shell can load the X-Client hub, Kahoot, and X-Bot. The separate [Private-Gimkit](https://damonrosshutchins-boop.github.io/Private-Gimkit/) site is the Gimkit client.

**Live site:** https://damonrosshutchins-boop.github.io/blooket-client/

## How it works

1. `index.html` loads `config.js`, `bootstrap-init.js`, and `gate.js`.
2. `gate.js` checks the entered password against a salted PBKDF2 hash. Only after it matches does the gate load `app.js` and mark the tab unlocked for the session.
3. `app.js` registers `sw.js`, waits for the worker to activate and take control of the page, then calls `initBootstrap()`, which loads the Scramjet controller, Scramjet core, and libcurl transport from `scram/`, `controller/`, and `clients/`.
4. The page sets the project-scoped frame prefix, waits for the worker to acknowledge the controller registration, and only then creates the frame and navigates it to the selected preset (Blooket by default).
5. `sw.js` intercepts requests under the project-scoped `/~/sj/` frame prefix and routes them through Scramjet.
6. The real network traffic goes over a Wisp WebSocket to the relay configured in `config.js`.

The frame prefix is set at runtime from the page's base path, so the site works from `/blooket-client/` on GitHub Pages without hardcoding the repository name. The X-Client wrapper keeps its own splash until a nested iframe fires `load`; because that can be delayed under the proxy, `app.js` keeps the wrapper splash until the nested Blooket document has content, then dismisses it. If the relay fails or the page never appears, the loading screen switches to a Retry state and keeps the direct link available.

## Game presets

Use the **Game** selector in the header, or add `?site=` to the URL:

| Preset | URL | Target |
| --- | --- | --- |
| `blooket` (default) | `/?site=blooket` | `https://clients.x-network.lol/blooket` |
| `xclient` | `/?site=xclient` | `https://clients.x-network.lol/` (hub) |
| `kahoot` | `/?site=kahoot` | `https://clients.x-network.lol/kahoot` |
| `blooket-bots` | `/?site=blooket-bots` | `https://xbot-client-proxy.damonrosshutchins.workers.dev/` (X-Bot Worker) |

The selector only exposes these known targets; this is not a general-purpose URL proxy. Each preset keeps its direct X-Network link in the header. Blooket Bots uses the path-preserving X-Bot Worker directly because Scramjet's URL prefix breaks X-Bot's router. This wrapper has no JavaScript executor and does not load Valence itself; use [Private-Gimkit](https://damonrosshutchins-boop.github.io/Private-Gimkit/) for Gimkit.

## Access gate

The page opens on a password prompt. `gate.js` verifies the entered password with PBKDF2-SHA256 (600,000 iterations and a random salt) and compares the derived hash to a value stored in that file. Only the hash and salt are in this repository; the password itself is not. A successful unlock lasts for the tab's session (`sessionStorage`), so reloads stay open, but a newly opened tab or a new browser session asks again (some browsers copy sessionStorage into a duplicated tab). The gate requires JavaScript and fails closed: without JavaScript, or if `gate.js` cannot load, the site stays hidden and the gate shows an error instead of opening.

This is a client-side deterrent, not real access control. Because GitHub Pages serves the static files and the target URL publicly, anyone who reads or bypasses the JavaScript can still reach the page, the proxy files, and `https://clients.x-network.lol/blooket` directly. The gate stops casual visitors, not a determined one. The stored verifier is public too, so a determined visitor can attack it offline; the gate is a speed bump, not a secret store. For real access control, put the site behind Cloudflare Access, an authenticated reverse proxy, or another server-side gate.

## The Wisp relay

GitHub Pages is static and cannot open the WebSocket relay that Scramjet needs. `config.js` points at:

```text
wss://admin.proxy.hydrovolter.com/scramjet/wisp/
```

That is a public Wisp relay, not a service this repository controls. It may rate-limit, change, or disappear. If the relay is busy or the proxied page produces no content, the loading screen switches to a Retry button; the direct link stays available. If the page reports that the proxy could not start, replace `window.WISP_URL` with your own Wisp endpoint (for example one running `wisp-js`) and redeploy.

## Security notes

- X-Client is a third-party Blooket cheat client, not Blooket. It serves a reverse-proxied copy of Blooket under `clients-blooket.x-network.lol`, including the real login form at `/_b/id.blooket.com/login`. A password typed there is submitted through X-Network's server, which can read it.
- The access gate is a client-side convenience, not a security boundary. The static files and the direct client URL are public; see [Access gate](#access-gate).
- Scramjet adds a second third party in the path: the Wisp relay sees connection metadata and carries the proxied traffic. The target is HTTPS, so the relay does not terminate the target's TLS, but it is still an additional party.
- The wrapper no longer provides a paste-and-run JavaScript executor. The separate Private-Gimkit site loads X-Network's Valence-Client behind its own warning and access gate.
- Do not enter your Blooket password in this client. The page shows the same warning permanently. For normal play, use https://play.blooket.com.

This project is not affiliated with Blooket, X-Network, or Mercury Workshop.

## Deploying

The site is plain static files at the repository root, deployed from `main` / `/` by GitHub Pages. Commit and push; Pages rebuilds automatically. `.nojekyll` keeps Jekyll from processing the Scramjet bundles.

To change the available targets, edit the `SERVICES` map in `app.js` and the matching options in `index.html`. To change the relay, edit `config.js`. To change the access password, compute a new PBKDF2-SHA256 salt and hash and update the constants in `gate.js`; never commit the password itself.

## Third-party assets

`bootstrap-init.js`, `sw.js`, `scram/`, `controller/`, and `clients/` are built from the Scramjet packages via the static layout of [cappy-dev/scramjet-proxy](https://github.com/cappy-dev/scramjet-proxy). See `THIRD_PARTY_NOTICES.md` and `LICENSE-scramjet-proxy.txt`.
