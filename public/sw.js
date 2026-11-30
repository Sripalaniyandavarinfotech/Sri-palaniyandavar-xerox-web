// Service worker: lets the installed app open quickly and keeps pages a
// customer has already visited (like a document checklist) working offline.
//
// Pages: try the network first so customers always get the latest; if offline,
// show the saved copy. Files (scripts, styles, images, fonts): show the saved
// copy at once and refresh it in the background.
//
// Share from WhatsApp (or any app): when the installed app is picked in the
// phone's Share menu, Android sends the files here (POST /print/share, set up
// in manifest.webmanifest → share_target). They're kept on the phone in the
// "shared-files" store and /print?shared=1 picks them up. Nothing is uploaded
// until the customer presses Send.
// Bump VERSION to throw away everything saved by older versions.
const VERSION = "v2";
const PAGES = `pages-${VERSION}`;
const FILES = `files-${VERSION}`;
const SHARED = "shared-files";
const START = ["/", "/needed"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(START)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![PAGES, FILES, SHARED].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const SAVE_FROM = [self.location.origin, "https://fonts.googleapis.com", "https://fonts.gstatic.com"];

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === "POST" && url.origin === self.location.origin && url.pathname === "/print/share") {
    event.respondWith((async () => {
      const form = await request.formData();
      const files = form.getAll("files").filter((f) => f && typeof f !== "string");
      const cache = await caches.open(SHARED);
      for (const old of await cache.keys()) await cache.delete(old);
      await Promise.all(files.slice(0, 20).map((f, i) => cache.put(`/shared-file/${i}`, new Response(f, {
        headers: { "content-type": f.type || "application/octet-stream", "x-file-name": encodeURIComponent(f.name || `file-${i + 1}`) },
      }))));
      return Response.redirect("/print?shared=1", 303);
    })());
    return;
  }
  if (request.method !== "GET") return; // form sends etc. go straight through
  if (!SAVE_FROM.includes(url.origin)) return; // maps, WhatsApp, FormSubmit: never saved

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) caches.open(PAGES).then((c) => c.put(request, res.clone()));
          return res;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match("/")))
    );
    return;
  }

  event.respondWith(
    caches.open(FILES).then(async (cache) => {
      const saved = await cache.match(request);
      const fresh = fetch(request)
        .then((res) => {
          if (res.ok || res.type === "opaque") cache.put(request, res.clone());
          return res;
        })
        .catch(() => saved);
      return saved || fresh;
    })
  );
});
