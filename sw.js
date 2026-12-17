/*
 * Service worker: lets the Voice Manual be installed like an app and open without signal.
 *
 * - The library, the list of manuals, each manual page and Manuel's code: always fetched
 *   fresh when there's a connection, so updates (and newly added manuals) show up straight
 *   away. The last copy is used when offline. A manual works offline once it has been opened.
 * - Pictures and the PDF: saved the first time they're viewed, then loaded from the phone.
 * - The page's fonts and doc-portal scripts: loaded from the phone, refreshed in the background.
 * - Questions to the AI (/api/ and Google's AI service) are never saved.
 *
 * You don't need to change anything here when the manual changes. To force every phone to
 * throw away its saved copy, change VERSION.
 */
const VERSION = "v2";
const CACHE = `voice-manual-${VERSION}`;
const CORE = [
  "./",
  "index.html",
  "library/library.js",
  "library/library.css",
  "manuals/manuals.json",
  "manuel/manuel.js",
  "pwa.js",
  "manifest.webmanifest",
  "app-icons/icon-192.png",
  "app-icons/icon-512.png",
  "app-icons/apple-touch-icon.png",
];
// Other sites the manual page needs to look right (fonts and the doc-portal scripts).
const SAVED_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "learningmedia0.motorolasolutions.com"];
const NETWORK_WAIT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("voice-manual-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.includes("/api/")) return;
    if (req.mode === "navigate" || /\.(html|js|json|webmanifest)$/.test(url.pathname)) {
      event.respondWith(networkFirst(req));
    } else {
      event.respondWith(cacheFirst(req));
    }
    return;
  }
  if (SAVED_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(event, req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  // Don't keep a technician waiting on a weak signal: after a few seconds, use the saved copy.
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS));
  try {
    const res = await Promise.race([fresh, timeout]);
    if (res) return res;
  } catch (_) { /* offline: fall through to the saved copy */ }
  // A manual that was never opened can't be shown offline: fall back to the library page.
  const saved = (await cache.match(req, { ignoreSearch: true })) ||
    (req.mode === "navigate" ? await cache.match("index.html") : undefined);
  return saved || fresh;
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  });
  if (saved) {
    event.waitUntil(fresh.catch(() => {}));
    return saved;
  }
  return fresh;
}
