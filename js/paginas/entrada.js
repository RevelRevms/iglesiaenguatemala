import { h, $, db, configurado, entrar, icono } from '../nucleo.js'
import { campo, boton, ocupado } from '../componentes.js'
import { IMAGEN_PORTADA } from '../config.js'

const AVISOS = { inactividad: 'Cerramos tu sesión porque pasó un rato sin uso.', vencida: 'Tu sesión venció. Entra de nuevo.' }
const usuario = campo({ id: 'username', etiqueta: 'Usuario', ic: 'user', requerido: true, max: 60, atributos: { autocomplete: 'username', autocapitalize: 'none', spellcheck: false } })
const clave = campo({ id: 'password', etiqueta: 'Contraseña', ic: 'lock', tipo: 'password', requerido: true, max: 72, atributos: { autocomplete: 'current-password' } })
const alerta = h('div', { class: 'aviso-formulario', role: 'alert', hidden: true })
const decir = (m) => { alerta.textContent = m; alerta.hidden = !m }
const ojo = h('button', { type: 'button', class: 'ver-clave', 'aria-label': 'Mostrar contraseña', onclick: () => { const v = clave.control.type === 'password'; clave.control.type = v ? 'text' : 'password'; ojo.replaceChildren(icono(v ? 'eye-slash' : 'eye')); ojo.setAttribute('aria-label', v ? 'Ocultar contraseña' : 'Mostrar contraseña') } }, icono('eye'))
clave.nodo.append(ojo)
const btn = boton('Ingresar', { ic: 'sign-in-alt', tipo: 'submit', clase: 'grande' })
const form = h('form', { noValidate: true, class: 'tarjeta-entrada', onsubmit: (e) => { e.preventDefault(); decir(''); if (![usuario, clave].map((c) => c.validar()).every(Boolean)) return
  ocupado(btn, async () => { const u = await entrar(usuario.valor, clave.control.value); location.replace(u.debe_cambiar_clave ? 'cuenta.html' : 'dashboard.html') }, (m) => { decir(m); clave.control.select() }) } },
  h('h2', {}, 'Sistema de registros'), h('p', { class: 'campo-ayuda' }, 'Ingresa tus credenciales para acceder'), usuario.nodo, clave.nodo, alerta, btn, h('p', { class: 'campo-ayuda centrado' }, '¿Olvidaste tu contraseña? Contacta al administrador.'))

$('#main').classList.add('con-entrada')
$('#main').replaceChildren(
  h('header', {}, h('div', { class: 'header-content' }, h('a', { href: 'index.html', class: 'logo' }, icono('church'), h('span', {}, 'Registros Parroquiales')))),
  h('div', { class: 'content-wrapper portada' }, h('div', { class: 'welcome-content' },
    h('div', { class: 'welcome-text' }, h('h1', { class: 'welcome-title' }, '¡Bienvenido!'), h('p', { class: 'welcome-subtitle' }, 'Libros de bautismos, confirmaciones y matrimonios'), form),
    h('div', { class: 'welcome-image' }, h('img', { src: IMAGEN_PORTADA, alt: '' })))))
const buscado = new URLSearchParams(location.search), motivo = AVISOS[Object.keys(AVISOS).find((k) => buscado.has(k))]
// Abierto desde la app de una parroquia: se trabaja en ella (si el usuario puede) y la entrada lleva su nombre y su imagen
const app = /^\d+$/.test(buscado.get('p') || '') ? buscado.get('p') : null
try { if (app) sessionStorage.setItem('app', app); else sessionStorage.removeItem('app') } catch { /* sin almacenamiento */ }
if (app) import('../instalar.js').then((m) => m.fichaGuardada(app)).then((g) => {
  if (!g) return
  $('.logo span').textContent = g.ficha.name; document.title = `Entrar · ${g.ficha.name}`
  if (g.ficha.imagen_propia) $('.welcome-image img').src = g.ficha.icons[1].src
}).catch(() => { /* se queda la entrada general */ })
if (motivo) decir(motivo)
if (!configurado) { decir('Falta conectar el sistema: escribe la dirección y la llave de Supabase en js/config.js (paso 4 de LEEME.md).'); btn.disabled = true } else db.auth.getSession().then(({ data }) => { if (data.session && !motivo) location.replace('dashboard.html'); else usuario.enfocar() })
