// Minimal service worker so SkinRecipe can be installed to the home screen.
// It deliberately caches nothing: scans, payments and recipes need the
// network, and a stale cache would serve old app code after a deploy.

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>SkinRecipe</title><body style="font-family:system-ui;background:#F7F1E7;color:#211A14;padding:32px"><h1>You are offline</h1><p>SkinRecipe needs the internet for scans and recipes. Reconnect and try again.</p></body>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        ),
    ),
  )
})
