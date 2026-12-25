// Ventanas, formularios, autocompletado y listas
import { h, icono, avisar, pedir, db, fecha, vacio, Fallo, CARGOS_CLERO, parroquiaDeTrabajo } from './nucleo.js'

// ---------- Ventanas ----------
export function ventana({ titulo, ic, ancho = '', contenido, pie, alIntentarCerrar }) {
  const cerrar = () => { v.close(); }
  const intentar = async () => { if (!alIntentarCerrar || await alIntentarCerrar()) cerrar() }
  const v = h('dialog', { class: `ventana ${ancho}`, 'aria-label': titulo },
    h('div', { class: 'ventana-cabeza' }, h('h2', {}, ic ? icono(ic) : null, ' ', titulo), h('button', { type: 'button', class: 'ventana-cerrar', 'aria-label': 'Cerrar', onclick: intentar }, '×')),
    h('div', { class: 'ventana-cuerpo' }, contenido), pie ? h('div', { class: 'ventana-pie' }, pie) : null)
  v.addEventListener('cancel', (e) => { e.preventDefault(); intentar() })
  v.addEventListener('close', () => { v.remove(); if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('con-ventana') })
  document.body.append(v); document.documentElement.classList.add('con-ventana'); v.tabIndex = -1; v.showModal(); v.focus()
  return { nodo: v, cerrar }
}
export const boton = (texto, { ic, clase = '', alPulsar, tipo = 'button', titulo } = {}) => h('button', { type: tipo, class: `btn ${/secundario/.test(clase) ? 'donate-btn' : 'submit-btn'} ${clase}`, title: titulo, onclick: alPulsar }, ic ? icono(ic) : null, texto ? ` ${texto}` : null)

export function confirmar({ titulo, texto, si = 'Aceptar', no = 'Cancelar', peligro = false, pedirTexto }) {
  return new Promise((listo) => {
    let r = false
    const motivo = pedirTexto ? campo({ id: 'motivo', etiqueta: pedirTexto, tipo: 'area', requerido: true }) : null
    const aceptar = () => { if (motivo && !motivo.validar()) return; r = motivo ? motivo.valor : true; w.cerrar() }
    const w = ventana({ titulo, ic: peligro ? 'exclamation-triangle' : 'question-circle', ancho: 'chica', contenido: [].concat(texto).map((t) => typeof t === 'string' ? h('p', {}, t) : t).concat(motivo ? motivo.nodo : []),
      pie: [boton(no, { clase: 'secundario', alPulsar: () => w.cerrar() }), boton(si, { clase: peligro ? 'peligro' : '', alPulsar: aceptar })] })
    w.nodo.addEventListener('close', () => listo(r))
  })
}

// Deshabilita el botón mientras trabaja y muestra el error si algo falla
export async function ocupado(btn, tarea, alFallar) {
  if (btn.disabled) return
  btn.disabled = true; btn.classList.add('ocupado')
  try { return await tarea() } catch (e) { if (!(e instanceof Fallo)) console.error(e); (alFallar || ((m) => avisar(m, 'error')))(e.message) } finally { btn.disabled = false; btn.classList.remove('ocupado') }
}

// ---------- Campos ----------
let contador = 0
export function campo({ id, etiqueta, ic, tipo = 'text', requerido = false, opciones, ayuda, ancho = '', max, marcador, valor, bloqueado = false, revisar, atributos = {} }) {
  const n = `c${++contador}_${id}`
  const error = h('p', { class: 'campo-error', id: n + 'e', hidden: true }), nota = h('p', { class: 'campo-ayuda', id: n + 'a', hidden: !ayuda }, ayuda || '')
  const comun = { id: n, name: id, 'aria-describedby': `${n}e ${n}a`, ...atributos }
  const control = tipo === 'select' ? h('select', comun) : tipo === 'area' ? h('textarea', { ...comun, rows: 3, maxLength: max || 2000, placeholder: marcador || '' })
    : tipo === 'casilla' ? h('input', { ...comun, type: 'checkbox' }) : h('input', { ...comun, type: tipo, maxLength: max || 255, placeholder: marcador || '', autocomplete: 'off', max: tipo === 'date' ? '2100-12-31' : null })
  const titulo = h('label', { htmlFor: n, class: requerido ? 'requerido' : '' }, ic ? icono(ic) : null, ' ', etiqueta)
  const nodo = tipo === 'casilla' ? h('div', { class: `form-group casilla ${ancho}` }, h('label', { class: 'checkbox', htmlFor: n }, control, etiqueta), nota, error)
    : h('div', { class: `form-group ${ancho}` }, titulo, control, nota, error)
  const c = {
    id, nodo, control, requerido,
    get valor() { return tipo === 'casilla' ? control.checked : control.value.trim() === '' ? null : tipo === 'select' && control.selectedOptions[0]?.dataset.numero ? Number(control.value) : control.value.trim() },
    set valor(v) { if (tipo === 'casilla') control.checked = !!v; else control.value = v ?? ''; c.error() },
    opciones(lista, primero) { control.replaceChildren(...(primero === undefined ? [] : [h('option', { value: '' }, primero)]), ...lista.map(([v, t]) => { const o = h('option', { value: v }, t); if (typeof v === 'number') o.dataset.numero = '1'; return o })) },
    error(m) { error.textContent = m || ''; error.hidden = !m; nodo.classList.toggle('con-error', !!m); control.setAttribute('aria-invalid', !!m) },
    ayuda(m) { nota.replaceChildren(...[].concat(m || [])); nota.hidden = !m },
    bloquear(b, motivo) { control.disabled = b; nodo.classList.toggle('bloqueado', b); if (motivo !== undefined) c.ayuda(b ? motivo : '') },
    requerir(b) { c.requerido = b; titulo.classList.toggle('requerido', b) },
    validar() {
      let m = ''
      if (!control.disabled) {
        if (c.requerido && vacio(c.valor)) m = 'Este dato es obligatorio'
        else if (control.validity?.badInput) m = 'La fecha no está completa'
        else if (!vacio(c.valor) && tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.valor)) m = 'El correo no tiene un formato válido'
        else if (!vacio(c.valor) && tipo === 'tel' && !/^[+\d][\d\s().-]{5,19}$/.test(c.valor)) m = 'El teléfono no tiene un formato válido'
        else if (!vacio(c.valor) && tipo === 'url' && !/^https?:\/\/\S+\.\S+/.test(c.valor)) m = 'Escribe la dirección completa, con https://'
        else if (revisar) m = revisar(c.valor) || ''
      }
      c.error(m); return !m
    },
    enfocar() { control.focus() },
  }
  if (opciones) c.opciones(opciones.lista || opciones, opciones.primero)
  if (valor !== undefined) c.valor = valor
  if (bloqueado) c.bloquear(true)
  control.addEventListener('input', () => { if (nodo.classList.contains('con-error')) c.validar() })
  return c
}

// ---------- Autocompletado ----------
// Solo cuenta lo que se elige de la lista. Si se cambia el texto, la elección anterior se borra:
// así nunca se guarda a otra persona de la que se ve escrita.
export function autocompletar({ id, etiqueta, ic, requerido = false, ancho = '', marcador, buscar, pintar, prohibido, crear, alElegir, bloqueado = false, libre = false, ayuda, minimo = 2 }) {
  const n = `a${++contador}_${id}`
  let elegido = null, opciones = [], activo = -1, turno = 0, reloj, abierto = false, creando = false
  const lista = h('ul', { class: 'ac-lista', id: n + 'l', role: 'listbox', hidden: true })
  const entrada = h('input', { id: n, name: id, type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: false, maxLength: 200, placeholder: marcador || '', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': n + 'l', 'aria-describedby': `${n}e ${n}a` })
  const error = h('p', { class: 'campo-error', id: n + 'e', hidden: true }), nota = h('p', { class: 'campo-ayuda', id: n + 'a', hidden: !ayuda }, ayuda || '')
  const quitar = h('button', { type: 'button', class: 'ac-quitar', 'aria-label': `Quitar ${etiqueta}`, hidden: true, onclick: () => { c.poner(null); entrada.focus() } }, '×')
  const titulo = h('label', { htmlFor: n, class: requerido ? 'requerido' : '' }, ic ? icono(ic) : null, ' ', etiqueta)
  const nodo = h('div', { class: `form-group ac ${ancho}` }, titulo, h('div', { class: 'ac-caja' }, entrada, quitar, lista), nota, error)
  const marcar = () => { nodo.classList.toggle('elegido', !!elegido && !libre); quitar.hidden = entrada.disabled || (!elegido && !entrada.value) || (libre && !entrada.value) }
  const cerrar = () => { abierto = false; lista.hidden = true; activo = -1; entrada.setAttribute('aria-expanded', 'false'); entrada.removeAttribute('aria-activedescendant') }
  const elegir = (i) => {
    const o = opciones[i]
    if (!o) return
    if (o.crear) { cerrar(); creando = true; const texto = entrada.value.trim(); crear(texto, (nuevo) => { const no = prohibido?.(nuevo); if (no) { c.poner(null); c.error(no); return } c.poner(nuevo); alElegir?.(nuevo) }); return }
    if (o.no) return
    cerrar(); c.poner(o.dato); alElegir?.(o.dato); c.alCambiar?.()
  }
  const resaltar = (i) => {
    const filas = [...lista.querySelectorAll('[role=option]')]
    activo = i; filas.forEach((li, j) => li.setAttribute('aria-selected', j === i))
    if (filas[i]) { entrada.setAttribute('aria-activedescendant', filas[i].id); filas[i].scrollIntoView({ block: 'nearest' }) }
  }
  const mostrar = (datos, texto) => {
    opciones = datos.map((d) => ({ dato: d, no: prohibido?.(d) || '' }))
    if (crear) opciones.push({ crear: true })
    lista.replaceChildren(...opciones.map((o, i) => {
      const li = h('li', { id: `${n}o${i}`, role: 'option', 'aria-selected': 'false', 'aria-disabled': o.no ? 'true' : null, class: o.crear ? 'ac-crear' : o.no ? 'ac-no' : '' })
      if (o.crear) li.append(icono('plus-circle'), ` Registrar a “${texto}”`)
      else { const [a, b] = [].concat(pintar(o.dato)); li.append(h('span', { class: 'ac-nombre' }, a)); if (b || o.no) li.append(h('small', {}, o.no || b)) }
      li.addEventListener('pointerdown', (e) => e.preventDefault()); li.addEventListener('click', () => elegir(i))
      return li
    }))
    if (!datos.length && !libre) lista.prepend(h('li', { class: 'ac-nada', role: 'presentation' }, 'Sin resultados'))
    if (!lista.children.length) return cerrar()
    abierto = true; lista.hidden = false; entrada.setAttribute('aria-expanded', 'true'); activo = -1
    lista.scrollIntoView?.({ block: 'nearest' })
  }
  const consultar = async () => {
    const texto = entrada.value.trim(), t = ++turno
    if (texto.length < minimo) return cerrar()
    try { const r = await buscar(texto); if (t === turno && document.activeElement === entrada) mostrar(r, texto) } catch (e) { if (t === turno) { cerrar(); c.error(e.message) } }
  }
  entrada.addEventListener('input', () => {
    if (elegido && !libre) { elegido = null; alElegir?.(null); c.alCambiar?.() }
    c.error(); marcar(); clearTimeout(reloj); reloj = setTimeout(consultar, 220)
  })
  // Con algo ya elegido, al entrar se selecciona todo: basta escribir para cambiarlo
  let recien = false
  entrada.addEventListener('focus', () => { if (elegido && !libre) { recien = true; entrada.select() } })
  entrada.addEventListener('click', () => { if (recien) entrada.select(); recien = false })
  entrada.addEventListener('focus', () => { if (!elegido && entrada.value.trim().length >= minimo) consultar() })
  entrada.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!abierto) return consultar()
      const t = opciones.length; let i = activo
      for (let k = 0; k < t; k++) { i = (i + (e.key === 'ArrowDown' ? 1 : -1) + t) % t; if (!opciones[i].no) break }
      resaltar(i)
    } else if (e.key === 'Enter' && abierto) { e.preventDefault(); if (activo >= 0) elegir(activo); else if (opciones[0] && !opciones[0].crear && !libre) elegir(0) }
    else if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); cerrar() } else if (e.key === 'Tab') cerrar()
  })
  entrada.addEventListener('blur', () => { turno++; clearTimeout(reloj); setTimeout(cerrar, 120); if (creando) creando = false; else if (!libre && !elegido && entrada.value.trim()) c.error('Elige una opción de la lista') })
  const c = {
    id, nodo, control: entrada, requerido,
    get valor() { return libre ? entrada.value.trim() || null : elegido?.id ?? null },
    get datos() { return elegido },
    set valor(v) { entrada.value = v ?? ''; marcar() },
    poner(d) { elegido = d || null; entrada.value = d ? (libre ? d : [].concat(pintar(d))[0]) : ''; entrada.scrollLeft = 0; c.error(); marcar(); if (!d) { alElegir?.(null); c.alCambiar?.() } },
    error(m) { error.textContent = m || ''; error.hidden = !m; nodo.classList.toggle('con-error', !!m); entrada.setAttribute('aria-invalid', !!m) },
    ayuda(m) { nota.replaceChildren(...[].concat(m || [])); nota.hidden = !m },
    bloquear(b, motivo) { entrada.disabled = b; nodo.classList.toggle('bloqueado', b); marcar(); if (motivo !== undefined) c.ayuda(b ? motivo : '') },
    validar() {
      let m = ''
      if (!libre && !elegido && entrada.value.trim()) m = 'Elige una opción de la lista'
      else if (c.requerido && vacio(c.valor) && !entrada.disabled) m = 'Este dato es obligatorio'
      c.error(m); return !m
    },
    enfocar() { entrada.focus() },
  }
  if (bloqueado) c.bloquear(true)
  return c
}
export const autocompletarLugar = (id, etiqueta, ic, marcador, alElegir) => autocompletar({ id, etiqueta, ic, marcador, libre: true, alElegir, pintar: (x) => x, buscar: (q) => pedir(db.rpc('sugerencias', { p_campo: id, q })) })
export const pintarFeligres = (f) => [f.nombre_completo + (f.documento_identidad ? ` - ${f.documento_identidad}` : ''),
  [f.fecha_nacimiento ? `Nació ${fecha(f.fecha_nacimiento)}` : null, f.padre_nombre || f.madre_nombre ? `Hijo(a) de ${[f.padre_nombre, f.madre_nombre].filter(Boolean).join(' y ')}` : null, f.parroquia_nombre].filter(Boolean).join(' · ')]
// Busca en todo el directorio, también las parroquias que aún no usan el sistema
export const autocompletarParroquia = ({ filtrar = (q) => q, ...op }) => autocompletar({ ic: 'church', marcador: 'Nombre, municipio o colonia', pintar: (p) => [[p.nombre, p.municipio].filter(Boolean).join(', '), [p.departamento, p.direccion].filter(Boolean).join(' · ')],
  buscar: (q) => pedir(filtrar(buscarPalabras(db.from('v_parroquias').select('id,nombre,municipio,departamento,direccion,activo'), q)).order('activo', { ascending: false }).order('nombre').limit(15)), ...op })
// Busca en todo el directorio de clérigos: primero los de la parroquia, luego los de otras que usan el sistema. Los inactivos solo sirven para filtrar lo ya registrado
export const autocompletarClerigo = ({ inactivos = false, parroquia = () => parroquiaDeTrabajo()?.id, ...op }) => autocompletar({ ic: 'user-tie', marcador: 'Escribe su nombre', pintar: (c) => [c.nombre_completo, [CARGOS_CLERO[c.cargo], c.parroquia_nombre || c.diocesis_nombre].filter(Boolean).join(' · ')],
  buscar: async (q) => {
    const suya = parroquia(), pide = (propios) => { let b = buscarPalabras(db.from('v_clerigos').select('id,nombre_completo,cargo,parroquia_nombre,diocesis_nombre'), q); if (!inactivos) b = b.eq('activo', true); if (propios) b = b.eq('parroquia_actual_id', suya)
      return pedir(b.order('parroquia_activa', { ascending: false, nullsFirst: false }).order('apellidos').order('nombres').limit(12)) }
    const [propios, todos] = await Promise.all([suya ? pide(true) : [], pide()])
    return [...propios, ...todos.filter((c) => !propios.some((x) => x.id === c.id))].slice(0, 12)
  }, ...op })

// ---------- Formulario en ventana ----------
export function formulario({ titulo, ic, ancho, secciones, guardar, textoGuardar = 'Guardar', alAbrir }) {
  const campos = secciones.flatMap((s) => s.campos).filter((c) => c.validar), alerta = h('div', { class: 'aviso-formulario', role: 'alert', hidden: true })
  let sucio = false
  const form = h('form', { noValidate: true, class: 'formulario' }, secciones.map((s) => h('fieldset', { hidden: s.oculta || false }, s.titulo ? h('legend', {}, s.titulo) : null, s.nota ? h('p', { class: 'seccion-nota' }, s.nota) : null, h('div', { class: 'form-grid' }, s.campos.map((c) => c.nodo || c)))), alerta)
  const btn = boton(textoGuardar, { ic: 'save', alPulsar: () => enviar() })
  const enviar = () => ocupado(btn, async () => {
    alerta.hidden = true
    const malos = campos.filter((c) => !c.validar())
    if (malos.length) { malos[0].enfocar(); throw new Fallo(malos.length === 1 ? 'Revisa el dato marcado en rojo.' : `Revisa los ${malos.length} datos marcados en rojo.`) }
    if (await guardar(Object.fromEntries(campos.map((c) => [c.id, c.valor])), campos) !== false) { sucio = false; w.cerrar() }
  }, (m) => { alerta.textContent = m; alerta.hidden = false; alerta.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) })
  form.addEventListener('submit', (e) => { e.preventDefault(); enviar() }); form.addEventListener('input', () => { sucio = true })
  form.append(h('button', { type: 'submit', class: 'solo-lector', tabIndex: -1, 'aria-hidden': 'true' }))
  const w = ventana({ titulo, ic, ancho, contenido: form, pie: [boton('Cancelar', { clase: 'secundario', alPulsar: () => w.nodo.querySelector('.ventana-cerrar').click() }), btn],
    alIntentarCerrar: () => !sucio || confirmar({ titulo: 'Cambios sin guardar', texto: 'Si cierras ahora se pierde lo que escribiste.', si: 'Cerrar sin guardar', no: 'Seguir editando', peligro: true }) })
  alAbrir?.(w)
  if (matchMedia('(pointer: fine)').matches) campos.find((c) => !c.control.disabled)?.enfocar()
  return { ...w, limpio: () => { sucio = false } }
}

// ---------- Fichas de detalle ----------
export const datos = (filas) => h('dl', { class: 'datos requirements-list' }, filas.filter((f) => f && f[1] !== undefined).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, vacio(v) ? '—' : v))))

// ---------- Listas con filtros y páginas ----------
export function listado({ titulo, ic, filtros = [], columnas, consulta, vacioTexto = 'No hay registros', porPagina = 15, resumen, clasificar, alLimpiar }) {
  let pagina = 1, turno = 0
  const cuerpo = h('tbody'), info = h('span', { class: 'pagina-info', role: 'status' }), ant = boton('Anterior', { ic: 'chevron-left', clase: 'secundario chico', alPulsar: () => cargar(pagina - 1) }), sig = boton('Siguiente', { ic: 'chevron-right', clase: 'secundario chico', alPulsar: () => cargar(pagina + 1) })
  sig.append(' ', sig.firstChild)   // la flecha va a la derecha
  const valores = () => Object.fromEntries(filtros.map((f) => [f.id, f.valor]))
  const mensaje = (t, clase = '') => cuerpo.replaceChildren(h('tr', { class: 'fila-mensaje' }, h('td', { colSpan: columnas.length, class: clase }, t)))
  async function cargar(p = pagina) {
    const t = ++turno; cuerpo.classList.add('cargando'); if (!cuerpo.children.length) mensaje('Cargando…')
    try {
      const r = await consulta(valores(), (p - 1) * porPagina, p * porPagina - 1)
      if (t !== turno) return
      const total = r.total ?? r.length, filas = r.filas ?? r, paginas = Math.max(1, Math.ceil(total / porPagina))
      if (p > paginas) return cargar(paginas)
      pagina = p
      if (!filas.length) mensaje(filtros.some((f) => f.valor) ? 'Nada coincide con los filtros.' : vacioTexto)
      else cuerpo.replaceChildren(...filas.map((f) => h('tr', { class: clasificar?.(f) || '' }, columnas.map((c) => { const v = c.valor(f), no = vacio(v) || v === '—'; return h('td', { class: `${c.clase || ''}${no ? ' sin-dato' : ''}`, data: { label: c.titulo } }, no ? '—' : v) }))))
      info.textContent = `${total.toLocaleString('es-GT')} registro${total === 1 ? '' : 's'} · página ${pagina} de ${paginas}`; ant.disabled = pagina <= 1; sig.disabled = pagina >= paginas; resumen?.(r)
    } catch (e) { if (t === turno) mensaje(e.message, 'texto-error') } finally { if (t === turno) cuerpo.classList.remove('cargando') }
  }
  let reloj
  for (const f of filtros) { if (f.poner) { f.alCambiar = () => { clearTimeout(reloj); reloj = setTimeout(() => cargar(1), 0) }; continue } const evento = f.control.tagName === 'SELECT' || f.control.type === 'date' || f.control.type === 'checkbox' ? 'change' : 'input'; f.control.addEventListener(evento, () => { clearTimeout(reloj); reloj = setTimeout(() => cargar(1), evento === 'input' ? 300 : 0) }) }
  const limpiar = boton('Limpiar', { ic: 'times', clase: 'secundario', alPulsar: () => { for (const f of filtros) { if (f.poner) f.poner(null); else f.valor = f.control.type === 'checkbox' ? false : '' } clearTimeout(reloj); alLimpiar?.(); cargar(1) } })
  const nodo = h('div', { class: 'listado' }, filtros.length ? h('div', { class: 'content-section filtros' }, filtros.map((f) => f.nodo), h('div', { class: 'filtros-acciones' }, limpiar)) : null,
    h('div', { class: 'schedule-category' }, titulo ? h('h3', {}, icono(ic || 'list'), ` ${titulo}`) : null, h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla schedule-table' }, h('thead', {}, h('tr', {}, columnas.map((c) => h('th', { class: c.clase || '', scope: 'col' }, c.titulo)))), cuerpo)), h('div', { class: 'paginacion' }, ant, info, sig)))
  return { nodo, cargar, filtros: valores }
}
export const accion = (titulo, ic, alPulsar, clase = '') => h('button', { type: 'button', class: `btn-icono ${clase}`, title: titulo, 'aria-label': titulo, onclick: alPulsar }, icono(ic))
export const buscarPalabras = (consulta, texto) => { for (const p of (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean)) consulta = consulta.like('busqueda', `%${p.replace(/[\\%_]/g, '\\$&')}%`); return consulta }
export function descargar(nombre, contenido, tipo) { const url = URL.createObjectURL(contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo })); const a = h('a', { href: url, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000) }

// ---------- Pestañas ----------
export function pestanas(cuerpo, lista) {
  const barra = h('div', { class: 'pestanas', role: 'tablist' }), caja = h('div'), hechas = {}
  const abrir = (i) => { [...barra.children].forEach((b, j) => { b.classList.toggle('active', j === i); b.setAttribute('aria-selected', j === i) }); if (!hechas[i]) { hechas[i] = h('div', { role: 'tabpanel' }); lista[i][2](hechas[i]) } caja.replaceChildren(hechas[i]) }
  lista.forEach(([ic, t], i) => barra.append(h('button', { type: 'button', role: 'tab', class: 'pestana amount-btn', onclick: () => abrir(i) }, icono(ic), ` ${t}`))); cuerpo.append(barra, caja); abrir(0)
}
