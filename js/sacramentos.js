// Los tres libros (bautismos, confirmaciones y matrimonios) comparten esta lógica
import { h, db, pedir, yo, puede, puedeAlguna, puedeAqui, parroquiaDeTrabajo, misParroquias, opcionesParroquia, avisar, fecha, fechaLarga, edadEn, hoy, icono, parametro, CARGOS_CLERO, REGIMEN, fechaHora } from './nucleo.js'
import { campo, listado, accion, formulario, ventana, boton, datos, confirmar, buscarPalabras, autocompletarClerigo } from './componentes.js'
import { campoFeligres, campoParroquia, editaFicha } from './personas.js'
import { pedirConstancia } from './constancia.js'

export const LIBROS = {
  bautismo: { tabla: 'bautismos', fecha: 'fecha_bautismo', hora: 'hora_bautismo', libro: 'Libro de bautismos', nombre: 'Bautismo', nuevo: 'Nuevo bautismo', persona: 'Bautizado(a)', ic: 'water', vacio: 'No hay bautismos registrados' },
  confirmacion: { tabla: 'confirmaciones', fecha: 'fecha_confirmacion', hora: 'hora_confirmacion', libro: 'Libro de confirmaciones', nombre: 'Confirmación', nuevo: 'Nueva confirmación', persona: 'Confirmado(a)', ic: 'dove', vacio: 'No hay confirmaciones registradas' },
  boda: { tabla: 'bodas', fecha: 'fecha_boda', hora: 'hora_boda', libro: 'Libro de matrimonios', nombre: 'Matrimonio', nuevo: 'Nuevo matrimonio', persona: 'Contrayentes', ic: 'ring', vacio: 'No hay matrimonios registrados' },
}
const partida = (x) => `${x.libro_numero} / ${x.folio_numero} / ${x.partida_numero}`
const FIN = { viudez: 'Viudez', nulidad: 'Nulidad', disolucion: 'Disolución' }

export async function pantallaLibro(tipo, cuerpo) {
  const L = LIBROS[tipo]
  const filtros = [campo({ id: 'buscar', etiqueta: 'Buscar (nombre, libro, partida)', tipo: 'search', marcador: 'Ej. Juan Pérez', ancho: 'crece' }), campo({ id: 'desde', etiqueta: 'Fecha desde', tipo: 'date' }), campo({ id: 'hasta', etiqueta: 'Fecha hasta', tipo: 'date' })]
  const enParroquia = yo.parroquias.length > 1 ? campo({ id: 'parroquia', etiqueta: 'Parroquia', tipo: 'select', opciones: { lista: opcionesParroquia(yo.parroquias), primero: 'Todas' }, valor: parroquiaDeTrabajo()?.id ?? '' }) : null
  if (enParroquia) filtros.push(enParroquia)
  filtros.push(autocompletarClerigo({ id: 'celebrante', etiqueta: 'Celebrante', ic: null, marcador: 'Todos', inactivos: true }),
    campo({ id: 'estado', etiqueta: 'Estado', tipo: 'select', opciones: [['', 'Vigentes'], ['anulados', 'Anulados']] }))
  const columnas = [{ titulo: 'Fecha', valor: (x) => fecha(x.fecha), clase: 'corta' },
    ...(tipo === 'boda' ? [{ titulo: 'Esposo', valor: (x) => h('strong', {}, x.esposo_nombre) }, { titulo: 'Esposa', valor: (x) => h('strong', {}, x.esposa_nombre) }] : [{ titulo: L.persona, valor: (x) => h('strong', {}, x.feligres_nombre) }]),
    { titulo: 'Libro / Folio / Partida', valor: partida, clase: 'corta' }, ...(yo.parroquias.length > 1 ? [{ titulo: 'Parroquia', valor: (x) => x.parroquia_nombre }] : []), { titulo: 'Celebrante', valor: (x) => x.celebrante_nombre },
    { titulo: 'Acciones', clase: 'acciones', valor: (x) => h('div', { class: 'grupo-acciones' }, accion('Ver detalle', 'eye', () => ver(tipo, x.id, lista.cargar)),
      !x.anulado_en && puede('registrar', x.parroquia_id) ? accion('Editar', 'edit', () => formularioLibro(tipo, x.id, lista.cargar)) : null,
      !x.anulado_en && puede('constancia', x.parroquia_id) ? accion('Generar constancia', 'file-pdf', () => pedirConstancia(tipo, x)) : null,
      !x.anulado_en && puede('anular', x.parroquia_id) ? accion('Anular', 'ban', () => anular(tipo, x, lista.cargar), 'peligro') : null) }]
  const lista = listado({ titulo: L.libro, ic: L.ic, filtros, alLimpiar: () => { if (enParroquia) enParroquia.valor = parroquiaDeTrabajo()?.id ?? '' }, columnas, vacioTexto: L.vacio, clasificar: (x) => x.anulado_en ? 'anulado' : '', consulta: (f, a, b) => {
    let q = db.from('v_' + L.tabla).select('*', { count: 'exact' })
    q = f.estado ? q.not('anulado_en', 'is', null) : q.is('anulado_en', null)
    if (f.desde) q = q.gte('fecha', f.desde); if (f.hasta) q = q.lte('fecha', f.hasta)
    if (f.parroquia) q = q.eq('parroquia_id', f.parroquia); if (f.celebrante) q = q.eq('celebrante_id', f.celebrante)
    return pedir(buscarPalabras(q, f.buscar).order('fecha', { ascending: false }).order('id', { ascending: false }).range(a, b))
  } })
  cuerpo.append(h('div', { class: 'barra-acciones' }, puedeAqui('registrar') ? boton(L.nuevo, { ic: 'plus', alPulsar: () => formularioLibro(tipo, null, lista.cargar) }) : h('p', { class: 'nota-parroquia important-note' }, icono('eye'), puedeAlguna('registrar') ? ` En ${parroquiaDeTrabajo().nombre} solo consultas. Para registrar, cambia de parroquia arriba.` : ' Tu cargo permite consultar estos registros, no modificarlos.')), lista.nodo)
  await lista.cargar(1)
  if (parametro('action') === 'nuevo' && puedeAqui('registrar')) { history.replaceState(null, '', location.pathname); formularioLibro(tipo, null, lista.cargar) }
  if (parametro('ver')) { const id = parametro('ver'); history.replaceState(null, '', location.pathname); ver(tipo, id, lista.cargar) }
}

// ---------- Registrar y corregir ----------
async function formularioLibro(tipo, id, alGuardar) {
  const L = LIBROS[tipo], x = id ? await pedir(db.from('v_' + L.tabla).select().eq('id', id).single()) : {}
  const T = (i, etiqueta, ic, mas = {}) => campo({ id: i, etiqueta, ic, valor: x[i], ...mas })
  // Celebrante y párroco se llenan solos con el párroco de la parroquia elegida (se pueden cambiar)
  const celebrante = autocompletarClerigo({ id: 'celebrante_id', etiqueta: 'Celebrante', requerido: true, parroquia: () => parroquia.valor }), parroco = autocompletarClerigo({ id: 'parroco_cargo_id', etiqueta: 'Párroco que firma', ic: 'signature', requerido: true, parroquia: () => parroquia.valor })
  if (id) { celebrante.poner({ id: x.celebrante_id, nombre_completo: x.celebrante_nombre }); parroco.poner({ id: x.parroco_cargo_id, nombre_completo: x.parroco_nombre }) }
  const parroquia = campoParroquia({ valor: x.parroquia_id })
  const campoPersona = (op) => campoFeligres({ parroquia: () => parroquia.valor, ...op })
  const pista = h('div', { class: 'todo-ancho pista-libro important-note', hidden: true })
  const libro = T('libro_numero', 'Libro', 'book', { requerido: true, max: 20 }), folio = T('folio_numero', 'Folio', 'book-open', { requerido: true, max: 20 }), acta = T('partida_numero', 'Partida', 'hashtag', { requerido: true, max: 20 })
  const alElegirParroquia = async () => {
    const p = yo.parroquias.find((q) => q.id === parroquia.valor); pista.hidden = true
    if (!p) return
    // Al cambiar de parroquia no debe quedar el párroco de la anterior
    const c = p.parroco_id ? { id: p.parroco_id, nombre_completo: p.parroco_nombre } : null
    celebrante.poner(c); parroco.poner(c); celebrante.ayuda(c ? '' : 'Esta parroquia no tiene párroco asignado')
    const u = await pedir(db.rpc('siguiente_partida', { p_tipo: tipo, p_parroquia: p.id })).catch(() => null)
    if (u && !id) { pista.hidden = false; pista.replaceChildren(icono('info-circle'), ` Último asiento: libro ${u.libro}, folio ${u.folio}, partida ${u.partida}. `, u.siguiente ? h('button', { type: 'button', class: 'enlace', onclick: () => { libro.valor = u.libro; folio.valor = u.folio; acta.valor = u.siguiente } }, `Usar libro ${u.libro}, folio ${u.folio}, partida ${u.siguiente}`) : '') }
  }
  parroquia.control.addEventListener('change', alElegirParroquia)
  const cuando = T(L.fecha, `Fecha de ${L.nombre.toLowerCase()}`, 'calendar', { tipo: 'date', requerido: true, atributos: { max: hoy() } }), hora = T(L.hora, 'Hora (opcional)', 'clock', { tipo: 'time', valor: x[L.hora]?.slice(0, 5) })
  const asiento = { titulo: 'Asiento en el libro', campos: [parroquia, pista, libro, folio, acta, cuando, hora] }, ministros = { titulo: 'Ministros', nota: 'Se llenan con el párroco actual de la parroquia. Cámbialos si celebró otra persona.', campos: [celebrante, parroco] }
  const notas = { campos: [T('observaciones', 'Observaciones', 'comment', { tipo: 'area', ancho: 'todo-ancho' })] }
  let secciones, revisar = async () => []

  if (tipo === 'boda') {
    const fijo = (i, etiqueta, ic) => campo({ id: i, etiqueta, ic, bloqueado: true, valor: x[i.replace('_id', '_nombre')], marcador: 'Se llena con la ficha' })
    const de = {}
    // Los esposos y sus padres no pueden ser testigos: se avisa al elegirlos, en cualquier orden
    const familia = id ? { esposo: [x.esposo_id, x.padre_esposo_id, x.madre_esposo_id], esposa: [x.esposa_id, x.padre_esposa_id, x.madre_esposa_id] } : {}, testigos = []
    const SON = { esposo: ['el esposo', 'el padre del esposo', 'la madre del esposo'], esposa: ['la esposa', 'el padre de la esposa', 'la madre de la esposa'] }
    const parentesco = (q) => { for (const [quien, ids] of Object.entries(familia)) { const i = ids.indexOf(q); if (i >= 0) return SON[quien][i] } return '' }
    const revisarTestigos = () => testigos.forEach((t) => { const es = t.valor && parentesco(t.valor); if (es) { const n = t.datos.nombre_completo; t.poner(null); t.error(`${n} es ${es} y no puede ser testigo.`) } })
    const contrayente = (quien, sexo, etiqueta) => {
      const padre = fijo(`padre_${quien}_id`, `Padre ${quien === 'esposo' ? 'del esposo' : 'de la esposa'}`, 'male'), madre = fijo(`madre_${quien}_id`, `Madre ${quien === 'esposo' ? 'del esposo' : 'de la esposa'}`, 'female')
      de[quien] = [padre, madre]
      const c = campoPersona({ id: `${quien}_id`, etiqueta, ic: sexo === 'M' ? 'male' : 'female', sexo, completa: true, requerido: true, alElegir: async (f) => {
        padre.valor = madre.valor = ''; padre.ayuda(''); c.ayuda(''); familia[quien] = f ? [f.id] : []
        if (!f) return
        const [g, s] = await Promise.all([pedir(db.from('v_feligreses').select('id,parroquia_id,parroquia_origen_id,parroquia_nombre,padre_id,padre_nombre,padre_documento,madre_id,madre_nombre,madre_documento').eq('id', f.id).single()), pedir(db.rpc('ficha_sacramental', { p_feligres: f.id }))])
        if (c.valor !== f.id) return
        const casado = s.bodas.find((b) => !b.fin_vinculo && b.id !== Number(id))
        if (casado) { c.poner(null); c.error(`${f.nombre_completo} ya tiene un matrimonio registrado en ${casado.parroquia} el ${fecha(casado.fecha)}. No puede volver a casarse mientras ese vínculo siga vigente.`); return }
        familia[quien] = [f.id, g.padre_id, g.madre_id].map((q) => q ?? -1); revisarTestigos()
        const con = (n, d) => n ? n + (d ? ` - ${d}` : '') : ''
        padre.valor = con(g.padre_nombre, g.padre_documento); madre.valor = con(g.madre_nombre, g.madre_documento)
        if (!g.padre_nombre && !g.madre_nombre) padre.ayuda(editaFicha(g) ? 'Su ficha no tiene padres. Agrégalos en Feligreses.' : `Su ficha no tiene padres. La edita ${g.parroquia_nombre}.`)
        c.ayuda(s.bautismo ? `Bautizado(a) en ${s.bautismo.parroquia} (libro ${s.bautismo.libro}, folio ${s.bautismo.folio}, partida ${s.bautismo.partida})` : 'No consta su bautismo en el sistema: pide la constancia de su parroquia')
      } })
      if (id) c.poner({ id: x[`${quien}_id`], nombre_completo: x[`${quien}_nombre`], documento_identidad: x[`${quien}_documento`] })
      return c
    }
    const esposo = contrayente('esposo', 'M', 'Esposo'), esposa = contrayente('esposa', 'F', 'Esposa')
    const testigo = (n) => { const c = campoPersona({ id: `testigo${n}_id`, etiqueta: `Testigo ${n}`, ic: 'user', requerido: true, prohibido: (f) => parentesco(f.id) ? `Es ${parentesco(f.id)} y no puede ser testigo` : testigos.some((t) => t !== c && t.valor === f.id) ? 'Ya es el otro testigo' : '' }); if (id) c.poner({ id: x[`testigo${n}_id`], nombre_completo: x[`testigo${n}_nombre`] }); testigos.push(c); return c }
    secciones = [{ titulo: 'Contrayentes', nota: 'Los padres vienen de la ficha de cada uno y no se escriben aquí.', campos: [esposo, esposa, de.esposo[0], de.esposa[0], de.esposo[1], de.esposa[1]] }, { titulo: 'Testigos', nota: 'Dos personas distintas. No pueden ser los esposos ni sus padres.', campos: [testigo(1), testigo(2)] }, asiento, ministros,
      { campos: [T('regimen_matrimonial', 'Régimen matrimonial', 'balance-scale', { tipo: 'select', ancho: 'todo-ancho', opciones: Object.entries(REGIMEN), valor: x.regimen_matrimonial || 'no_indican' }), ...notas.campos] }]
  } else {
    const ficha = h('div', { class: 'todo-ancho ficha-persona', hidden: true })
    let padres = []
    const persona = campoPersona({ id: 'feligres_id', etiqueta: L.persona, ic: 'user', completa: true, seBautiza: tipo === 'bautismo', requerido: true, ancho: 'todo-ancho', alElegir: async (f) => {
      ficha.hidden = true; padres = []
      if (!f) return
      const [g, s] = await Promise.all([pedir(db.from('v_feligreses').select('id,fecha_nacimiento,padre_id,madre_id,padre_nombre,madre_nombre,parroquia_origen_nombre').eq('id', f.id).single()), pedir(db.rpc('ficha_sacramental', { p_feligres: f.id }))])
      if (persona.valor !== f.id) return
      const ya = s[tipo]
      if (ya && ya.id !== Number(id)) { persona.poner(null); persona.error(`${f.nombre_completo} ya tiene ${tipo === 'bautismo' ? 'un bautismo' : 'una confirmación'} en ${ya.parroquia} (libro ${ya.libro}, folio ${ya.folio}, partida ${ya.partida}).`); return }
      padres = [g.padre_id, g.madre_id].filter(Boolean)
      ficha.replaceChildren(datos([['Nacimiento', g.fecha_nacimiento ? fechaLarga(g.fecha_nacimiento) : 'No se conoce'], ['Padre', g.padre_nombre || 'No registrado'], ['Madre', g.madre_nombre || 'No registrada'],
        tipo === 'confirmacion' ? ['Bautizado(a) en', s.bautismo ? `${s.bautismo.parroquia}, libro ${s.bautismo.libro}, folio ${s.bautismo.folio}, partida ${s.bautismo.partida}` : `${g.parroquia_origen_nombre || 'No consta'} (sin asiento en el sistema)`] : null])); ficha.hidden = false
    } })
    if (id) { persona.poner({ id: x.feligres_id, nombre_completo: x.feligres_nombre, documento_identidad: x.feligres_documento }); persona.bloquear(true, 'La persona del asiento no se cambia. Si es un error, anula el asiento y regístralo de nuevo.')
      ficha.replaceChildren(datos([['Nacimiento', x.feligres_fecha_nacimiento ? fechaLarga(x.feligres_fecha_nacimiento) : 'No se conoce'], ['Padre', x.padre_nombre || 'No registrado'], ['Madre', x.madre_nombre || 'No registrada']])); ficha.hidden = false }
    const padrino = campoPersona({ id: 'padrino_id', etiqueta: 'Padrino (opcional)', ic: 'male', sexo: 'M' }), madrina = campoPersona({ id: 'madrina_id', etiqueta: 'Madrina (opcional)', ic: 'female', sexo: 'F' })
    if (x.padrino_id) padrino.poner({ id: x.padrino_id, nombre_completo: x.padrino_nombre }); if (x.madrina_id) madrina.poner({ id: x.madrina_id, nombre_completo: x.madrina_nombre })
    secciones = [{ titulo: L.persona, campos: [persona, ficha] }, asiento, ministros, { titulo: 'Padrinos', campos: [padrino, madrina] }, notas]
    revisar = async (v) => [v.padrino_id, v.madrina_id].some((q) => q && padres.includes(q)) ? ['El padre o la madre no puede ser padrino o madrina de su propio hijo (canon 874 §1, 5.º).'] : []
  }
  formulario({ titulo: id ? `Corregir ${L.nombre.toLowerCase()}` : L.nuevo, ic: id ? 'edit' : L.ic, secciones, guardar: async (v) => {
    const avisos = await revisar(v)
    if (avisos.length && !await confirmar({ titulo: 'Revisa antes de guardar', texto: avisos, si: 'Guardar de todos modos', no: 'Volver' })) return false
    for (const k of Object.keys(v)) if (/^(padre|madre)_espos/.test(k)) delete v[k]
    if (id && tipo !== 'boda') delete v.feligres_id
    if (id) await pedir(db.from(L.tabla).update(v).eq('id', id).select('id').single()); else await pedir(db.from(L.tabla).insert(v))
    avisar(id ? 'Corrección guardada' : `${L.nombre} registrad${tipo === 'confirmacion' ? 'a' : 'o'}`); alGuardar?.()
  } })
  if (!id && parroquia.valor) alElegirParroquia()
}

// ---------- Detalle ----------
async function ver(tipo, id, alCambiar) {
  const L = LIBROS[tipo]
  let x
  try { x = await pedir(db.from('v_' + L.tabla).select().eq('id', id).single()) } catch { avisar('Ese registro no existe o no está a tu alcance.', 'error'); return }
  const [s, hu] = await Promise.all([tipo === 'bautismo' && !x.anulado_en ? pedir(db.rpc('ficha_sacramental', { p_feligres: x.feligres_id })) : null, pedir(db.rpc('huella_asiento', { p_tipo: tipo, p_id: x.id })).catch(() => null)])
  const por = (n) => n ? ` por ${n}` : ''
  const comunes = [['Libro / Folio / Partida', partida(x)], ['Fecha', fechaLarga(x.fecha) + (x.hora ? `, ${x.hora.slice(0, 5)}` : '')], ['Parroquia', x.parroquia_nombre], ['Celebrante', `${x.celebrante_nombre} (${CARGOS_CLERO[x.celebrante_cargo]})`], ['Párroco que firma', x.parroco_nombre]]
  const contenido = [x.anulado_en ? h('div', { class: 'aviso-formulario' }, h('strong', {}, `Asiento anulado${por(hu?.anulado_por)} el ${fechaHora(x.anulado_en)} `), `Motivo: ${x.anulado_motivo}`) : null,
    tipo === 'boda' ? datos([['Esposo', x.esposo_nombre], ['Esposa', x.esposa_nombre], ['Padre del esposo', x.padre_esposo_nombre], ['Padre de la esposa', x.padre_esposa_nombre], ['Madre del esposo', x.madre_esposo_nombre], ['Madre de la esposa', x.madre_esposa_nombre], ['Testigo 1', x.testigo1_nombre], ['Testigo 2', x.testigo2_nombre],
      ...comunes, ['Régimen', REGIMEN[x.regimen_matrimonial]], ['Vínculo', x.fin_vinculo ? `Terminado por ${FIN[x.fin_vinculo].toLowerCase()} el ${fechaLarga(x.fin_vinculo_fecha)}${x.fin_vinculo_nota ? `. ${x.fin_vinculo_nota}` : ''}` : 'Vigente'], ['Observaciones', x.observaciones]])
      : datos([[L.persona, x.feligres_nombre], ['Nacimiento', x.feligres_fecha_nacimiento ? `${fechaLarga(x.feligres_fecha_nacimiento)} (tenía ${edadEn(x.feligres_fecha_nacimiento, x.fecha)})` : 'No se conoce'], ['Padre', x.padre_nombre], ['Madre', x.madre_nombre], ['Padrino', x.padrino_nombre], ['Madrina', x.madrina_nombre], ...comunes, ['Observaciones', x.observaciones]]),
    s && (s.confirmacion || s.bodas.length) ? [h('h3', { class: 'subtitulo' }, 'Notas marginales'), h('ul', { class: 'linea-vida' }, s.confirmacion ? h('li', {}, icono('dove'), h('div', {}, h('strong', {}, 'Confirmación'), h('span', {}, `${fechaLarga(s.confirmacion.fecha)} · ${s.confirmacion.parroquia}`))) : null,
      s.bodas.map((b) => h('li', {}, icono('ring'), h('div', {}, h('strong', {}, `Matrimonio con ${b.conyuge}`), h('span', {}, `${fechaLarga(b.fecha)} · ${b.parroquia}`)))))] : null,
    hu ? h('p', { class: 'huella' }, icono('history'), ` Registrado${por(hu.registrado_por)} el ${fechaHora(hu.registrado_en)}`, hu.correcciones ? ` · ${hu.correcciones > 1 ? `Corregido ${hu.correcciones} veces; la última` : 'Corregido'}${por(hu.corregido_por)} el ${fechaHora(hu.corregido_en)}` : '') : null]
  const w = ventana({ titulo: `${L.nombre} · ${partida(x)}`, ic: L.ic, contenido, pie: [boton('Cerrar', { clase: 'secundario', alPulsar: () => w.cerrar() }),
    tipo === 'boda' && !x.anulado_en && puede('anular', x.parroquia_id) ? boton(x.fin_vinculo ? 'Cambiar vínculo' : 'Vínculo terminado', { ic: 'unlink', clase: 'secundario', alPulsar: () => { w.cerrar(); vinculo(x, alCambiar) } }) : null,
    x.anulado_en && puede('anular', x.parroquia_id) ? boton('Restaurar', { ic: 'undo', alPulsar: async () => { try { await pedir(db.rpc('restaurar_sacramento', { p_tipo: tipo, p_id: x.id })); w.cerrar(); avisar('Asiento restaurado'); alCambiar?.() } catch (e) { avisar(e.message, 'error') } } }) : null,
    !x.anulado_en && puede('constancia', x.parroquia_id) ? boton('Constancia', { ic: 'file-pdf', alPulsar: () => { w.cerrar(); pedirConstancia(tipo, x) } }) : null] })
}
async function anular(tipo, x, listo) {
  const motivo = await confirmar({ titulo: `Anular ${LIBROS[tipo].nombre.toLowerCase()}`, texto: [`${tipo === 'boda' ? `${x.esposo_nombre} y ${x.esposa_nombre}` : x.feligres_nombre}, libro ${x.libro_numero}, folio ${x.folio_numero}, partida ${x.partida_numero}.`, 'El asiento no se borra: queda marcado como anulado, con tu nombre y el motivo.'], si: 'Anular', peligro: true, pedirTexto: 'Motivo de la anulación' })
  if (!motivo) return
  try { await pedir(db.rpc('anular_sacramento', { p_tipo: tipo, p_id: x.id, p_motivo: motivo })); avisar('Asiento anulado'); listo() } catch (e) { avisar(e.message, 'error') }
}
function vinculo(x, listo) {
  formulario({ titulo: 'Vínculo matrimonial', ic: 'unlink', ancho: 'media', secciones: [{ nota: `${x.esposo_nombre} y ${x.esposa_nombre}. Solo con el vínculo terminado podrán registrar otro matrimonio.`, campos: [
    campo({ id: 'causa', etiqueta: 'Estado del vínculo', tipo: 'select', opciones: [['', 'Vigente'], ['viudez', 'Terminado por viudez'], ['nulidad', 'Declarado nulo'], ['disolucion', 'Disuelto']], valor: x.fin_vinculo || '' }), campo({ id: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: x.fin_vinculo_fecha }), campo({ id: 'nota', etiqueta: 'Documento o nota', tipo: 'area', max: 500, ancho: 'todo-ancho', valor: x.fin_vinculo_nota, marcador: 'Ej. Acta de defunción, decreto del tribunal' })] }],
    guardar: async (v) => { await pedir(db.rpc('terminar_vinculo', { p_boda: x.id, p_causa: v.causa, p_fecha: v.fecha, p_nota: v.nota })); avisar('Anotación guardada'); listo?.() } })
}
