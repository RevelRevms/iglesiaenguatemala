/* Hace posible instalar cada parroquia como una app con su nombre y su imagen, y que siempre abra la versión más reciente.
   No guarda páginas ni datos: entrega la ficha de la app que prepara js/instalar.js y, para las páginas, el código y los estilos, pregunta al
   sitio si cambiaron (si no, responde "sigue igual" y no se descargan). Lo demás, también los datos de Supabase, va directo a la red. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (u.pathname.endsWith('/manifest.webmanifest')) { e.respondWith(caches.open('parroquias-app').then((c) => c.match(r.url)).then((x) => x || fetch(r))); return }
  // GitHub deja que el navegador reutilice cada archivo 10 minutos sin preguntar: al subir cambios se mezclaban archivos viejos con nuevos
  if (r.method === 'GET' && u.origin === location.origin && !u.pathname.includes('/lib/') && (r.mode === 'navigate' || /\.(html|js|css)$/.test(u.pathname)))
    e.respondWith(fetch(new Request(r, { cache: 'no-cache' })).then(sinPlazo).catch(() => fetch(r)))
})
// Le quita el plazo de 10 minutos, para que la ventana abierta tampoco reutilice lo que tiene en memoria al pasar de una pantalla a otra
function sinPlazo(x) {
  if (!x.ok || x.redirected) return x
  const h = new Headers(x.headers); h.set('Cache-Control', 'no-cache')
  return new Response(x.body, { status: x.status, statusText: x.statusText, headers: h })
}
