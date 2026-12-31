import { iniciar, h, db, pedir, yo, puede, avisar, fechaLarga, hoy, icono, conDiocesis, porNombre, parametro, MESES } from '../nucleo.js'
import { verSupervision, olvidarCatalogo, formularioUsuario } from '../usuarios.js'
import { campo, listado, accion, boton, buscarPalabras, formulario, ventana, datos, confirmar, autocompletarClerigo, autocompletarLugar, autocompletarParroquia } from '../componentes.js'

const TIPOS = [['parroquia', 'Parroquia'], ['catedral', 'Catedral'], ['basilica', 'Basílica'], ['cuasiparroquia', 'Cuasiparroquia'], ['rectoria', 'Rectoría'], ['santuario', 'Santuario'], ['capilla', 'Capilla'], ['oratorio', 'Oratorio']], TIPO = Object.fromEntries(TIPOS)
const REDES = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['x', 'X'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']]
// El superadministrador habilita parroquias y define su jerarquía; el canciller corrige nombre y párroco;
// el admin de la parroquia cambia su párroco; el párroco, solo los datos de contacto
const jefe = () => yo.es_superadmin, directorio = (p) => yo.puede.directorio.includes(p.diocesis_id), edita = (p) => directorio(p) || puede('editar_parroquia', p.id)

// Reduce la foto en el navegador para que quepa en la base
async function reducir(archivo, anchoMax, altoMax) {
  const img = await createImageBitmap(archivo).catch(() => { throw new Error('Ese archivo no es una imagen válida') }), k = Math.min(1, anchoMax / img.width, altoMax / img.height), c = document.createElement('canvas'), x = c.getContext('2d')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); x.drawImage(img, 0, 0, c.width, c.height)
  for (const [t, q] of [['image/webp', 0.85], ['image/webp', 0.6], ['image/png'], ['image/jpeg', 0.7]]) {
    if (t === 'image/jpeg') { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height) }   // JPG no guarda transparencia: sin esto saldría negra
    const u = c.toDataURL(t, q); if (u.startsWith(`data:${t}`) && u.length < 390000) return u
  }
  throw new Error('La imagen es demasiado grande')
}
// Elegir, ver y quitar una imagen. "cambios" dice solo lo que se tocó
function campoImagen(columna, actual, titulo, ayuda, anchoMax, altoMax) {
  let imagen = actual || null
  const muestra = h('div', { class: 'muestra-imagen' }), pintar = () => muestra.replaceChildren(imagen ? h('img', { src: imagen, alt: 'Imagen actual' }) : h('span', {}, 'Sin imagen'))
  const archivo = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'solo-lector', id: `archivo_${columna}`, onchange: async () => { if (!archivo.files[0]) return; try { imagen = await reducir(archivo.files[0], anchoMax, altoMax); pintar() } catch (e) { avisar(e.message, 'error') } archivo.value = '' } }); pintar()
  const nodo = h('div', { class: 'todo-ancho campo-imagen' }, muestra, h('div', {}, h('p', {}, h('strong', {}, titulo)), h('p', { class: 'campo-ayuda' }, ayuda), h('div', { class: 'grupo-acciones' }, h('label', { class: 'btn donate-btn secundario chico', htmlFor: archivo.id }, icono('upload'), ' Elegir imagen'), archivo, boton('Quitar', { clase: 'secundario chico', alPulsar: () => { imagen = null; pintar() } }))))
  return { nodo, get cambios() { return imagen === (actual || null) ? {} : { [columna]: imagen } } }
}
iniciar({ titulo: 'Parroquias', bajada: '' }, async (cuerpo) => {
  const [diocesis, vicarias, decanatos] = await Promise.all(['diocesis', 'vicarias', 'decanatos'].map((t) => pedir(db.from(t).select('*').eq('activo', true).order('nombre'))))
  vicarias.sort(porNombre); decanatos.sort(porNombre)
  // Vicaría y decanato se acotan a la diócesis elegida
  const enDio = campo({ id: 'diocesis', etiqueta: 'Diócesis', tipo: 'select', opciones: { lista: diocesis.map((d) => [d.id, d.nombre]), primero: 'Todas' } }), enVic = campo({ id: 'vicaria', etiqueta: 'Vicaría', tipo: 'select' }), enDec = campo({ id: 'decanato', etiqueta: 'Decanato', tipo: 'select' })
  const de = (l, extra = () => true) => (enDio.valor ? l.filter((x) => x.diocesis_id === enDio.valor) : conDiocesis(l, diocesis)).filter(extra).map((x) => [x.id, x.nombre])
  const verDecanatos = () => enDec.opciones(de(decanatos, (x) => !enVic.valor || x.vicaria_id === enVic.valor), 'Todos'), acotar = () => { enVic.opciones(de(vicarias), 'Todas'); verDecanatos() }
  enDio.control.addEventListener('change', acotar); enVic.control.addEventListener('change', verDecanatos); acotar()
  const estado = campo({ id: 'estado', etiqueta: 'Estado', tipo: 'select', opciones: [['si', 'Habilitadas'], ['no', 'Por habilitar'], ['', 'Todas']], valor: 'si' })
  const lista = listado({ titulo: 'Parroquias', ic: 'church', vacioTexto: 'No hay parroquias registradas', clasificar: (p) => p.activo ? '' : 'inactivo', alLimpiar: acotar, filtros: [campo({ id: 'buscar', etiqueta: 'Buscar (nombre, municipio, colonia)', tipo: 'search', marcador: 'Ej. San Antonio', ancho: 'crece' }), estado, ...(diocesis.length > 1 ? [enDio] : []), enVic, enDec],
    columnas: [{ titulo: 'Nombre', valor: (p) => h('strong', {}, p.nombre) }, { titulo: 'Tipo', valor: (p) => TIPO[p.tipo] }, { titulo: 'Jerarquía', valor: (p) => [p.decanato_nombre, p.vicaria_nombre].filter(Boolean).join(' · ') || p.diocesis_nombre }, { titulo: 'Ubicación', valor: (p) => [p.municipio, p.departamento].filter(Boolean).join(', ') || '—' }, { titulo: 'Párroco', valor: (p) => p.parroco_nombre || 'Sin asignar' }, ...(jefe() ? [{ titulo: 'Admin', valor: (p) => p.administradores || (p.activo ? h('span', { class: 'etiqueta alerta' }, 'Sin admin') : '—') }] : []), { titulo: 'Estado', valor: (p) => h('span', { class: `etiqueta ${p.activo ? 'si' : 'no'}` }, p.activo ? 'Habilitada' : 'Por habilitar') },
      { titulo: 'Acciones', clase: 'acciones', valor: (p) => h('div', { class: 'grupo-acciones' }, accion('Ver detalle', 'eye', () => ver(p)), jefe() && !p.activo ? accion('Habilitar', 'check', () => habilitar(p)) : null, edita(p) ? accion('Editar', 'edit', () => editar(p)) : null, jefe() && p.activo ? accion('Quién administra y supervisa', 'sitemap', () => verSupervision(p, lista.cargar)) : null, jefe() ? accion('Eliminar', 'trash', () => eliminar(p), 'peligro') : null) }],
    consulta: (f, a, b) => { let q = db.from('v_parroquias').select('*', { count: 'exact' }); if (f.diocesis) q = q.eq('diocesis_id', f.diocesis); if (f.vicaria) q = q.eq('vicaria_id', f.vicaria); if (f.decanato) q = q.eq('decanato_id', f.decanato); if (f.estado) q = q.eq('activo', f.estado === 'si'); return pedir(buscarPalabras(q, f.buscar).order('activo', { ascending: false }).order('nombre').range(a, b)) } })
  // El directorio trae las parroquias inhabilitadas: aquí se busca la que empieza a usar el sistema
  function buscarParaHabilitar() {
    const ficha = h('div'), si = boton('Continuar', { ic: 'chevron-right', alPulsar: () => { w.cerrar(); habilitar(cual.datos) } }); si.disabled = true
    const cual = autocompletarParroquia({ id: 'cual', etiqueta: 'Parroquia que empieza a usar el sistema', ancho: 'todo-ancho', ayuda: 'Escribe su nombre, municipio, colonia o cómo la conocen. Ejemplo: merced guatemala', filtrar: (q) => q.eq('activo', false),
      alElegir: async (x) => { si.disabled = !x; ficha.replaceChildren(); if (x) { const p = await pedir(db.from('v_parroquias').select('*').eq('id', x.id).single()); if (cual.datos?.id === p.id) ficha.replaceChildren(resumen(p)) } } })
    const w = ventana({ titulo: 'Habilitar parroquia', ic: 'church', ancho: 'media', contenido: h('div', { class: 'con-buscador' }, cual.nodo, ficha, h('p', { class: 'campo-ayuda' }, '¿No aparece en la lista? ', h('button', { type: 'button', class: 'enlace', onclick: () => { w.cerrar(); editar() } }, 'Agrégala tú'))), pie: [boton('Cancelar', { clase: 'secundario', alPulsar: () => w.cerrar() }), si] })
    cual.enfocar()
  }
  const resumen = (p) => datos([['Diócesis', p.diocesis_nombre], p.decanato_nombre && ['Decanato', p.decanato_nombre], ['Ubicación', [p.direccion, p.municipio, p.departamento].filter(Boolean).join(', ')], p.telefono && ['Teléfono', p.telefono], p.observaciones && ['Nota', p.observaciones]])
  // Una parroquia se habilita junto con su administrador: se crea su usuario o se le asigna a alguien que ya tiene
  async function habilitar({ id }) {
    try {
      const p = await pedir(db.from('v_parroquias').select('*').eq('id', id).single())
      const activar = async (admin) => {
        try { await pedir(db.from('parroquias').update({ activo: true }).eq('id', p.id).select('id').single()) } catch (e) { avisar(`${admin} ya es su administrador, pero no se pudo habilitar: ${e.message} Pulsa de nuevo “Habilitar”.`, 'error'); return }
        olvidarCatalogo(); avisar(`${p.nombre} habilitada. La administra ${admin}.`); lista.cargar()
      }
      if (!p.administradores) return formularioUsuario({ habilita: p, sumar: { cargo: 'admin_parroquia', lugar_id: p.id, lugar: p.nombre }, alGuardar: activar })
      if (await confirmar({ titulo: 'Habilitar parroquia', texto: [h('p', {}, h('strong', {}, p.nombre)), `Ya tiene administrador: ${p.administradores}. Al habilitarla, sus usuarios podrán registrar.`], si: 'Habilitar' })) await activar(p.administradores)
    } catch (e) { avisar(e.message, 'error') }
  }
  async function editar(p = { redes: {} }) {
    const T = (i, etiqueta, ic, mas = {}) => campo({ id: i, etiqueta, ic, valor: p[i], ...mas }), propias = jefe() ? diocesis : diocesis.filter((d) => d.id === p.diocesis_id)
    const dio = T('diocesis_id', 'Diócesis', 'cross', { tipo: 'select', requerido: true, opciones: { lista: propias.map((d) => [d.id, d.nombre]), primero: 'Seleccione' }, valor: p.diocesis_id ?? (propias.length === 1 ? propias[0].id : '') }), vic = T('vicaria_id', 'Vicaría', 'sitemap', { tipo: 'select' }), dec = T('decanato_id', 'Decanato', 'layer-group', { tipo: 'select' })
    const verVic = (v) => { vic.opciones(vicarias.filter((x) => x.diocesis_id === dio.valor).map((x) => [x.id, x.nombre]), 'Sin vicaría'); vic.valor = v ?? '' }, verDec = (v) => { dec.opciones(decanatos.filter((x) => x.diocesis_id === dio.valor && (!vic.valor || !x.vicaria_id || x.vicaria_id === vic.valor)).map((x) => [x.id, x.nombre]), 'Sin decanato'); dec.valor = v ?? '' }
    verVic(p.vicaria_id); verDec(p.decanato_id)
    dio.control.addEventListener('change', () => { verVic(); verDec() }); vic.control.addEventListener('change', () => verDec()); dec.control.addEventListener('change', () => { const d = decanatos.find((x) => x.id === dec.valor); if (d?.vicaria_id) { const k = dec.valor; verVic(d.vicaria_id); verDec(k) } })
    const parroco = autocompletarClerigo({ id: 'parroco_actual_id', etiqueta: 'Párroco actual', ayuda: 'Se propone solo como celebrante y firmante al registrar', parroquia: () => p.id })
    if (p.parroco_actual_id) parroco.poner({ id: p.parroco_actual_id, nombre_completo: p.parroco_nombre })
    const nombre = T('nombre', 'Nombre', 'church', { requerido: true, max: 200, ancho: 'todo-ancho' }), tipo = T('tipo', 'Tipo', 'tag', { tipo: 'select', opciones: TIPOS, valor: p.tipo || 'parroquia' }), activo = p.activo ? T('activo', 'Habilitada (si la quitas, sus usuarios solo consultan)', null, { tipo: 'casilla' }) : null
    const fijos = [...(jefe() ? [] : [dio, vic, dec, activo].filter(Boolean)), ...(jefe() || directorio(p) ? [] : [nombre, tipo]), ...(jefe() || directorio(p) || puede('usuarios', p.id) ? [] : [parroco])]
    for (const c of fijos) c.bloquear(true)
    if (fijos.length) dec.ayuda('La jerarquía define quién supervisa la parroquia: solo la cambia el superadministrador.')
    const depto = autocompletarLugar('departamento', 'Departamento', 'map'), muni = autocompletarLugar('municipio', 'Municipio', 'city', '', async (m) => { if (m && !depto.valor) depto.valor = await pedir(db.rpc('departamento_de', { p_municipio: m })) }); depto.valor = p.departamento; muni.valor = p.municipio
    // Festividad: día y mes (el año no importa)
    const [, mm, dd] = (p.festividad_patrono || '--').split('-'), dia = campo({ id: 'dia', etiqueta: 'Festividad: día', ic: 'star', tipo: 'select', opciones: { lista: Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]), primero: '—' }, valor: dd ? +dd : '' }), mes = campo({ id: 'mes', etiqueta: 'Festividad: mes', tipo: 'select', opciones: { lista: MESES.map((m, i) => [i + 1, m]), primero: '—' }, valor: mm ? +mm : '', revisar: (v) => !!v === !!dia.valor && (!v || dia.valor <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][v - 1]) ? '' : 'Elige un día y un mes que existan' })
    const guardadas = p.id ? await pedir(db.from('parroquias').select('*').eq('id', p.id).single()) : {}
    const foto = campoImagen('imagen', guardadas.imagen, 'Imagen del patrono', 'Aparece en el inicio, en el ícono de la app y a la derecha del encabezado de las constancias.', 480, 640)
    const escudo = campoImagen('imagen_constancia', guardadas.imagen_constancia, 'Imagen para constancias', 'Sale a la izquierda del encabezado y, muy tenue, de fondo en la página. Si no la pones, la del patrono va a la izquierda y no hay fondo. Se ve mejor un PNG sin fondo.', 800, 800)
    formulario({ titulo: p.id ? 'Editar parroquia' : 'Agregar parroquia', ic: 'church', secciones: [{ titulo: 'Datos principales', campos: [nombre, tipo, dio, vic, dec, parroco, activo].filter(Boolean) }, { titulo: 'Ubicación y contacto', campos: [T('direccion', 'Dirección', 'map-pin', { ancho: 'todo-ancho' }), muni, depto, T('telefono', 'Teléfono', 'phone', { tipo: 'tel', max: 20 }), T('email', 'Correo', 'envelope', { tipo: 'email', max: 100 }), T('sitio_web', 'Sitio web', 'globe', { tipo: 'url', max: 200, marcador: 'https://', ancho: 'todo-ancho' })] },
      { titulo: 'Patrono', campos: [T('santo_patrono', 'Santo patrono', 'cross', { max: 200 }), T('fecha_fundacion', 'Fecha de fundación', 'calendar-alt', { tipo: 'date', atributos: { max: hoy() } }), dia, mes, foto.nodo, escudo.nodo] }, { titulo: 'Redes sociales', campos: REDES.map(([k, n]) => campo({ id: `red_${k}`, etiqueta: n, tipo: 'url', marcador: 'https://', max: 250, valor: p.redes?.[k] })) }, { campos: [T('observaciones', 'Observaciones', 'comment', { tipo: 'area', ancho: 'todo-ancho' })] }],
      guardar: async (v) => {
        v.festividad_patrono = v.dia && v.mes ? `2000-${String(v.mes).padStart(2, '0')}-${String(v.dia).padStart(2, '0')}` : null; delete v.dia; delete v.mes
        v.redes = Object.fromEntries(REDES.map(([k]) => [k, v[`red_${k}`]]).filter(([, u]) => u)); for (const [k] of REDES) delete v[`red_${k}`]
        Object.assign(v, foto.cambios, escudo.cambios)
        for (const c of fijos) delete v[c.id]
        if (p.id) { await pedir(db.from('parroquias').update(v).eq('id', p.id).select('id').single()); olvidarCatalogo(); avisar('Parroquia actualizada'); lista.cargar(); return }
        const nueva = await pedir(db.from('parroquias').insert({ ...v, activo: false }).select('id').single())
        avisar('Parroquia agregada. Ahora elige a su administrador para habilitarla.'); lista.cargar(); habilitar(nueva)
      } })
  }
  function ver(p) { const [, m, d] = (p.festividad_patrono || '').split('-'); const w = ventana({ titulo: p.nombre, ic: 'church', contenido: datos([['Tipo', TIPO[p.tipo]], ['Diócesis', p.diocesis_nombre], ['Vicaría', p.vicaria_nombre], ['Decanato', p.decanato_nombre], ['Párroco', p.parroco_nombre || 'Sin asignar'], ['Dirección', [p.direccion, p.municipio, p.departamento].filter(Boolean).join(', ')], ['Teléfono', p.telefono], ['Correo', p.email], ['Sitio web', p.sitio_web && h('a', { href: p.sitio_web, target: '_blank', rel: 'noopener' }, p.sitio_web)], ['Fundación', fechaLarga(p.fecha_fundacion)], ['Santo patrono', p.santo_patrono], ['Festividad', d && `${+d} de ${MESES[+m - 1]}`], ['Estado', p.activo ? 'Habilitada' : 'Por habilitar: sus usuarios solo consultan'], ['Observaciones', p.observaciones]]), pie: [boton('Cerrar', { clase: 'secundario', alPulsar: () => w.cerrar() }), edita(p) ? boton('Editar', { ic: 'edit', alPulsar: () => { w.cerrar(); editar(p) } }) : null] }) }
  async function eliminar(p) { if (!await confirmar({ titulo: 'Eliminar parroquia', texto: [`Se eliminará ${p.nombre}.`, 'Si ya tiene registros no se podrá: edítala y quítale “Habilitada”.'], si: 'Eliminar', peligro: true })) return; try { await pedir(db.from('parroquias').delete().eq('id', p.id).select('id').single()); avisar('Parroquia eliminada'); lista.cargar() } catch (e) { avisar(e.message, 'error') } }
  cuerpo.append(jefe() ? h('div', { class: 'barra-acciones' }, boton('Habilitar parroquia', { ic: 'plus', alPulsar: async () => { const { total } = await pedir(db.from('parroquias').select('id', { count: 'exact', head: true }).eq('activo', false)); if (total) buscarParaHabilitar(); else editar() } })) : '', lista.nodo); await lista.cargar(1)
  // Desde “Primeros pasos” del inicio: ?editar=12
  const pedida = Number(parametro('editar')); if (pedida) { history.replaceState(null, '', location.pathname); const p = await pedir(db.from('v_parroquias').select('*').eq('id', pedida).maybeSingle()); if (p && edita(p)) editar(p) }
})
