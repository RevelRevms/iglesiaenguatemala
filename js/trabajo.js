// Ventana para elegir en qué parroquia se trabaja. Se abre desde el encabezado.
import { h, yo, puede, icono, sinTildes, parroquiasDeTrabajo, parroquiaDeTrabajo, trabajarEn } from './nucleo.js'
import { ventana } from './componentes.js'

export function elegirParroquia() {
  const actual = parroquiaDeTrabajo(), lista = h('div', { class: 'lista-trabajo' })
  const fila = (p, titulo, detalle, marca) => {
    const es = (p?.id ?? null) === (actual?.id ?? null)
    return h('button', { type: 'button', class: es ? 'actual' : '', 'aria-current': es ? 'true' : null, onclick: () => { if (es) w.cerrar(); else trabajarEn(p?.id ?? null) } },
      icono(es ? 'check-circle' : p ? 'church' : 'layer-group'), h('span', {}, h('strong', {}, titulo), h('small', {}, detalle)), marca ? h('span', { class: 'etiqueta no' }, marca) : null)
  }
  const cargos = (p) => yo.cargos.filter((c) => c.parroquia_id === p.id).map((c) => c.nombre.split(' / ')[0]).join(', ')
  const todas = parroquiasDeTrabajo(), pintar = (q = '') => {
    const palabras = sinTildes(q).split(/\s+/).filter(Boolean), vistas = todas.filter((p) => { const t = sinTildes([p.nombre, p.municipio, p.departamento].join(' ')); return palabras.every((x) => t.includes(x)) })
    lista.replaceChildren(...(palabras.length ? [] : [fila(null, 'Todas las parroquias', 'Se ve todo junto y al registrar eliges la parroquia')]),
      ...vistas.map((p) => fila(p, p.nombre, [[p.municipio, p.departamento].filter(Boolean).join(', '), cargos(p)].filter(Boolean).join(' · '), puede('registrar', p.id) ? '' : 'Solo consulta')),
      ...(vistas.length ? [] : [h('p', { class: 'campo-ayuda centrado' }, 'Ninguna de tus parroquias coincide.')]))
  }
  const buscar = todas.length > 7 ? h('input', { type: 'search', class: 'buscar-trabajo', placeholder: 'Nombre o municipio', 'aria-label': 'Buscar parroquia', oninput: (e) => pintar(e.target.value) }) : null
  pintar()
  const w = ventana({ titulo: '¿En qué parroquia vas a trabajar?', ic: 'church', ancho: 'media', contenido: h('div', {}, h('p', { class: 'campo-ayuda' }, 'Los libros, los reportes y los formularios se abrirán con la que elijas. Puedes cambiarla cuando quieras.'), buscar, lista) })
  buscar?.focus()
}
