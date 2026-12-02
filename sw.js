// v3: normalize frame prefixes against the registration scope so the same
// controller works at the domain root and under a GitHub Pages project path.
importScripts("./controller/controller.sw.js?v=3");
addEventListener("fetch", (e) => {
  if ($scramjetController.shouldRoute(e)) {
    e.respondWith($scramjetController.route(e));
  }
});
