/* Hace posible instalar cada parroquia como una app con su nombre y su imagen.
   No guarda páginas ni datos: solo entrega la ficha de la app que prepara js/instalar.js; todo lo demás va directo a la red. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).pathname.endsWith('/manifest.webmanifest')) e.respondWith(caches.open('parroquias-app').then((c) => c.match(e.request.url)).then((r) => r || fetch(e.request)))
})
