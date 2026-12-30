// Conexión, sesión, permisos, encabezado y utilidades que comparten todas las pantallas
import { SUPABASE_URL, SUPABASE_LLAVE, DOMINIO, MINUTOS_INACTIVIDAD } from './config.js'

// Dentro de otra página no se abre: quien la escondiera debajo de un engaño lograría clics que el usuario no quiso dar.
// En el propio equipo sí, por la vista previa del editor
if (window.top !== window.self && !/^(localhost$|127\.|10\.|192\.168\.)/.test(location.hostname)) {
  document.body.replaceChildren(h('main', { class: 'show' }, h('div', { class: 'content-wrapper' }, h('div', { class: 'content-section centrado' }, h('h2', {}, 'Ábrelo en su propia ventana'),
    h('p', {}, 'Por seguridad, este sistema no funciona dentro de otra página.'), h('p', {}, h('a', { class: 'btn submit-btn', href: location.href, target: '_blank', rel: 'noopener' }, 'Abrir el sistema'))))))
  throw new Error('No se abre dentro de otra página')
}

export const configurado = /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_LLAVE.length > 20
// La sesión vive en la pestaña: al cerrarla se cierra (útil en computadoras compartidas)
export const db = configurado
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_LLAVE, { auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  : null

// ---------- Crear elementos (nunca se inserta texto como HTML) ----------
export function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta)
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === null || v === undefined || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'class') e.className = v
    else if (k === 'data') Object.assign(e.dataset, v)
    else if (k in e && !['list', 'form', 'role'].includes(k)) e[k] = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  for (const hijo of hijos.flat(Infinity)) if (hijo !== null && hijo !== undefined && hijo !== false) e.append(hijo)
  return e
}
export const icono = (n) => h('i', { class: `${/^(facebook|instagram|x-twitter|youtube|tiktok)/.test(n) ? 'fab' : 'fas'} fa-${n}`, 'aria-hidden': 'true' })
export const $ = (s, r = document) => r.querySelector(s)

// ---------- Fechas (siempre como texto AAAA-MM-DD, sin corrimientos de día) ----------
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const fecha = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—' }
export const fechaLarga = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${+m[3]} de ${MESES[+m[2] - 1]} de ${m[1]}` : '' }
export const fechaHora = (s) => s ? new Date(s).toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' }) : 'Nunca'
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function edadEn(nac, ref) {
  if (!nac || !ref) return '—'
  const [a, b, c] = nac.split('-').map(Number), [x, y, z] = ref.split('-').map(Number)
  const anios = x - a - (y < b || (y === b && z < c) ? 1 : 0)
  if (anios < 0) return '—'
  if (anios > 0) return `${anios} año${anios === 1 ? '' : 's'}`
  const dias = Math.round((Date.UTC(x, y - 1, z) - Date.UTC(a, b - 1, c)) / 864e5)
  return dias < 60 ? `${dias} día${dias === 1 ? '' : 's'}` : `${Math.floor(dias / 30.4)} meses`
}
export const sinTildes = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export const CARGOS_CLERO = { presbitero: 'Presbítero', parroco: 'Párroco', vicario: 'Vicario', vicario_parroquial: 'Vicario Parroquial', coadjutor: 'Coadjutor', monsenor: 'Monseñor', obispo: 'Obispo',
  obispo_auxiliar: 'Obispo Auxiliar', arzobispo: 'Arzobispo', cardenal: 'Cardenal', diacono: 'Diácono', diacono_permanente: 'Diácono Permanente' }
export const REGIMEN = { no_indican: 'No indican', comunidad_bienes: 'Comunidad de bienes', separacion_bienes: 'Separación de bienes', comunidad_absoluta: 'Comunidad absoluta', otro: 'Otro' }

// ---------- Errores en palabras claras ----------
const CAMPOS = { nombres: 'nombres', apellidos: 'apellidos', sexo: 'sexo', nombre: 'nombre', cargo: 'cargo', libro_numero: 'libro', folio_numero: 'folio', partida_numero: 'partida', celebrante_id: 'celebrante', parroco_cargo_id: 'párroco que firma',
  parroquia_id: 'parroquia', testigo1_id: 'testigo 1', testigo2_id: 'testigo 2', fecha_bautismo: 'fecha', fecha_confirmacion: 'fecha', fecha_boda: 'fecha', nombre_completo: 'nombre completo', diocesis_id: 'diócesis', email: 'correo', telefono: 'teléfono', sitio_web: 'sitio web', imagen: 'imagen', imagen_constancia: 'imagen para constancias' }
export class Fallo extends Error {}
export function traducir(e) {
  const m = e?.message || String(e)
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo; lo que escribiste sigue aquí.'
  if (e?.code === '23505') return /_partida/.test(m) ? 'Ya existe un registro con ese libro, folio y partida en esta parroquia.' : 'Ese registro ya existe.'
  if (e?.code === '23503') return 'No se puede eliminar: está en uso en otros registros (sacramentos, fichas, parroquias…).'
  if (e?.code === '23502') { const c = /column "(\w+)"/.exec(m)?.[1]; return `Falta un dato obligatorio: ${CAMPOS[c] || c || 'revisa el formulario'}.` }
  if (e?.code === '23514') { const c = /constraint "\w+?_((?:sitio_web|email|telefono|imagen_constancia|imagen|[a-z]+))_check/.exec(m)?.[1]; return `Hay un dato con formato no válido${c ? `: ${CAMPOS[c] || c.replace(/_/g, ' ')}` : ''}.` }
  if (e?.code === '42501' && /row-level|permission denied/.test(m)) return 'No tienes permiso para hacer esto en esa parroquia.'
  if (/JWT|expired/i.test(m)) return 'Tu sesión venció. Entra de nuevo.'
  if (e?.code === '57014') return 'La consulta tardó demasiado. Usa los filtros para acotarla.'
  return m
}
// Ejecuta una consulta y devuelve los datos, o lanza un error ya traducido
export async function pedir(consulta) {
  let r
  try { r = await consulta } catch (e) { throw new Fallo(traducir(e)) }
  if (r.error) { if (r.error.code === 'PGRST301' || r.status === 401) salir('vencida'); throw Object.assign(new Fallo(traducir(r.error)), { codigo: r.error.code }) }
  return r.count === null || r.count === undefined ? r.data : { filas: r.data, total: r.count }
}

// ---------- Sesión ----------
export let yo = null
export const puede = (permiso, parroquia) => !!yo && (yo.puede[permiso] || []).includes(Number(parroquia))
export const puedeAlguna = (permiso) => !!yo && (yo.puede[permiso] || []).length > 0
// Nombres para elegir: si dos parroquias se llaman igual se agrega el municipio; vicarías y decanatos llevan su diócesis cuando hay varias
export const opcionesParroquia = (lista) => lista.map((p) => [p.id, p.municipio && lista.some((q) => q !== p && q.nombre === p.nombre) ? `${p.nombre} · ${p.municipio}` : p.nombre])
export const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })
export const diocesisCorta = (nombre) => (nombre || '').replace(/^(Arquidiócesis|Diócesis|Prelatura|Vicariato Apostólico) de (la )?/i, '')
export const conDiocesis = (lista, diocesis) => lista.map((x) => ({ ...x, nombre: diocesis.length > 1 ? `${x.nombre} · ${diocesisCorta(diocesis.find((d) => d.id === x.diocesis_id)?.nombre)}` : x.nombre })).sort(porNombre)
// Parroquia de trabajo: con cuál se está trabajando ahora. null = todas. Solo cambia lo que se propone y se muestra; los permisos no dependen de ella.
let trabajo = null
const claveTrabajo = () => `parroquia-de-trabajo:${yo.id}`
const suya = () => { const c = yo.cargos.find((x) => x.parroquia_id); return c ? yo.parroquias.find((p) => p.id === c.parroquia_id) || null : null }
export const parroquiasDeTrabajo = () => yo.parroquias.filter((p) => p.activo || p === suya())
export const puedeCambiarTrabajo = () => parroquiasDeTrabajo().length > (suya() ? 1 : 0)
export const parroquiaDeTrabajo = () => trabajo
function leerTrabajo() {
  // Primero lo elegido en esta ventana; luego la parroquia de la app instalada; luego lo último que se usó en este equipo.
  // Así dos parroquias abiertas en dos ventanas no se cambian una a la otra
  const guardado = []
  try { guardado.push(sessionStorage.getItem(claveTrabajo()), sessionStorage.getItem('app'), localStorage.getItem(claveTrabajo())) } catch { /* sin almacenamiento: se usa la suya */ }
  for (const g of guardado) {
    if (g === 'todas' && puedeCambiarTrabajo()) { trabajo = null; return }
    if ((trabajo = parroquiasDeTrabajo().find((p) => String(p.id) === g) || null)) return
  }
  trabajo = suya()
}
export function trabajarEn(id) { try { for (const a of [sessionStorage, localStorage]) a.setItem(claveTrabajo(), id ?? 'todas') } catch { /* sin almacenamiento no se recuerda */ } location.reload() }
// Imagen de una parroquia. Se pide una sola vez por página
const imagenes = {}
export const imagenDe = (id) => imagenes[id] ??= pedir(db.from('parroquias').select('imagen').eq('id', id).single()).then((x) => x.imagen)
// ¿Puede hacer esto en la parroquia de trabajo? Con todas a la vista, basta que pueda en alguna
export const puedeAqui = (permiso) => trabajo ? puede(permiso, trabajo.id) : puedeAlguna(permiso)
export const misParroquias = (permiso) => yo.parroquias.filter((p) => p.activo && yo.puede[permiso].includes(p.id))
export const vacio = (v) => v === null || v === undefined || v === ''

export async function entrar(usuario, clave) {
  const u = sinTildes(usuario)
  const { error } = await db.auth.signInWithPassword({ email: u.includes('@') ? u : `${u}@${DOMINIO}`, password: clave })
  if (error) {
    if (/fetch|network/i.test(error.message)) throw new Fallo(traducir(error))
    if (error.status === 429) throw new Fallo('Demasiados intentos. Espera unos minutos.')
    throw new Fallo('Usuario o contraseña incorrectos.')
  }
  yo = await pedir(db.rpc('mi_sesion'))
  if (!yo) { await db.auth.signOut({ scope: 'local' }); throw new Fallo('Tu usuario está inactivo. Habla con el administrador.') }
  await db.rpc('registrar_acceso', { p_accion: 'LOGIN' })
  return yo
}
let saliendo = false
export async function salir(motivo) {
  if (saliendo) return
  saliendo = true
  try { if (!motivo || motivo === 'inactividad') await db.rpc('registrar_acceso', { p_accion: 'LOGOUT' }); await db.auth.signOut({ scope: 'local' }) } catch { /* sin red: igual se limpia */ }
  const entrada = direccionEntrada(motivo)
  sessionStorage.clear()
  location.replace(entrada)
}
// La app instalada de una parroquia vuelve a su propia entrada
function direccionEntrada(motivo) {
  let app = null
  try { app = sessionStorage.getItem('app') } catch { /* sin almacenamiento */ }
  const q = [app ? `p=${encodeURIComponent(app)}` : '', motivo || ''].filter(Boolean).join('&')
  return 'index.html' + (q ? `?${q}` : '')
}
function vigilarInactividad() {
  let ultimo = Date.now()
  for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { ultimo = Date.now() }, { passive: true, capture: true })
  setInterval(() => { if (Date.now() - ultimo > MINUTOS_INACTIVIDAD * 6e4) salir('inactividad') }, 15000)
}

// ---------- Avisos ----------
let caja
export function avisar(texto, tipo = 'exito') {
  if (!caja) { caja = h('div', { class: 'avisos', popover: 'manual', role: 'status', 'aria-live': 'polite' }); document.body.append(caja) }
  const a = h('div', { class: `aviso ${tipo}` }, icono(tipo === 'exito' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'), h('span', {}, texto),
    h('button', { type: 'button', class: 'aviso-cerrar', 'aria-label': 'Cerrar aviso', onclick: () => quitar() }, '×'))
  const quitar = () => { a.remove(); if (!caja.children.length) caja.hidePopover?.() }
  caja.append(a)
  try { caja.hidePopover(); } catch { /* aún no estaba abierto */ }
  try { caja.showPopover() } catch { /* navegador antiguo: se ve igual */ }
  setTimeout(quitar, tipo === 'error' ? 9000 : 4500)
}

// ---------- Encabezado, menú y pie (los mismos de la Web SADP) ----------
const SECCIONES = [
  ['dashboard.html', 'home', 'Inicio', () => true], ['feligreses.html', 'users', 'Feligreses', () => true], ['bautismos.html', 'water', 'Bautismos', () => true],
  ['confirmaciones.html', 'dove', 'Confirmaciones', () => true], ['bodas.html', 'ring', 'Matrimonios', () => true], ['reportes.html', 'chart-bar', 'Reportes', () => true],
  ['clerigos.html', 'user-tie', 'Clérigos', () => true], ['parroquias.html', 'church', 'Parroquias', () => true], ['diocesis.html', 'sitemap', 'Diócesis y decanatos', () => true],
  ['usuarios.html', 'users-cog', 'Usuarios', () => puedeAlguna('usuarios')], ['auditoria.html', 'clipboard-list', 'Auditoría', () => yo.es_superadmin || puedeAlguna('auditoria')], ['cuenta.html', 'user-circle', 'Mi cuenta', () => true],
]
export const tituloSistema = () => trabajo?.nombre || yo.cargos.find((c) => !c.parroquia_id)?.lugar || (yo.cargos.length ? 'Mis parroquias' : 'Iglesia Católica en Guatemala')
export const cargoTexto = () => yo.es_superadmin ? 'Superadministrador' : yo.cargos.map((c) => c.nombre.split(' / ')[0] + (yo.cargos.length > 1 ? ` · ${c.lugar}` : '')).join(' — ')

function encabezado(actual) {
  const visibles = SECCIONES.filter((s) => s[3]())
  const enlace = ([url, ic, texto]) => h('a', { href: url, class: 'nav-link' + (url === actual ? ' active' : ''), 'aria-current': url === actual ? 'page' : null }, icono(ic), ' ', texto)
  const boton = h('button', { class: 'menu-toggle', id: 'menuToggle', type: 'button', 'aria-label': 'Abrir menú', 'aria-expanded': 'false', 'aria-controls': 'navMenu' }, h('span'), h('span'), h('span'))
  const nav = h('nav', { class: 'nav-menu', id: 'navMenu', 'aria-label': 'Menú principal' },
    h('div', { class: 'menu-usuario' }, h('strong', {}, yo.nombre), h('span', {}, cargoTexto())),
    h('ul', { class: 'nav-list' }, visibles.map((s) => h('li', {}, enlace(s))), h('li', { class: 'solo-instalable' }, h('button', { type: 'button', class: 'nav-link', onclick: () => { menu(false); import('./instalar.js').then((m) => m.instalar()) } }, icono('download'), ' Instalar como app')), h('li', {}, h('button', { type: 'button', class: 'nav-link', onclick: () => salir() }, icono('sign-out-alt'), ' Salir'))))
  const fondo = h('div', { class: 'menu-overlay' })
  const abierto = () => nav.classList.contains('active')
  const menu = (abrir, foco = true) => {
    if (abrir === abierto()) return
    for (const e of [boton, nav, fondo]) e.classList.toggle('active', abrir)
    boton.setAttribute('aria-expanded', abrir); boton.setAttribute('aria-label', abrir ? 'Cerrar menú' : 'Abrir menú')
    if (!abrir && foco) boton.focus({ preventScroll: true })
  }
  boton.addEventListener('click', () => menu(!abierto())); fondo.addEventListener('click', () => menu(false))
  document.addEventListener('keydown', (e) => {
    if (!abierto()) return
    if (e.key === 'Escape') menu(false)
    if (e.key === 'Tab') { const f = [boton, ...[...nav.querySelectorAll('a,button')].filter((x) => x.offsetParent)], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus() }
  })
  const donde = trabajo ? trabajo.municipio || 'Parroquia de trabajo' : 'Todas las parroquias'
  const cambiar = puedeCambiarTrabajo() ? h('button', { type: 'button', class: 'cambiar-parroquia', 'aria-haspopup': 'dialog', 'aria-label': `Trabajas en: ${trabajo ? tituloSistema() : 'todas las parroquias'}. Cambiar de parroquia`, onclick: () => import('./trabajo.js').then((m) => m.elegirParroquia()) }, icono(trabajo ? 'map-marker-alt' : 'layer-group'), h('span', {}, donde), h('strong', {}, 'Cambiar'), icono('chevron-down')) : null
  return [h('header', {}, h('div', { class: 'header-content' }, h('div', { class: 'marca' }, h('a', { href: 'dashboard.html', class: 'logo' }, icono('church'), h('span', {}, tituloSistema())), cambiar), boton, nav)), fondo]
}
function pie() {
  const p = trabajo, redes = Object.entries(p?.redes || {}).filter(([, v]) => /^https:\/\//.test(v))
  const IC = { facebook: 'facebook-f', instagram: 'instagram', x: 'x-twitter', youtube: 'youtube', tiktok: 'tiktok' }
  const fuera = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener' }, texto)
  return h('footer', { class: 'show' },
    redes.length ? h('div', { class: 'social-links' }, redes.map(([k, v]) => IC[k] && h('a', { href: v, target: '_blank', rel: 'noopener', class: 'social-icon', title: k, 'aria-label': k }, icono(IC[k])))) : null,
    h('div', { class: 'footer-content' },
      h('div', { class: 'footer-section' }, h('h3', {}, 'Libros'), h('a', { href: 'bautismos.html' }, 'Bautismos'), h('a', { href: 'confirmaciones.html' }, 'Confirmaciones'), h('a', { href: 'bodas.html' }, 'Matrimonios')),
      p ? h('div', { class: 'footer-section' }, h('h3', {}, p.nombre), [p.direccion, [p.municipio, p.departamento].filter(Boolean).join(', '), p.telefono && `Tel. ${p.telefono}`].filter(Boolean).map((t) => h('p', { class: 'pie-dato' }, t))) : null,
      h('div', { class: 'footer-section' }, h('h3', {}, 'Enlaces útiles'), fuera('https://www.iglesiacatolica.org.gt/', 'Conferencia Episcopal de Guatemala'), fuera('https://arzobispadodeguatemala.com/', 'Arzobispado de Guatemala'), fuera('https://www.vatican.va/content/vatican/es.html', 'Página del Vaticano'))),
    h('div', { class: 'footer-bottom' }, h('p', {}, `© ${new Date().getFullYear()} ${tituloSistema()}`), h('p', {}, 'Hecho con ', h('span', { class: 'corazon' }, '❤'), ' para nuestra comunidad')))
}

// Punto de entrada de cada pantalla
export async function iniciar({ titulo, bajada, permiso, accion }, construir) {
  const main = $('#main'), pagina = location.pathname.split('/').pop() || 'index.html', actual = pagina.endsWith('.html') ? pagina : `${pagina}.html`   // algunos servidores quitan el .html
  if (!configurado) { location.replace('index.html'); return }
  const { data } = await db.auth.getSession()
  if (!data.session) { location.replace(direccionEntrada()); return }
  try { yo = await pedir(db.rpc('mi_sesion')) } catch (e) {
    if (saliendo) return
    main.replaceChildren(h('div', { class: 'content-wrapper' }, h('div', { class: 'content-section centrado' }, h('h2', {}, 'No se pudo abrir el sistema'), h('p', {}, e.message), h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Reintentar')))))
    return
  }
  if (!yo) return salir('vencida')
  leerTrabajo()
  if (yo.debe_cambiar_clave && actual !== 'cuenta.html') { location.replace('cuenta.html'); return }
  if (permiso && !permiso()) { location.replace('dashboard.html'); return }
  document.title = `${titulo} · ${tituloSistema()}`
  const cuerpo = h('div', { class: 'content-wrapper' })
  if (titulo && bajada !== undefined) cuerpo.append(h('div', { class: 'page-header' }, h('h1', {}, titulo), bajada ? h('p', {}, bajada) : null, accion?.()))
  main.replaceChildren(...encabezado(actual), cuerpo, pie())
  vigilarInactividad()
  if (!yo.debe_cambiar_clave) import('./instalar.js').then((m) => m.prepararApp(trabajo, actual === 'dashboard.html')).catch(() => { /* sin app instalable; lo demás sigue igual */ })
  try { await construir(cuerpo) } catch (e) { console.error(e); avisar(e.message, 'error') }
}
export const parametro = (n) => new URLSearchParams(location.search).get(n)
