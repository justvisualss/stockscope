// TickrScan service worker: app shell cache-first, data network-first (works offline with last data)
const V = "ts-v5";
const SHELL = ["./", "index.html", "screener.html", "map.html", "watchlist.html", "portfolio.html", "assets/style.css", "assets/common.js", "assets/filters.js", "assets/quote.js", "assets/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const net = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); } return r; });
  if (u.pathname.includes("/data/") || e.request.mode === "navigate") e.respondWith(net.catch(() => caches.match(e.request)));
  else e.respondWith(caches.match(e.request).then((m) => m || net));
});
