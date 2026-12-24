// Feligreses: buscar, registrar al vuelo, ficha completa. Se usa en la pantalla de feligreses y en los libros.
import { h, db, pedir, yo, puede, puedeAqui, parroquiaDeTrabajo, misParroquias, opcionesParroquia, avisar, fecha, fechaLarga, edadEn, hoy, icono, vacio } from './nucleo.js'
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
// parroquia: función que dice en qué parroquia se está trabajando, para proponerla en el registro rápido
// bautizado: el dato saldrá en su constancia, así que se pregunta en vez de proponerlo
export const campoFeligres = ({ sexo, parroquia, bautizado, ...op }) => autocompletar({
  marcador: 'Escribe nombre, apellido o documento', buscar: buscarFeligreses, pintar: pintarFeligres,
  prohibido: sexo ? (f) => f.sexo !== sexo && SOLO[sexo] : null,
  crear: puedeAqui('registrar') ? (texto, listo) => registroRapido({ texto, sexo, que: op.etiqueta, listo, bautizado, aqui: parroquia?.() }) : null, ...op,
})

// Se llena con la parroquia de trabajo; fija si solo hay una
export function campoParroquia({ permiso = 'registrar', etiqueta = 'Parroquia', valor, ...op } = {}) {
  const mias = misParroquias(permiso), c = campo({ id: 'parroquia_id', etiqueta, ic: 'church', tipo: 'select', requerido: true, opciones: { lista: opcionesParroquia(mias), primero: mias.length === 1 ? undefined : 'Seleccione' }, ...op })
  c.valor = valor ?? (mias.find((p) => p.id === parroquiaDeTrabajo()?.id) || (mias.length === 1 ? mias[0] : null))?.id ?? ''
  if (mias.length === 1) c.bloquear(true)
  return c
}

const parecidas = (lista, usar) => h('div', { class: 'parecidas' }, h('p', {}, h('strong', {}, 'Ya hay personas parecidas. '), 'Si es una de ellas, elígela para no duplicar su ficha:'),
  lista.map((f) => { const [a, b] = pintarFeligres(f); return h('button', { type: 'button', onclick: () => usar(f) }, h('strong', {}, a), h('small', {}, b)) }))

function registroRapido({ texto, sexo, que, listo, aqui, bautizado }) {
  const p = texto.split(/\s+/).filter(Boolean), corte = p.length >= 4 ? 2 : 1
  const nombres = campo({ id: 'nombres', etiqueta: 'Nombres', ic: 'user', requerido: true, max: 100, valor: p.slice(0, corte).join(' ') })
  const apellidos = campo({ id: 'apellidos', etiqueta: 'Apellidos', ic: 'user', requerido: true, max: 100, valor: p.slice(corte).join(' ') })
  const nac = campo({ id: 'fecha_nacimiento', etiqueta: 'Fecha de nacimiento', ic: 'calendar', tipo: 'date', ayuda: 'Déjala vacía si no se conoce', atributos: { max: hoy() } })
  const sx = campo({ id: 'sexo', etiqueta: 'Sexo', ic: 'venus-mars', tipo: 'select', requerido: true, opciones: { lista: [['M', 'Masculino'], ['F', 'Femenino']], primero: 'Seleccione' }, valor: sexo || '' })
  if (sexo) sx.bloquear(true)
  // Se propone la parroquia donde se trabaja, pero puede ser cualquiera del país. La ficha la edita esa parroquia si es de las tuyas; si no, la que registra.
  const mias = misParroquias('registrar'), propia = mias.find((x) => x.id === aqui) || (mias.length === 1 ? mias[0] : null), aviso = h('div', { class: 'todo-ancho' })
  const registra = propia ? null : campoParroquia({ etiqueta: 'Parroquia de registro' })
  const parr = autocompletarParroquia({ id: 'parroquia_origen_id', etiqueta: bautizado ? 'Parroquia de origen (donde fue bautizado)' : 'Parroquia de origen', ancho: 'todo-ancho',
    ayuda: bautizado ? 'Escribe su nombre o municipio. Sale en la constancia; déjala vacía si no se sabe.' : propia ? 'Es la tuya. Si pertenece a otra, escribe su nombre o municipio.' : 'Escribe su nombre o municipio.',
    alElegir: (x) => { if (registra && x && mias.some((m) => m.id === x.id)) registra.valor = x.id } })
  if (propia && !bautizado) parr.poner(propia)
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
      const f = await pedir(db.from('feligreses').insert({ ...v, parroquia_id: duena, es_feligres_local: !origen || origen === duena }).select('id').single())
      listo((await pedir(db.from('v_feligreses').select('id,nombre_completo,documento_identidad,fecha_nacimiento,sexo,padre_nombre,madre_nombre,parroquia_nombre').eq('id', f.id).single())))
      avisar('Persona registrada')
    } })
}

export async function formularioFeligres(id, alGuardar) {
  const f = id ? (await conRegistro([await pedir(db.from('v_feligreses').select().eq('id', id).single())]))[0] : {}
  const bautizado = id ? (await pedir(db.rpc('ficha_sacramental', { p_feligres: id }))).bautismo : null
  const T = (i, etiqueta, ic, mas = {}) => campo({ id: i, etiqueta, ic, valor: f[i], ...mas })
  const nac = T('fecha_nacimiento', 'Fecha de nacimiento', 'calendar', { tipo: 'date', requerido: true, atributos: { max: hoy() } })
  const sinFecha = campo({ id: 'sin_fecha', etiqueta: 'No se conoce la fecha', tipo: 'casilla', valor: !!id && !f.fecha_nacimiento })
  const verFecha = () => { nac.requerir(!sinFecha.valor); if (sinFecha.valor) nac.valor = ''; nac.bloquear(sinFecha.valor) }
  sinFecha.control.addEventListener('change', verFecha); verFecha()
  const depto = autocompletarLugar('departamento', 'Departamento', 'map', 'Ej. Sacatepéquez')
  const llenarDepto = async (m) => { if (m && !depto.valor) depto.valor = await pedir(db.rpc('departamento_de', { p_municipio: m })) }
  const muni = autocompletarLugar('municipio', 'Municipio', 'city', 'Ej. Antigua Guatemala', llenarDepto)
  muni.control.addEventListener('change', () => setTimeout(() => llenarDepto(muni.valor), 200))
  const lugar = autocompletarLugar('lugar_nacimiento', 'Lugar de nacimiento', 'map-pin', 'Ej. Ciudad de Guatemala'), aldea = autocompletarLugar('aldea', 'Aldea / Caserío', 'tree', 'Ej. Santiago Zamora')
  for (const c of [depto, muni, lugar, aldea]) c.valor = f[c.id]
  const registra = id ? null : campoParroquia({ etiqueta: 'Parroquia de registro' }), parroquia = () => registra ? registra.valor : f.parroquia_id
  const padre = campoFeligres({ id: 'padre_id', etiqueta: 'Padre', ic: 'male', sexo: 'M', parroquia }), madre = campoFeligres({ id: 'madre_id', etiqueta: 'Madre', ic: 'female', sexo: 'F', parroquia })
  if (f.padre_id) padre.poner({ id: f.padre_id, nombre_completo: f.padre_nombre, documento_identidad: f.padre_documento })
  if (f.madre_id) madre.poner({ id: f.madre_id, nombre_completo: f.madre_nombre, documento_identidad: f.madre_documento })
  // Puede ser cualquier parroquia del país, aunque no use el sistema
  const origen = autocompletarParroquia({ id: 'parroquia_origen_id', etiqueta: 'Parroquia de origen (donde fue bautizado)' })
  if (f.parroquia_origen_id) origen.poner({ id: f.parroquia_origen_id, nombre: f.parroquia_origen_nombre })
  if (bautizado) origen.bloquear(true, `La define su bautismo: libro ${bautizado.libro}, folio ${bautizado.folio}, partida ${bautizado.partida}`)
  const aviso = h('div', { class: 'todo-ancho' })
  let revisado = !!id
  const w = formulario({ titulo: id ? 'Editar feligrés' : 'Nuevo feligrés', ic: id ? 'edit' : 'user-plus', secciones: [
    { titulo: 'Datos personales', campos: [T('nombres', 'Nombres', 'user', { requerido: true, max: 100 }), T('apellidos', 'Apellidos', 'user', { requerido: true, max: 100 }), nac,
      T('sexo', 'Sexo', 'venus-mars', { tipo: 'select', requerido: true, opciones: { lista: [['M', 'Masculino'], ['F', 'Femenino']], primero: 'Seleccione' } }), sinFecha, lugar, T('nacionalidad', 'Nacionalidad', 'flag', { max: 50, valor: id ? f.nacionalidad : 'Guatemalteca' }), aviso] },
    { titulo: 'Familia y parroquia', nota: 'El padre y la madre aparecen solos en Matrimonios y en las constancias.', campos: [registra || campo({ id: 'registro', etiqueta: 'Parroquia de registro', ic: 'church', valor: f.parroquia_registro_nombre, bloqueado: true }), origen, padre, madre, T('es_feligres_local', '¿Es feligrés local?', 'check-circle', { tipo: 'select', opciones: [['1', 'Sí'], ['0', 'No']], valor: f.es_feligres_local === false ? '0' : '1' })] },
    { titulo: 'Identificación y contacto', campos: [T('documento_identidad', 'Documento', 'id-card', { max: 50 }), T('tipo_documento', 'Tipo de documento', 'tag', { tipo: 'select', opciones: [['DPI', 'DPI'], ['CUI', 'CUI'], ['Pasaporte', 'Pasaporte'], ['Cedula', 'Cédula'], ['Partida', 'Partida']], valor: f.tipo_documento || 'DPI' }),
      T('telefono', 'Teléfono', 'phone', { tipo: 'tel', max: 20 }), T('email', 'Correo', 'envelope', { tipo: 'email', max: 100 }), T('direccion', 'Dirección', 'home', { ancho: 'todo-ancho' }), aldea, muni, depto, T('observaciones', 'Observaciones', 'comment', { tipo: 'area', ancho: 'todo-ancho' })] }],
    guardar: async (v) => {
      delete v.sin_fecha; delete v.registro; v.es_feligres_local = v.es_feligres_local === '1'
      if (bautizado) delete v.parroquia_origen_id
      if (!revisado) {
        const d = await conOrigen(await pedir(db.rpc('posibles_duplicados', { p_nombres: v.nombres, p_apellidos: v.apellidos, p_nacimiento: v.fecha_nacimiento }))); revisado = true
        if (d.length) { aviso.replaceChildren(parecidas(d, (x) => { w.limpio(); w.cerrar(); verFeligres(x.id, alGuardar) }), h('p', { class: 'campo-ayuda' }, 'Si es otra persona, pulsa de nuevo “Guardar”.')); aviso.scrollIntoView({ block: 'center' }); return false }
      }
      if (id) await pedir(db.from('feligreses').update(v).eq('id', id).select('id').single()); else await pedir(db.from('feligreses').insert(v))
      avisar(id ? 'Ficha actualizada' : 'Feligrés registrado'); alGuardar?.()
    } })
}

export async function verFeligres(id, alCambiar) {
  const [[f], s] = await Promise.all([pedir(db.from('v_feligreses').select().eq('id', id).single()).then((x) => conRegistro([x])), pedir(db.rpc('ficha_sacramental', { p_feligres: id }))])
  const editar = puede('registrar', f.parroquia_id)
  const asiento = (ic, titulo, x, extra) => h('li', { class: x ? '' : 'pendiente' }, icono(ic), h('div', {}, h('strong', {}, titulo), x ? h('span', {}, `${fechaLarga(x.fecha)} · ${x.parroquia} · Libro ${x.libro}, folio ${x.folio}, partida ${x.partida}`) : h('span', {}, 'Sin registro en el sistema'), extra ? h('span', {}, extra) : null))
  const FIN = { viudez: 'Terminó por viudez', nulidad: 'Declarado nulo', disolucion: 'Vínculo disuelto' }
  const w = ventana({ titulo: f.nombre_completo, ic: 'user', contenido: [
    h('p', { class: 'nota-parroquia important-note' }, icono(editar ? 'pen' : 'lock'), editar ? ` Ficha a cargo de tu parroquia: ${f.parroquia_nombre}` : ` Solo consulta. La edita ${f.parroquia_nombre}, ${s.bautismo ? 'donde fue bautizado(a)' : 'que registró la ficha'}.`),
    datos([['Nacimiento', f.fecha_nacimiento ? `${fechaLarga(f.fecha_nacimiento)} (${edadEn(f.fecha_nacimiento, hoy())})` : 'No se conoce'], ['Lugar', f.lugar_nacimiento], ['Sexo', f.sexo === 'M' ? 'Masculino' : 'Femenino'], ['Nacionalidad', f.nacionalidad],
      ['Documento', f.documento_identidad && `${f.tipo_documento} ${f.documento_identidad}`], ['Padre', f.padre_nombre], ['Madre', f.madre_nombre], ['Parroquia de origen', f.parroquia_origen_nombre], ['Parroquia de registro', f.parroquia_registro_nombre], ['Teléfono', f.telefono], ['Correo', f.email],
      ['Dirección', [f.direccion, f.aldea, f.municipio, f.departamento].filter(Boolean).join(', ')], ['Observaciones', f.observaciones]]),
    h('h3', { class: 'subtitulo' }, 'Sacramentos'), h('ul', { class: 'linea-vida' }, asiento('water', 'Bautismo', s.bautismo), asiento('dove', 'Confirmación', s.confirmacion),
      s.bodas.length ? s.bodas.map((b) => asiento('ring', `Matrimonio con ${b.conyuge}`, b, b.fin_vinculo && `${FIN[b.fin_vinculo]} el ${fechaLarga(b.fin_vinculo_fecha)}`)) : asiento('ring', 'Matrimonio', null))],
    pie: [boton('Cerrar', { clase: 'secundario', alPulsar: () => w.cerrar() }), editar ? boton('Editar', { ic: 'edit', alPulsar: () => { w.cerrar(); formularioFeligres(id, alCambiar) } }) : null] })
}
export async function eliminarFeligres(f, listo) {
  if (!await confirmar({ titulo: 'Eliminar feligrés', texto: [`Se eliminará la ficha de ${f.nombre_completo}.`, 'Solo es posible si no figura en ningún sacramento ni como padre, madre, padrino o testigo.'], si: 'Eliminar', peligro: true })) return
  try { const r = await pedir(db.from('feligreses').delete().eq('id', f.id).select('id')); if (!r.length) throw new Error('No tienes permiso para eliminar esta ficha.'); avisar('Ficha eliminada'); listo() } catch (e) { avisar(e.message, 'error') }
}
