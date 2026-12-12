// Offline support for Scorecard.
//
// App files are "internet first": with a connection you always get the newest
// version (and the saved copy is refreshed); with no connection, or if the
// network takes longer than 3 seconds, the copy saved on the phone is used.
// Fonts rarely change, so they come from the saved copy first.
//
// Bump VERSION when releasing a change: the phone then deletes the old copy,
// and anyone with the app open gets an "Update available" popup.
const VERSION = "v3";
const CACHE = "scorecard-" + VERSION;
const APP_FILES = [
  "./",
  "index.html",
  "manifest.json",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];
const SLOW_MS = 3000;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(APP_FILES.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("scorecard-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) e.respondWith(internetFirst(e));
  else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") e.respondWith(savedFirst(req));
});

async function internetFirst(e) {
  const req = e.request;
  const cache = await caches.open(CACHE);
  // "no-cache" asks the server whether the file changed instead of trusting
  // the browser's own short-term cache, so a new release shows up right away.
  const net = fetch(req, { cache: "no-cache" }).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {})); // let the refresh finish even if we answered from the saved copy
  try {
    return await Promise.race([net, new Promise((_, fail) => setTimeout(fail, SLOW_MS))]);
  } catch {
    const saved = (await cache.match(req, { ignoreSearch: true })) ||
      (req.mode === "navigate" ? await cache.match("index.html") : undefined);
    return saved || net; // nothing saved yet: keep waiting for the network
  }
}

async function savedFirst(req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}
