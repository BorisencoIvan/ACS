/* global self, caches, shell */

const prefix = 'acs-shell-'
const cacheName = prefix + shell.version
const files = new Set(shell.files)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell.files)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  }))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || request.method !== 'GET') return

  const file = request.mode === 'navigate' && url.pathname === '/' ? '/index.html' : url.pathname
  if (files.has(file)) {
    event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(file)) || fetch(request)))
  }
})
