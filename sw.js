const CACHE = "frequency-shell-v16";
const ASSETS = ["./", "./index.html", "./styles.css?v=5", "./festival-theme.css?v=1", "./festival-journey.jpg", "./crypto.js?v=1", "./voice.js?v=1", "./app.js?v=12", "./presence.js?v=1", "./app-shell.css?v=3", "./shell.js?v=2", "./frequency-config.js?v=3", "./manifest.webmanifest", "./frequency-icon.svg", "./install.js?v=1", "./access.js?v=4", "./owner-security-client.mjs", "./frequency-192.png", "./frequency-512.png", "./frequency-apple-180.png"];
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("frequency-shell-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const known = ASSETS.some(asset => new URL(asset, self.registration.scope).pathname === url.pathname);
  if (!known && event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(async () => {
    const hit = await caches.match(event.request);
    if (hit) return hit;
    if (event.request.mode === "navigate") return caches.match("./index.html");
    return Response.error();
  }));
});

