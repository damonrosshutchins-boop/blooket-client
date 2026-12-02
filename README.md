# Blooket via X-Client

A single static page that embeds [X-Client for Blooket](https://clients.x-network.lol/blooket) in a full-viewport frame, below a compact header and warning bar.

**Live site:** https://damonrosshutchins-boop.github.io/blooket-client/

## What it is

`index.html` is the whole site. It loads the X-Client page in an iframe and includes an "Open in new tab" fallback in the header. Hosting is plain GitHub Pages (branch `main`, folder `/`), so there is no build step and no worker or server component. The page title and header identify it as a third-party wrapper rather than official Blooket.

## Security note

X-Client is a third-party Blooket cheat client. It does not load Blooket directly: it serves a reverse-proxied copy under `clients-blooket.x-network.lol`, including the real Blooket login page at:

```text
https://clients-blooket.x-network.lol/_b/id.blooket.com/login
```

That means a Blooket username and password typed inside this client are sent through X-Network's servers, not straight to Blooket. Treat the login form as untrusted. The page carries a visible warning for this reason. If you only need the play/join screen, use the official https://play.blooket.com instead.

X-Client is not affiliated with Blooket, and this wrapper is not affiliated with either project.

## Editing

Replace the `src` on the `<iframe>` in `index.html` to point at another URL, commit, and push to `main`. GitHub Pages redeploys automatically.
