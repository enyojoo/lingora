/* Lingora service worker: keeps the app usable when the connection drops.
 * - Pages you open while signed in are saved, and shown again (marked offline) when the network fails.
 * - App code, fonts and images are saved the first time they load.
 * - Sign-in, invitation and auth pages are never saved. The saved pages are erased when you reach sign-in.
 */
const VERSION = "v2";
const PAGES = "lingora-pages-" + VERSION;
const ASSETS = "lingora-assets-" + VERSION;
const OFFLINE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(ASSETS).then((cache) => cache.addAll([OFFLINE, "/icon.svg", "/lingora-192.png"])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("lingora-") && n !== PAGES && n !== ASSETS).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-private") event.waitUntil(caches.delete(PAGES));
});

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") || /\.(?:png|svg|webp|jpg|jpeg|ico|woff2?)$/.test(url.pathname);
const savable = (url) => url.pathname === "/workspace" || url.pathname.startsWith("/workspace/");

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(page(event, request, url));
    return;
  }
  if (isAsset(url)) event.respondWith(asset(request));
});

async function page(event, request, url) {
  const key = url.pathname + url.search;
  try {
    // Always the live page first, streamed straight to the screen: nothing waits on saving a copy.
    const response = await fetch(request);
    if (response.ok && !response.redirected && savable(url)) {
      const copy = response.clone();
      event.waitUntil(caches.open(PAGES).then((cache) => cache.put(key, copy)).catch(() => {}));
    }
    return response;
  } catch {
    // Only when the network itself failed: the saved copy of this page, else the offline page.
    const cache = await caches.open(PAGES);
    return (await cache.match(key)) || (await caches.match(OFFLINE)) || Response.error();
  }
}

async function asset(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return Response.error();
  }
}
