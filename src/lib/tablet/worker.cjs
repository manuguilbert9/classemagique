// Ce texte est partagé par la route de production et le navigateur de test.
module.exports = String.raw`'use strict';
// Inscription limitée à /tablette. Pictogrammes du corpus, page publique et
// ressources immuables de sa compilation. Jamais de formulaire, de réponse
// d'API, de requête RSC, de messagerie, de devoir ou de requête POST en cache.
const CACHE = 'classemagique.tablette.public.v1';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('RSC') || request.headers.has('Next-Action')) return;
  const url = new URL(request.url);
  if (url.origin === 'https://static.arasaac.org' && request.destination === 'image' &&
      !url.search && /^\/pictograms\/(\d+)\/\1_(300|500)\.png$/.test(url.pathname)) {
    event.respondWith((async () => {
      const small = url.href.replace('_500.png','_300.png');
      const cached = await caches.match(small, {cacheName:'classemagique.tablette.pictos.v1'});
      if (cached) return cached;
      return fetch(request);
    })());
    return;
  }
  if (url.origin !== self.location.origin || url.search) return;
  const shell = request.mode === 'navigate' && url.pathname === '/tablette';
  const asset = url.pathname.startsWith('/_next/static/');
  if (!shell && !asset) return;
  event.respondWith((async () => {
    try {
      const cache = await caches.open(CACHE);
      const response = await cache.match(url.pathname, {ignoreVary:true});
      if (response) return response;
    } catch { /* Stockage non disponible, accès direct au site. */ }
    return fetch(request);
  })());
});
`;
