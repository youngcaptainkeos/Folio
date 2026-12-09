"use strict";

const prefix = "folio-web:" + self.registration.scope + ":";
const name = prefix + "__CACHE_VERSION__";
const assets = new Set(__STATIC_FILES__.map(file => new URL(file, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll([...assets])));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data === "activate") void self.skipWaiting();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const inScope = url.href.startsWith(self.registration.scope);
  if (inScope && event.request.mode === "navigate") {
    event.respondWith(caches.open(name).then(cache =>
      cache.match(new URL("index.html", self.registration.scope)).then(response => response || fetch(event.request))));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(name).then(cache => cache.match(event.request).then(response => response || fetch(event.request))));
  }
});
