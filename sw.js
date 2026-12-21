// AmpWatch service worker. R9 (A26-A28): the app must open with no connection,
// because the people who pay for a generator are the people whose power and
// internet are unreliable.
//
// A28/A19: everything stored here is one of our own files. The list below is
// what is cached up front; the fetch handler also refreshes same-origin files
// as they are served, so the cache can hold same-origin URLs that are not in
// the list (index.html?x=1, say). It can never hold anything from another
// site: cross-origin and non-GET requests are passed straight through,
// untouched and unstored.
'use strict';

// Bump this whenever a precached file changes: `activate` then deletes the old
// cache outright. Day to day the network-first handler is what keeps a
// returning user current, because every online load overwrites its entry. The
// bump matters for the install path, where `addAll` re-fetches through the
// HTTP cache (GitHub Pages sends max-age=600) and could otherwise re-precache
// a just-changed file stale.
var CACHE = 'ampwatch-v5';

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
  'fonts/inter-latin.woff2',
  'fonts/space-grotesk-latin.woff2',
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
      // Not response.redirected: returning a redirected response from
      // respondWith throws for a navigation, and caching one is no use.
      if (response && response.ok && response.type === 'basic' && !response.redirected) {
        var copy = response.clone();
        // waitUntil so the worker is not killed mid-write, and a catch so a
        // full quota can never surface as an unhandled rejection (the browser
        // check fails the run on any console error).
        event.waitUntil(
          caches.open(CACHE)
            .then(function (cache) { return cache.put(request, copy); })
            .catch(function () {})
        );
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (hit) {
        if (hit) return hit;
        // A navigation with nothing cached for that exact URL still gets the
        // app, if the app itself is cached.
        if (request.mode === 'navigate') return caches.match('./index.html');
        return undefined;
      }).then(function (hit) {
        // caches.match resolves with undefined on a miss, and respondWith
        // throws on a non-Response. That would replace the app with the
        // browser's error page AND log an error, in exactly the offline case
        // A26 exists to cover.
        return hit || Response.error();
      });
    })
  );
});
