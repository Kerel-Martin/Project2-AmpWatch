// AmpWatch service worker. R9 (A26-A28): the app must open with no connection,
// because the people who pay for a generator are the people whose power and
// internet are unreliable.
//
// A28/A19: the precache list below is the whole of what is ever stored, and
// every entry is one of our own files. Nothing from another site is fetched or
// cached, ever. Cross-origin and non-GET requests are passed straight through
// and never touched.
'use strict';

// Bump this whenever a precached file changes. `activate` deletes every other
// cache, so old bytes are never left behind.
var CACHE = 'ampwatch-v1';

var PRECACHE = [
  './',
  'index.html',
  'css/style.css',
  'js/logic.js',
  'js/app.js',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(PRECACHE);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        return name === CACHE ? null : caches.delete(name);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// Network first, cache as the fallback. Cache first would be faster, but it
// would also mean a stale copy could survive an edit and quietly break the
// browser check. Online, every load gets what is really on the server;
// offline, the cache answers and A26 holds.
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  // A28: never touch, never store, anything that is not ours.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(function (response) {
      if (response && response.ok && response.type === 'basic') {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (hit) {
        if (hit) return hit;
        // A navigation with nothing cached for that exact URL still gets the app.
        if (request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
