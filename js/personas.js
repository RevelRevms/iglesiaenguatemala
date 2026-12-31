// Feligreses: buscar, registrar al vuelo, ficha completa. Se usa en la pantalla de feligreses y en los libros.
import { h, db, pedir, yo, puede, puedeAqui, parroquiaDeTrabajo, misParroquias, opcionesParroquia, avisar, fecha, fechaHora, fechaLarga, edadEn, hoy, icono, vacio, Fallo } from './nucleo.js'
import { campo, autocompletar, autocompletarLugar, autocompletarParroquia, pintarFeligres, formulario, ventana, boton, datos, confirmar } from './componentes.js'

// En las sugerencias se muestra la parroquia de origen; si no la tiene, la que registró la ficha
const conOrigen = async (filas) => {
  if (!filas.length) return filas
  const de = Object.fromEntries((await pedir(db.from('v_feligreses').select('id,parroquia_origen_nombre').in('id', filas.map((f) => f.id)))).map((f) => [f.id, f.parroquia_origen_nombre]))
  return filas.map((f) => ({ ...f, parroquia_nombre: de[f.id] || f.parroquia_nombre }))
}
// Nombre de la parroquia que registró la ficha
export const conRegistro = async (filas) => {
  const ids = [...new Set(filas.map((f) => f.parroquia_registro_id))]
  const de = ids.length ? Object.fromEntries((await pedir(db.from('parroquias').select('id,nombre,municipio').in('id', ids))).map((p) => [p.id, [p.nombre, p.municipio].filter(Boolean).join(', ')])) : {}
  return filas.map((f) => ({ ...f, parroquia_registro_nombre: de[f.parroquia_registro_id] }))
}
export const buscarFeligreses = async (q) => conOrigen(await pedir(db.rpc('buscar_feligreses', { q })))
const SOLO = { M: 'Solo se permiten hombres para este campo', F: 'Solo se permiten mujeres para este campo' }

// Campo para elegir a una persona; si no existe, se registra sin salir del formulario
// parroquia: función que dice en qué parroquia se está trabajando, para proponerla al registrar
// completa: quien recibe el sacramento se registra con el formulario de feligrés, porque sus datos salen en la constancia; los demás, con pocos datos
// seBautiza: se propone la parroquia donde se trabaja como la de origen
export const campoFeligres = ({ sexo, parroquia, completa, seBautiza, alElegir, ...op }) => {
  // A quien se registró con pocos datos se le completa la ficha antes de darle un sacramento
  const elegir = !completa ? alElegir : async (f) => {
    await alElegir?.(f)
    if (!f || c.valor !== f.id) return
    const g = await pedir(db.from('v_feligreses').select().eq('id', f.id).single())
    if (!g.ficha_rapida || c.valor !== f.id) return
    if (!editaFicha(g)) { avisar(`${g.nombre_completo} se registró con pocos datos. Pide a ${g.parroquia_nombre} que complete su ficha: esos datos salen en la constancia.`, 'error'); return }
    c.poner(null); alElegir?.(null); c.error(`${g.nombre_completo} se registró con pocos datos. Completa su ficha para continuar.`)
    formularioFeligres(f.id, null, { que: op.etiqueta, sexo, listo: (x) => { c.poner(x); elegir(x) } })
  }
  const c = autocompletar({
  marcador: 'Escribe nombre, apellido o documento', buscar: buscarFeligreses, pintar: pintarFeligres,
  prohibido: sexo ? (f) => f.sexo !== sexo && SOLO[sexo] : null,
  crear: puedeAqui('registrar') ? (texto, listo) => { const x = { texto, sexo, que: op.etiqueta, listo, seBautiza, aqui: parroquia?.() }; if (completa) formularioFeligres(null, null, x); else registroRapido(x) } : null, alElegir: elegir, ...op,
  })
  return c
}

// Se llena con la parroquia de trabajo; fija si solo hay una
export function campoParroquia({ permiso = 'registrar', etiqueta = 'Parroquia', valor, ...op } = {}) {
  const mias = misParroquias(permiso), c = campo({ id: 'parroquia_id', etiqueta, ic: 'church', tipo: 'select', requerido: true, opciones: { lista: opcionesParroquia(mias), primero: mias.length === 1 ? undefined : 'Seleccione' }, ...op })
  c.valor = valor ?? (mias.find((p) => p.id === parroquiaDeTrabajo()?.id) || (mias.length === 1 ? mias[0] : null))?.id ?? ''
  if (mias.length === 1) c.bloquear(true)
  return c
}

// La edita la parroquia que la tiene a su cargo y, mientras no la complete, también su parroquia de origen (la base lo exige igual)
export const editaFicha = (f) => puede('registrar', f.parroquia_id) || puede('registrar', f.parroquia_origen_id)
// ¿Está trabajando por la parroquia de origen? Al guardar, la ficha pasa a su cargo
const comoOrigen = (f) => f.parroquia_origen_id !== f.parroquia_id && puede('registrar', f.parroquia_origen_id) && (!puede('registrar', f.parroquia_id) || parroquiaDeTrabajo()?.id === f.parroquia_origen_id)
const huella = (id) => pedir(db.rpc('huella_feligres', { p_id: id })).catch(() => null)
const igual = (a, b) => String(a ?? '') === String(b ?? '')

const parecidas = (lista, usar) => h('div', { class: 'parecidas' }, h('p', {}, h('strong', {}, 'Ya hay personas parecidas. '), 'Si es una de ellas, elígela para no duplicar su ficha:'),
  botonesDe(lista, usar))
const botonesDe = (lista, usar) => lista.map((f) => { const [a, b] = pintarFeligres(f); return h('button', { type: 'button', onclick: () => usar(f) }, h('strong', {}, a), h('small', {}, b)) })
const mismoDPI = (lista, usar) => h('div', { class: 'parecidas' }, h('p', {}, h('strong', {}, 'Ese DPI ya es de esta persona. '), 'Elígela, o corrige el número si está mal escrito:'), botonesDe(lista, usar))

// "Ana Lucía Pérez Sol" → nombres y apellidos, para no escribirlos otra vez
const partirNombre = (texto) => { const p = texto.split(/\s+/).filter(Boolean), corte = p.length >= 4 ? 2 : 1; return { nombres: p.slice(0, corte).join(' '), apellidos: p.slice(corte).join(' ') } }
const paraElegir = async (id) => pedir(db.from('v_feligreses').select('id,nombre_completo,documento_identidad,fecha_nacimiento,sexo,padre_nombre,madre_nombre,parroquia_nombre').eq('id', id).single())

function registroRapido({ texto, sexo, que, listo, aqui }) {
  const n = partirNombre(texto)
  const nombres = campo({ id: 'nombres', etiqueta: 'Nombres', ic: 'user', requerido: true, max: 100, valor: n.nombres })
  const apellidos = campo({ id: 'apellidos', etiqueta: 'Apellidos', ic: 'user', requerido: true, max: 100, valor: n.apellidos })
  const nac = campo({ id: 'fecha_nacimiento', etiqueta: 'Fecha de nacimiento', ic: 'calendar', tipo: 'date', ayuda: 'Déjala vacía si no se conoce', atributos: { max: hoy() } })
  const sx = campo({ id: 'sexo', etiqueta: 'Sexo', ic: 'venus-mars', tipo: 'select', requerido: true, opciones: { lista: [['M', 'Masculino'], ['F', 'Femenino']], primero: 'Seleccione' }, valor: sexo || '' })
  if (sexo) sx.bloquear(true)
  // Se propone la parroquia donde se trabaja, pero puede ser cualquiera del país. La ficha la edita esa parroquia si es de las tuyas; si no, la que registra.
  const mias = misParroquias('registrar'), propia = mias.find((x) => x.id === aqui) || (mias.length === 1 ? mias[0] : null), aviso = h('div', { class: 'todo-ancho' })
  const registra = propia ? null : campoParroquia({ etiqueta: 'Parroquia de registro' })
  const parr = autocompletarParroquia({ id: 'parroquia_origen_id', etiqueta: 'Parroquia de origen', ancho: 'todo-ancho',
    ayuda: propia ? 'Es la tuya. Si pertenece a otra, escribe su nombre o municipio.' : 'Escribe su nombre o municipio.',
    alElegir: (x) => { if (registra && x && mias.some((m) => m.id === x.id)) registra.valor = x.id } })
  if (propia) parr.poner(propia)
  let revisado = ''
  const w = formulario({ titulo: `Registrar persona: ${que}`, ic: 'user-plus', ancho: 'media', textoGuardar: 'Guardar y usar', secciones: [{ campos: [nombres, apellidos, nac, sx, registra, parr, aviso].filter(Boolean) }],
    guardar: async (v) => {
      const llave = JSON.stringify([v.nombres, v.apellidos, v.fecha_nacimiento])
      if (revisado !== llave) {
        const d = (await conOrigen(await pedir(db.rpc('posibles_duplicados', { p_nombres: v.nombres, p_apellidos: v.apellidos, p_nacimiento: v.fecha_nacimiento })))).filter((x) => !sexo || x.sexo === sexo)
        revisado = llave
        if (d.length) { aviso.replaceChildren(parecidas(d, (f) => { w.limpio(); w.cerrar(); listo(f) }), h('p', { class: 'campo-ayuda' }, 'Si es otra persona, pulsa de nuevo “Guardar y usar”.')); return false }
      }
      const origen = v.parroquia_origen_id, duena = mias.some((x) => x.id === origen) ? origen : propia?.id ?? v.parroquia_id
      const f = await pedir(db.from('feligreses').insert({ ...v, ficha_rapida: true, parroquia_id: duena, es_feligres_local: !origen || origen === duena }).select('id').single())
      listo(await paraElegir(f.id))
      avisar('Persona registrada')
    } })
}

// desde: se abre dentro de un sacramento; al guardar, la persona queda elegida ahí
export async function formularioFeligres(id, alGuardar, desde) {
  const f = id ? (await conRegistro([await pedir(db.from('v_feligreses').select().eq('id', id).single())]))[0] : desde ? { ...partirNombre(desde.texto), sexo: desde.sexo } : {}
  const bautizado = id ? (await pedir(db.rpc('ficha_sacramental', { p_feligres: id }))).bautismo : null
  const T = (i, etiqueta, ic, mas = {}) => campo({ id: i, etiqueta, ic, valor: f[i], ...mas })
  const nac = T('fecha_nacimiento', 'Fecha de nacimiento', 'calendar', { tipo: 'date', requerido: true, atributos: { max: hoy() } })
  const sinFecha = campo({ id: 'sin_fecha', etiqueta: 'No se conoce la fecha', tipo: 'casilla', valor: !!id && !f.fecha_nacimiento && !(desde && f.ficha_rapida) })
  const verFecha = () => { nac.requerir(!sinFecha.valor); if (sinFecha.valor) nac.valor = ''; nac.bloquear(sinFecha.valor) }
  sinFecha.control.addEventListener('change', verFecha); verFecha()
  const depto = autocompletarLugar('departamento', 'Departamento', 'map', 'Ej. Sacatepéquez')
  const llenarDepto = async (m) => { if (m && !depto.valor) depto.valor = await pedir(db.rpc('departamento_de', { p_municipio: m })) }
  const muni = autocompletarLugar('municipio', 'Municipio', 'city', 'Ej. Antigua Guatemala', llenarDepto)
  muni.control.addEventListener('change', () => setTimeout(() => llenarDepto(muni.valor), 200))
  const lugar = autocompletarLugar('lugar_nacimiento', 'Lugar de nacimiento', 'map-pin', 'Ej. Ciudad de Guatemala'), aldea = autocompletarLugar('aldea', 'Aldea / Caserío', 'tree', 'Ej. Santiago Zamora')
  for (const c of [depto, muni, lugar, aldea]) c.valor = f[c.id]
  const registra = id ? null : campoParroquia({ etiqueta: 'Parroquia de registro', valor: desde?.aqui || undefined }), completa = !!id && comoOrigen(f), parroquia = () => registra ? registra.valor : completa ? f.parroquia_origen_id : f.parroquia_id
  const padre = campoFeligres({ id: 'padre_id', etiqueta: 'Padre', ic: 'male', sexo: 'M', parroquia }), madre = campoFeligres({ id: 'madre_id', etiqueta: 'Madre', ic: 'female', sexo: 'F', parroquia })
  if (f.padre_id) padre.poner({ id: f.padre_id, nombre_completo: f.padre_nombre, documento_identidad: f.padre_documento })
  if (f.madre_id) madre.poner({ id: f.madre_id, nombre_completo: f.madre_nombre, documento_identidad: f.madre_documento })
  // Puede ser cualquier parroquia del país, aunque no use el sistema
  const origen = autocompletarParroquia({ id: 'parroquia_origen_id', etiqueta: 'Parroquia de origen (donde fue bautizado)', ayuda: desde && !desde.seBautiza ? 'Escribe su nombre o municipio; déjala vacía si no se sabe.' : undefined })
  if (desde?.seBautiza && !id) { const p = misParroquias('registrar').find((x) => x.id === registra.valor); if (p) origen.poner(p) }
  if (f.parroquia_origen_id) origen.poner({ id: f.parroquia_origen_id, nombre: f.parroquia_origen_nombre })
  if (bautizado) origen.bloquear(true, `La define su bautismo: libro ${bautizado.libro}, folio ${bautizado.folio}, partida ${bautizado.partida}`)
  if (completa) origen.bloquear(true, `Es tu parroquia. Si la persona no pertenece a ella, no guardes y avisa a ${f.parroquia_nombre}.`)
  const aviso = h('div', { class: 'todo-ancho' }), deQuien = completa ? h('p', { class: 'nota-parroquia important-note todo-ancho' }, icono('pen'), ` La registró ${f.parroquia_nombre}. Al guardar, la ficha queda a cargo de tu parroquia y las demás solo podrán consultarla.`) : null
  const pocos = desde && f.ficha_rapida ? h('p', { class: 'nota-parroquia important-note todo-ancho' }, icono('info-circle'), ' Se registró con pocos datos. Completa los que falten: salen en la constancia.') : null
  // Guarda solo lo que cambió, para no borrar lo que otra persona haya corregido mientras tanto
  let version = f.actualizado_en
  const guardarCambios = async (v, campos, otraVez = false) => {
    const mios = Object.fromEntries(Object.entries(v).filter(([k, x]) => !igual(x, f[k])))
    if (completa) mios.parroquia_id = f.parroquia_origen_id
    if (!Object.keys(mios).length) return 'No había cambios que guardar'
    if ((await pedir(db.from('feligreses').update(mios).eq('id', id).eq('actualizado_en', version).select('id'))).length) return completa ? 'Ficha completada: queda a cargo de tu parroquia' : 'Ficha actualizada'
    const [g, hu] = await Promise.all([pedir(db.from('v_feligreses').select().eq('id', id).maybeSingle()), huella(id)]), quien = [hu?.corregido_por, hu?.corregido_parroquia].filter(Boolean).join(', de ') || 'Otra persona'
    if (!g) throw new Fallo('Esta ficha ya no existe: la eliminaron mientras la editabas.')
    if (!editaFicha(g)) throw new Fallo(`${g.parroquia_nombre} ya completó esta ficha y quedó a su cargo. Lo tuyo no se guardó; ahora solo puedes consultarla.`)
    if (igual(g.actualizado_en, version) || otraVez) throw new Fallo('No se pudo guardar. Cierra la ficha y ábrela de nuevo.')
    version = g.actualizado_en
    const ver = (k) => ({ padre_id: g.padre_nombre, madre_id: g.madre_nombre, parroquia_origen_id: g.parroquia_origen_nombre, es_feligres_local: g.es_feligres_local ? 'Sí' : 'No', sexo: g.sexo === 'M' ? 'Masculino' : 'Femenino', fecha_nacimiento: fecha(g.fecha_nacimiento) }[k] ?? g[k]) || 'vacío'
    const chocan = Object.keys(mios).filter((k) => k !== 'parroquia_id' && !igual(g[k], f[k]) && !igual(g[k], mios[k]))
    if (!chocan.length) return guardarCambios(v, campos, true)
    throw new Fallo(`${quien}, cambió lo mismo mientras editabas: ${chocan.map((k) => `${campos.find((x) => x.id === k)?.nodo.querySelector('label')?.textContent.trim() || k} (ahora dice «${ver(k)}»)`).join(', ')}. Si lo tuyo es lo correcto, pulsa «${completa ? 'Completar ficha' : 'Guardar'}» otra vez.`)
  }
  const sx = T('sexo', 'Sexo', 'venus-mars', { tipo: 'select', requerido: true, opciones: { lista: [['M', 'Masculino'], ['F', 'Femenino']], primero: 'Seleccione' } }); if (desde?.sexo) sx.bloquear(true)
  let revisado = false
  const w = formulario({ titulo: id ? (desde ? `Completar ficha: ${desde.que}` : 'Editar feligrés') : desde ? `Nuevo feligrés: ${desde.que}` : 'Nuevo feligrés', ic: id ? 'edit' : 'user-plus', textoGuardar: completa ? 'Completar ficha' : desde ? 'Guardar y usar' : 'Guardar', secciones: [
    { titulo: 'Datos personales', campos: [deQuien, pocos, T('nombres', 'Nombres', 'user', { requerido: true, max: 100 }), T('apellidos', 'Apellidos', 'user', { requerido: true, max: 100 }), nac,
      sx, sinFecha, lugar, T('nacionalidad', 'Nacionalidad', 'flag', { max: 50, valor: id ? f.nacionalidad : 'Guatemalteca' }), aviso].filter(Boolean) },
    { titulo: 'Familia y parroquia', nota: 'El padre y la madre aparecen solos en Matrimonios y en las constancias.', campos: [registra || campo({ id: 'registro', etiqueta: 'Parroquia de registro', ic: 'church', valor: f.parroquia_registro_nombre, bloqueado: true }), origen, padre, madre, completa ? null : T('es_feligres_local', '¿Es feligrés local?', 'check-circle', { tipo: 'select', opciones: [['1', 'Sí'], ['0', 'No']], valor: f.es_feligres_local === false ? '0' : '1' })].filter(Boolean) },
    { titulo: 'Identificación y contacto', campos: [T('documento_identidad', 'Documento', 'id-card', { max: 50 }), T('tipo_documento', 'Tipo de documento', 'tag', { tipo: 'select', opciones: [['DPI', 'DPI'], ['CUI', 'CUI'], ['Pasaporte', 'Pasaporte'], ['Cedula', 'Cédula'], ['Partida', 'Partida']], valor: f.tipo_documento || 'DPI' }),
      T('telefono', 'Teléfono', 'phone', { tipo: 'tel', max: 20 }), T('email', 'Correo', 'envelope', { tipo: 'email', max: 100 }), T('direccion', 'Dirección', 'home', { ancho: 'todo-ancho' }), aldea, muni, depto, T('observaciones', 'Observaciones', 'comment', { tipo: 'area', ancho: 'todo-ancho' })] }],
    guardar: async (v, campos) => {
      delete v.sin_fecha; delete v.registro; if (completa) delete v.es_feligres_local; else v.es_feligres_local = v.es_feligres_local === '1'
      if (bautizado || completa) delete v.parroquia_origen_id
      // En Feligreses se puede corregir un solo dato: sigue por completar hasta que tenga fecha y al menos uno de sus padres
      if (f.ficha_rapida && (desde || (v.fecha_nacimiento && (v.padre_id || v.madre_id)))) v.ficha_rapida = false
      if (!id) {
        const usar = (x) => { w.limpio(); w.cerrar(); if (desde) desde.listo(x); else verFeligres(x.id, alGuardar) }, ver = (...n) => { aviso.replaceChildren(...n); aviso.scrollIntoView({ block: 'center' }) }
        const todos = await conOrigen(await pedir(db.rpc('posibles_duplicados', { p_nombres: v.nombres, p_apellidos: v.apellidos, p_nacimiento: v.fecha_nacimiento, p_dpi: /^(DPI|CUI)$/.test(v.tipo_documento) ? v.documento_identidad : null }))), mismos = todos.filter((x) => x.mismo_dpi)
        if (mismos.length) { ver(mismoDPI(mismos, usar)); return false }
        const d = revisado ? [] : todos.filter((x) => !desde?.sexo || x.sexo === desde.sexo); revisado = true
        if (d.length) { ver(parecidas(d, usar), h('p', { class: 'campo-ayuda' }, `Si es otra persona, pulsa de nuevo “${desde ? 'Guardar y usar' : 'Guardar'}”.`)); return false }
        aviso.replaceChildren()
      }
      if (id) { avisar(await guardarCambios(v, campos)); if (desde) desde.listo(await paraElegir(id)) } else { const { id: nuevo } = await pedir(db.from('feligreses').insert(v).select('id').single()); if (desde) desde.listo(await paraElegir(nuevo)); avisar('Feligrés registrado') }
      alGuardar?.()
    } })
}

export async function verFeligres(id, alCambiar) {
  const [[f], s, hu] = await Promise.all([pedir(db.from('v_feligreses').select().eq('id', id).single()).then((x) => conRegistro([x])), pedir(db.rpc('ficha_sacramental', { p_feligres: id })), huella(id)])
  const editar = editaFicha(f), completa = comoOrigen(f), por = (n, p) => n ? ` por ${[n, p].filter(Boolean).join(', de ')},` : ''
  const cargo = completa ? ` Pertenece a tu parroquia y la registró ${f.parroquia_nombre}. Complétala: al guardar queda a tu cargo y las demás solo la consultan.`
    : editar ? ` Ficha a cargo de tu parroquia: ${f.parroquia_nombre}.${f.parroquia_origen_id && f.parroquia_origen_id !== f.parroquia_id ? ` También puede completarla ${f.parroquia_origen_nombre}; cuando lo haga, quedará a su cargo.` : ''}`
      : ` Solo consulta. La edita ${f.parroquia_nombre}, ${s.bautismo ? 'donde fue bautizado(a)' : f.parroquia_completo_id === f.parroquia_id ? 'su parroquia de origen' : 'que registró la ficha'}.`
  const asiento = (ic, titulo, x, extra) => h('li', { class: x ? '' : 'pendiente' }, icono(ic), h('div', {}, h('strong', {}, titulo), x ? h('span', {}, `${fechaLarga(x.fecha)} · ${x.parroquia} · Libro ${x.libro}, folio ${x.folio}, partida ${x.partida}`) : h('span', {}, 'Sin registro en el sistema'), extra ? h('span', {}, extra) : null))
  const FIN = { viudez: 'Terminó por viudez', nulidad: 'Declarado nulo', disolucion: 'Vínculo disuelto' }
  const w = ventana({ titulo: f.nombre_completo, ic: 'user', contenido: [
    h('p', { class: 'nota-parroquia important-note' }, icono(editar ? 'pen' : 'lock'), cargo),
    datos([['Nacimiento', f.fecha_nacimiento ? `${fechaLarga(f.fecha_nacimiento)} (${edadEn(f.fecha_nacimiento, hoy())})` : 'No se conoce'], ['Lugar', f.lugar_nacimiento], ['Sexo', f.sexo === 'M' ? 'Masculino' : 'Femenino'], ['Nacionalidad', f.nacionalidad],
      ['Documento', f.documento_identidad && `${f.tipo_documento} ${f.documento_identidad}`], ['Padre', f.padre_nombre], ['Madre', f.madre_nombre], ['Parroquia de origen', f.parroquia_origen_nombre], ['Parroquia de registro', f.parroquia_registro_nombre], ['Teléfono', f.telefono], ['Correo', f.email],
      ['Dirección', [f.direccion, f.aldea, f.municipio, f.departamento].filter(Boolean).join(', ')], ['Observaciones', f.observaciones]]),
    h('h3', { class: 'subtitulo' }, 'Sacramentos'), h('ul', { class: 'linea-vida' }, asiento('water', 'Bautismo', s.bautismo), asiento('dove', 'Confirmación', s.confirmacion),
      s.bodas.length ? s.bodas.map((b) => asiento('ring', `Matrimonio con ${b.conyuge}`, b, b.fin_vinculo && `${FIN[b.fin_vinculo]} el ${fechaLarga(b.fin_vinculo_fecha)}`)) : asiento('ring', 'Matrimonio', null)),
    hu ? h('p', { class: 'huella' }, icono('history'), ` Registrada${por(hu.registrado_por, f.parroquia_registro_nombre)} el ${fechaHora(hu.registrado_en)}`, hu.correcciones ? ` · ${hu.correcciones > 1 ? `Corregida ${hu.correcciones} veces; la última` : 'Corregida'}${por(hu.corregido_por, hu.corregido_parroquia)} el ${fechaHora(hu.corregido_en)}` : '') : null],
    pie: [boton('Cerrar', { clase: 'secundario', alPulsar: () => w.cerrar() }), editar ? boton(completa ? 'Completar' : 'Editar', { ic: 'edit', alPulsar: () => { w.cerrar(); formularioFeligres(id, alCambiar) } }) : null] })
}
export async function eliminarFeligres(f, listo) {
  if (!await confirmar({ titulo: 'Eliminar feligrés', texto: [`Se eliminará la ficha de ${f.nombre_completo}.`, 'Solo es posible si no figura en ningún sacramento ni como padre, madre, padrino o testigo.'], si: 'Eliminar', peligro: true })) return
  try { const r = await pedir(db.from('feligreses').delete().eq('id', f.id).select('id')); if (!r.length) throw new Error('No tienes permiso para eliminar esta ficha.'); avisar('Ficha eliminada'); listo() } catch (e) { avisar(e.message, 'error') }
}
