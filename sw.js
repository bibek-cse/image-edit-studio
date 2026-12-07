// ---------------------------------------------------------------------------
// Service worker
//  - network-first for the site's own files: always fresh when online (no more
//    stale pages after a push), still works offline from the cache
//  - cache-first for versioned CDN libraries (JSZip) so batch ZIP works offline
//  - receives images shared from other apps (Android / ChromeOS share sheet)
// ---------------------------------------------------------------------------
const VERSION = "v3";
const CORE = `core-${VERSION}`;
const LIBS = `libs-${VERSION}`;
const INBOX = "share-inbox";
const CORE_FILES = [
  "./", "index.html", "studio.js", "studio.css", "style.css", "common.js",
  "ai.html", "app.js", "engine.js", "models.js", "config.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "assets/sigbox-blank.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(CORE_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![CORE, LIBS, INBOX].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);

  // Images shared from other apps arrive as a POST to ./share-target
  if (req.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/share-target")) {
    e.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") return;

  if (url.origin === location.origin) {
    e.respondWith((async () => {
      try {
        // "no-cache": always ask the server, so a new version is used right after it is published
        const res = await fetch(req, { cache: "no-cache" });
        if (res.ok && res.type === "basic") (await caches.open(CORE)).put(req, res.clone());
        return res;
      } catch {
        const hit = await caches.match(req, { ignoreSearch: true });
        return hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error());
      }
    })());
    return;
  }
  // pinned-version libraries from jsDelivr: cache-first
  if (url.hostname === "cdn.jsdelivr.net" && /@\d+\.\d+\.\d+/.test(url.pathname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(LIBS)).put(req, res.clone());
      return res;
    })());
  }
});

async function receiveShare(req) {
  try {
    const form = await req.formData();
    const files = form.getAll("images").filter((f) => f && typeof f === "object" && f.size);
    const inbox = await caches.open(INBOX);
    let i = 0;
    for (const f of files) {
      await inbox.put(`shared/${Date.now()}_${i++}`, new Response(f, {
        headers: { "Content-Type": f.type || "image/png", "X-File-Name": encodeURIComponent(f.name || `shared_${i}.png`) },
      }));
    }
  } catch (err) { /* fall through: open the editor anyway */ }
  return Response.redirect("./?shared=1", 303);
}
