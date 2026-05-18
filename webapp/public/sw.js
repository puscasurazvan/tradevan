/* Service worker for the Polymarket Paper Desk PWA.
   Caches the app shell so it installs and loads fast.
   /api/* is always fetched live — market data must never be stale. */
const CACHE = 'paper-desk-v1'
const SHELL = ['/', '/index.html', '/icon.svg', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {}))
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Live data: always go to the network, never cache.
  if (url.pathname.startsWith('/api/')) return

  // App shell + assets: serve from cache, refresh in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const fromNetwork = fetch(request)
        .then((resp) => {
          if (resp && resp.ok && url.origin === self.location.origin) {
            const copy = resp.clone()
            caches.open(CACHE).then((c) => c.put(request, copy))
          }
          return resp
        })
        .catch(() => cached)
      return cached || fromNetwork
    })
  )
})
