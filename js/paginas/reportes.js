import { iniciar, h, db, pedir, yo, puede, avisar, fecha, fechaLarga, fechaHora, edadEn, icono, opcionesParroquia, parroquiaDeTrabajo, REGIMEN } from '../nucleo.js'
import { campo, listado, accion, boton, autocompletarClerigo, buscarPalabras, descargar, ocupado, confirmar, pestanas } from '../componentes.js'
import { LIBROS } from '../sacramentos.js'
import { generarPDF } from '../constancia.js'

const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], COLOR = { bautismo: '#8B5A2B', confirmacion: '#D9A441', boda: '#4F7F79' }, SEXO = { M: '#4F7F79', F: '#D9A441' }
Chart.defaults.font.family = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif"; Chart.defaults.color = '#6B4423'; Chart.defaults.animation = false
const grafica = (titulo, config, alto = '') => { const c = h('canvas', { role: 'img', 'aria-label': titulo }), caja = h('section', { class: 'content-section grafica' }, h('h2', {}, titulo), h('div', { class: `lienzo ${alto}` }, c)); requestAnimationFrame(() => new Chart(c, { ...config, options: { responsive: true, maintainAspectRatio: false, ...config.options } })); return caja }
const ENTEROS = { beginAtZero: true, ticks: { precision: 0 }, grid: { color: 'rgba(107,68,35,.12)' } }, SINREJA = { grid: { display: false } }
const barras = (titulo, etiquetas, series) => grafica(titulo, { type: 'bar', data: { labels: etiquetas, datasets: series.map(([label, data, backgroundColor]) => ({ label, data, backgroundColor, borderRadius: 3, maxBarThickness: 46 })) }, options: { plugins: { legend: { display: series.length > 1, position: 'top' } }, scales: { x: SINREJA, y: ENTEROS } } })
const acostadas = (titulo, filas, color = '#8B5A2B') => grafica(titulo, { type: 'bar', data: { labels: filas.map((f) => f[0]), datasets: [{ data: filas.map((f) => f[1]), backgroundColor: color, borderRadius: 3, maxBarThickness: 46 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: ENTEROS, y: SINREJA } } })
const cifra = (n, v) => h('div', { class: 'cifra stat-card' }, h('div', { class: 'stat-number' }, v ?? '—'), h('p', {}, n))

async function resumen(caja) {
  const p = parroquiaDeTrabajo(), t = await pedir(db.rpc('tablero', { p_parroquia: p?.id ?? null }))
  if (p && yo.parroquias.length > 1) caja.append(h('p', { class: 'nota-parroquia important-note' }, icono('church'), ` Cifras de ${p.nombre}. Para ver todas, cambia de parroquia arriba.`))
  caja.append(h('div', { class: 'cifras impact-stats' }, cifra('Feligreses', t.feligreses), cifra('Bautismos este año', t.anio.bautismo), cifra('Confirmaciones este año', t.anio.confirmacion), cifra('Matrimonios este año', t.anio.boda), cifra('Parroquias a tu alcance', t.parroquias), cifra('Clérigos activos', t.clerigos)),
    t.meses.some((m) => m.bautismo + m.confirmacion + m.boda) ? h('div', { class: 'grid-graficas' }, barras(`Sacramentos por mes (${new Date().getFullYear()})`, MES, [['Bautismos', t.meses.map((m) => m.bautismo), COLOR.bautismo], ['Confirmaciones', t.meses.map((m) => m.confirmacion), COLOR.confirmacion], ['Matrimonios', t.meses.map((m) => m.boda), COLOR.boda]]), t.top.length > 1 ? acostadas('Parroquias con más sacramentos (año actual)', t.top.map((p) => [p.nombre, p.total])) : null) : h('p', { class: 'content-section centrado' }, 'Este año aún no hay sacramentos registrados. Las gráficas aparecerán con el primero.'))
}
function reporte(tipo) { return async (caja) => {
  const L = LIBROS[tipo]
  const f = [campo({ id: 'p_desde', etiqueta: 'Fecha desde', tipo: 'date' }), campo({ id: 'p_hasta', etiqueta: 'Fecha hasta', tipo: 'date' }), ...(yo.parroquias.length > 1 ? [campo({ id: 'p_parroquia', etiqueta: 'Parroquia', tipo: 'select', opciones: { lista: opcionesParroquia(yo.parroquias), primero: 'Todas' }, valor: parroquiaDeTrabajo()?.id ?? '' })] : []), autocompletarClerigo({ id: 'p_celebrante', etiqueta: 'Celebrante', ic: null, marcador: 'Todos', inactivos: true }),
    tipo === 'boda' ? campo({ id: 'p_regimen', etiqueta: 'Régimen', tipo: 'select', opciones: { lista: Object.entries(REGIMEN), primero: 'Todos' } }) : campo({ id: 'p_sexo', etiqueta: 'Sexo', tipo: 'select', opciones: { lista: [['M', 'Masculino'], ['F', 'Femenino']], primero: 'Todos' } })]
  const salida = h('div'), csv = boton('Exportar a Excel (CSV)', { ic: 'file-csv', clase: 'secundario', alPulsar: () => exportar() }); csv.disabled = true
  const anios = (x) => x.edad === null ? '—' : tipo === 'boda' ? '' : edadEn(x.fecha_nacimiento, x.fecha)
  const COL = tipo === 'boda' ? [['Fecha', (x) => fecha(x.fecha)], ['Contrayentes', (x) => x.nombre], ['Libro / Folio / Partida', (x) => `${x.libro_numero} / ${x.folio_numero} / ${x.partida_numero}`], ['Régimen', (x) => REGIMEN[x.regimen]], ['Edades', (x) => [x.edad !== null && `Él: ${x.edad}`, x.edad_esposa !== null && `Ella: ${x.edad_esposa}`].filter(Boolean).join(' · ') || '—'], ['Testigos', (x) => x.acompanantes], ['Parroquia', (x) => x.parroquia], ['Celebrante', (x) => x.celebrante]]
    : [['Fecha', (x) => fecha(x.fecha)], [L.persona, (x) => x.nombre], ['Sexo', (x) => x.sexo === 'M' ? 'Masculino' : 'Femenino'], ['Libro / Folio / Partida', (x) => `${x.libro_numero} / ${x.folio_numero} / ${x.partida_numero}`], ['Edad', anios], ['Padrinos', (x) => x.acompanantes], ['Parroquia', (x) => x.parroquia], ['Celebrante', (x) => x.celebrante]]
  // En Excel, libro, folio y partida van en columnas separadas: juntos los confunde con una fecha
  const EXPORTA = COL.flatMap((c) => c[0].startsWith('Libro /') ? [['Libro', (x) => x.libro_numero], ['Folio', (x) => x.folio_numero], ['Partida', (x) => x.partida_numero]] : [c])
  let filas = []
  const generar = () => ocupado(btn, async () => {
    const r = await pedir(db.rpc('reporte', { p_tipo: tipo, ...Object.fromEntries(f.map((c) => [c.id, c.valor])) })), t = r.totales; filas = r.detalle; csv.disabled = !filas.length
    const uno = (n) => n === null ? '—' : n < 2 ? `${Math.round(n * 12)} meses` : `${Number(n).toLocaleString('es-GT', { maximumFractionDigits: 1 })} años`, reg = Object.entries(r.regimen)
    if (!t.total) { salida.replaceChildren(h('p', { class: 'content-section centrado' }, 'No hay registros con estos filtros.')); return }
    salida.replaceChildren(h('div', { class: 'cifras impact-stats' }, cifra('Total', t.total), ...(tipo === 'boda' ? [cifra('Edad promedio, esposo', uno(t.edad)), cifra('Edad promedio, esposa', uno(t.edad_esposa))] : [cifra('Masculino', t.masculino), cifra('Femenino', t.femenino), cifra('Edad promedio', uno(t.edad))])),
      h('div', { class: 'grid-graficas' }, barras(`${L.nombre === 'Confirmación' ? 'Confirmaciones' : L.nombre + 's'} por mes`, r.meses.slice(-36).map((m) => `${MES[+m.mes.slice(5) - 1]} ${m.mes.slice(0, 4)}`), [[L.nombre, r.meses.slice(-36).map((m) => m.total), COLOR[tipo]]]), tipo === 'boda' ? acostadas('Por régimen matrimonial', reg.map(([k, n]) => [REGIMEN[k], n]), COLOR.boda) : acostadas('Por sexo', [['Masculino', t.masculino], ['Femenino', t.femenino]], [SEXO.M, SEXO.F])),
      h('div', { class: 'schedule-category' }, h('h3', {}, icono(L.ic), ` ${L.libro}`), h('div', { class: 'tabla-caja' }, h('table', { class: 'tabla schedule-table' }, h('thead', {}, h('tr', {}, COL.map(([n]) => h('th', { scope: 'col' }, n)))), h('tbody', {}, filas.slice(0, 300).map((x) => h('tr', {}, COL.map(([n, v]) => h('td', { data: { label: n } }, v(x) ?? '—')))))))), filas.length > 300 ? h('p', { class: 'campo-ayuda centrado' }, `Se muestran 300 de ${t.total.toLocaleString('es-GT')}. El archivo exportado los trae ${t.total > 5000 ? 'hasta 5,000' : 'todos'}.`) : '')
  })
  // Un dato que empieza con = + - @ podría ejecutarse como fórmula en Excel: se neutraliza
  const celda = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) && s !== '—' ? `'${s}` : s).replace(/"/g, '""')}"` }
  const exportar = () => { descargar(`reporte_${L.tabla}.csv`, '\uFEFF' + [EXPORTA.map((c) => celda(c[0])).join(','), ...filas.map((x) => EXPORTA.map((c) => celda(c[1](x))).join(','))].join('\r\n'), 'text/csv;charset=utf-8'); avisar('Reporte exportado') }
  const btn = boton('Generar', { ic: 'search', alPulsar: generar })
  caja.append(h('div', { class: 'content-section filtros' }, f.map((c) => c.nodo), h('div', { class: 'filtros-acciones' }, btn, csv)), salida); generar()
} }
function historial(caja) {
  const NOMBRE = { bautismo: 'Bautismo', confirmacion: 'Confirmación', matrimonio: 'Matrimonio' }
  const lista = listado({ titulo: 'Constancias extendidas', ic: 'history', vacioTexto: 'Aún no se han generado constancias', filtros: [campo({ id: 'buscar', etiqueta: 'Buscar (nombre, archivo)', tipo: 'search', ancho: 'crece' }), campo({ id: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: { lista: Object.entries(NOMBRE), primero: 'Todos' } }), campo({ id: 'desde', etiqueta: 'Desde', tipo: 'date' }), campo({ id: 'hasta', etiqueta: 'Hasta', tipo: 'date' })],
    columnas: [{ titulo: 'N.º', valor: (c) => `${c.correlativo}-${c.anio}`, clase: 'corta' }, { titulo: 'Constancia', valor: (c) => h('strong', {}, c.descripcion) }, { titulo: 'Para requisitos de', valor: (c) => c.requisitos }, ...(yo.parroquias.length > 1 ? [{ titulo: 'Parroquia', valor: (c) => c.parroquia_nombre }] : []), { titulo: 'Fecha y hora', valor: (c) => fechaHora(c.generado_en), clase: 'corta' },
      { titulo: 'Acciones', clase: 'acciones', valor: (c) => h('div', { class: 'grupo-acciones' }, puede('constancia', c.parroquia_id) ? accion('Descargar de nuevo', 'download', () => generarPDF(c.tipo, c.datos, c.nombre_archivo).catch((e) => avisar(e.message, 'error'))) : null, puede('usuarios', c.parroquia_id) ? accion('Quitar del historial', 'trash', () => quitar(c), 'peligro') : null) }],
    consulta: (f, a, b) => { let q = db.from('v_constancias').select('*', { count: 'exact' }); if (f.tipo) q = q.eq('tipo', f.tipo); if (f.desde) q = q.gte('generado_en', `${f.desde}T00:00:00-06:00`); if (f.hasta) q = q.lte('generado_en', `${f.hasta}T23:59:59-06:00`); return pedir(buscarPalabras(q, f.buscar).order('id', { ascending: false }).range(a, b)) } })
  const quitar = async (c) => { if (!await confirmar({ titulo: 'Quitar del historial', texto: `Se quitará la constancia N.º ${c.correlativo}-${c.anio}. El sacramento no se toca.`, si: 'Quitar', peligro: true })) return; try { await pedir(db.from('constancias').delete().eq('id', c.id)); lista.cargar() } catch (e) { avisar(e.message, 'error') } }
  caja.append(lista.nodo); lista.cargar(1)
}
const seguro = (fn) => async (caja) => { try { await fn(caja) } catch (e) { caja.append(h('p', { class: 'texto-error' }, e.message)) } }
iniciar({ titulo: 'Reportes', bajada: '' }, async (cuerpo) => pestanas(cuerpo, [['home', 'Resumen', seguro(resumen)], ['water', 'Bautismos', seguro(reporte('bautismo'))], ['dove', 'Confirmaciones', seguro(reporte('confirmacion'))], ['ring', 'Matrimonios', seguro(reporte('boda'))], ['history', 'Historial de constancias', seguro(historial)]]))
