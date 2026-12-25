// Instalar como app: cada parroquia queda con su propio nombre, imagen y dirección de inicio (index.html?p=ID).
// Con todas las parroquias a la vista se instala la general, que está en manifest.webmanifest.
import { h, $, icono, avisar, imagenDe } from './nucleo.js'
import { ventana, boton } from './componentes.js'

const ALMACEN = 'parroquias-app', CREMA = '#F5F1E8', CAFE = '#6B4423', base = location.origin + location.pathname.replace(/[^/]*$/, '')
const GENERAL = { nombre: 'Registros Parroquiales', corto: 'Registros Parroquiales', icono: 'images/app-192.png' }
const abierta = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true   // ya se está usando como app
const apple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let oferta = null, inst = null, invitar = false

// ---------- Ícono: la imagen centrada en un cuadro, sin deformarla ----------
const cargar = (src) => new Promise((ok, mal) => { const m = new Image(); m.onload = () => ok(m); m.onerror = mal; m.src = src })
function dibujar(m, lado, ocupa, fondo) {
  const c = document.createElement('canvas'); c.width = c.height = lado
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'
  if (fondo) { x.fillStyle = fondo; x.fillRect(0, 0, lado, lado) }
  const k = lado * ocupa / Math.max(m.width, m.height), w = m.width * k, a = m.height * k
  x.drawImage(m, (lado - w) / 2, (lado - a) / 2, w, a); return c.toDataURL('image/png')
}
// Una imagen clara no se vería sobre crema: va sobre café
function esClara(m) {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(m, 0, 0, 32, 32)
  const p = x.getImageData(0, 0, 32, 32).data; let t = 0, n = 0
  for (let k = 0; k < p.length; k += 4) if (p[k + 3] > 128) { t += 0.2126 * p[k] + 0.7152 * p[k + 1] + 0.0722 * p[k + 2]; n++ }
  return n > 0 && t / n > 215
}

// ---------- Ficha de la app (manifiesto). El navegador se la pide a sw.js, que la entrega desde este equipo ----------
const direccion = (id) => `${base}manifest.webmanifest?p=${id}&`
export async function fichaGuardada(id) {
  if (!window.caches || !await caches.has(ALMACEN)) return null
  const c = await caches.open(ALMACEN)
  for (const r of await c.keys()) if (r.url.startsWith(direccion(id))) return { url: r.url, ficha: await (await c.match(r)).json() }
  return null
}
async function crearFicha(p) {
  const propia = await imagenDe(p.id).catch(() => null), m = propia ? await cargar(propia).catch(() => null) : null
  const nombre = [p.nombre, p.municipio].filter(Boolean).join(', '), inicio = `${base}index.html?p=${p.id}`, fondo = m && esClara(m) ? CAFE : CREMA
  const icons = m ? [[dibujar(m, 192, 0.92), 192, 'any'], [dibujar(m, 512, 0.92), 512, 'any'], [dibujar(m, 512, 0.62, fondo), 512, 'maskable']] : [[`${base}images/app-192.png`, 192, 'any'], [`${base}images/app-512.png`, 512, 'any'], [`${base}images/app-completo-512.png`, 512, 'maskable']]
  const ficha = { id: inicio, name: nombre, short_name: p.nombre.replace(/^(cuasi ?)?parroquia (de )?(?!del )/i, '') || p.nombre, description: `Libros de bautismos, confirmaciones y matrimonios. ${nombre}`, lang: 'es', start_url: inicio, scope: base, display: 'standalone',
    background_color: CREMA, theme_color: CREMA, icons: icons.map(([src, l, purpose]) => ({ src, sizes: `${l}x${l}`, type: 'image/png', purpose })), imagen_propia: !!m, icono_apple: m ? dibujar(m, 180, 0.8, fondo) : 'images/app-180.png' }
  const txt = JSON.stringify(ficha); let v = 0
  for (let k = 0; k < txt.length; k++) v = (v * 31 + txt.charCodeAt(k)) >>> 0
  const url = direccion(p.id) + 'v=' + v.toString(36)
  if (window.caches) {
    const c = await caches.open(ALMACEN)
    for (const r of await c.keys()) if (r.url.startsWith(direccion(p.id)) && r.url !== url) await c.delete(r)
    await c.put(url, new Response(txt, { headers: { 'Content-Type': 'application/manifest+json' } }))
  }
  return { url, ficha }
}
function enlazar(rel, href) { let l = $(`link[rel="${rel}"]`); if (!l) { l = h('link', { rel }); document.head.append(l) } if (l.getAttribute('href') !== href) l.setAttribute('href', href) }
function meta(name, content) { let m = $(`meta[name="${name}"]`); if (!m) { m = h('meta', { name }); document.head.append(m) } m.content = content }

// p: parroquia de trabajo, o null con todas a la vista. En Inicio la ficha se renueva (por si cambió el nombre o la imagen) y se invita a instalar
export async function prepararApp(p, enInicio) {
  if (!('serviceWorker' in navigator) && !apple) return
  invitar = enInicio
  let url = 'manifest.webmanifest', apple180 = 'images/app-180.png'
  if (p) {
    const f = (enInicio ? null : await fichaGuardada(p.id).catch(() => null)) || await crearFicha(p)
    url = f.url; apple180 = f.ficha.icono_apple; inst = { nombre: f.ficha.name, corto: f.ficha.short_name, icono: f.ficha.icons[0].src }
  } else inst = GENERAL
  enlazar('apple-touch-icon', apple180); meta('apple-mobile-web-app-title', inst.corto); meta('apple-mobile-web-app-capable', 'yes'); meta('mobile-web-app-capable', 'yes'); pintar()
  if (!('serviceWorker' in navigator)) return
  try {
    await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((ok) => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 3000) })
    enlazar('manifest', url)
  } catch { /* sin https válido no se puede instalar; la página funciona igual */ }
}

// ---------- Invitación ----------
const puede = () => !!inst && !abierta() && (!!oferta || apple)
const LUEGO = 'instalar-parroquia-luego'
const luego = (guardar) => { try { if (guardar) localStorage.setItem(LUEGO, Date.now()); return Number(localStorage.getItem(LUEGO)) || 0 } catch { return 0 } }
function pintar() {
  document.documentElement.classList.toggle('instalable', puede())
  $('#instalar')?.remove()
  if (!invitar || !puede() || Date.now() - luego() < 30 * 864e5) return
  document.body.append(h('aside', { id: 'instalar', 'aria-label': 'Instalar la aplicación' }, h('img', { src: inst.icono, alt: '' }),
    h('div', {}, h('strong', {}, `Instala ${inst.corto}`), h('p', {}, 'Ábrelo como una app, con su propio ícono.'), h('div', { class: 'instalar-botones' },
      boton('Instalar', { ic: 'download', clase: 'chico', alPulsar: instalar }), boton('Ahora no', { clase: 'secundario chico', alPulsar: () => { luego(true); pintar() } })))))
}
export async function instalar() {
  if (!oferta) {
    if (!apple) return
    const w = ventana({ titulo: 'Instalar en iPhone o iPad', ic: 'download', ancho: 'chica', contenido: [h('ol', { class: 'pasos-instalar' }, h('li', {}, 'Toca ', h('strong', {}, 'Compartir'), ', el cuadro con una flecha hacia arriba.'), h('li', {}, 'Elige ', h('strong', {}, 'Agregar a inicio'), '.'), h('li', {}, 'Toca ', h('strong', {}, 'Agregar'), '.')), h('p', { class: 'campo-ayuda' }, 'Si no aparece, abre esta página en Safari.')], pie: boton('Entendido', { alPulsar: () => w.cerrar() }) })
    return
  }
  const o = oferta; oferta = null; await o.prompt()
  if ((await o.userChoice).outcome !== 'accepted') luego(true)
  pintar()
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); oferta = e; pintar() })
addEventListener('appinstalled', () => { oferta = null; pintar(); avisar('Listo. Ya puedes abrirlo desde su ícono.') })
