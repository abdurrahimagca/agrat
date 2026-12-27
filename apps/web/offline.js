// The build supplies only the static app shell. API responses never enter this cache.
const cacheName = 'agrat-shell-' + BUILD
// These have their version in the path, and stay when only the app changes.
const engines = 'agrat-engines-' + LATER[0]?.split('/')[2]
self.addEventListener('install', event => {
  // The HTTP cache may still hold the previous build's index.html.
  const requests = ASSETS.map(path => new Request(path, { cache: 'reload' }))
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('agrat-') && key !== cacheName && key !== engines) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const page = request.mode === 'navigate' && /^\/(files\/|settings(?:\/|$)|sign-in$|sign-up$|recover$|$)/.test(url.pathname)
  const path = page ? '/index.html' : url.pathname
  // Large, and most people never need them. They work offline after the first time.
  if (LATER.includes(path)) return event.respondWith(caches.open(engines).then(async cache => {
    const known = await cache.match(path)
    if (known) return known
    const response = await fetch(request)
    if (response.ok) event.waitUntil(cache.put(path, response.clone()).catch(() => {}))
    return response
  }))
  if (!ASSETS.includes(path)) return
  event.respondWith(caches.open(cacheName).then(async cache => await cache.match(path) ?? fetch(request)))
})
