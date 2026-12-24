// Cuentas y cargos. Se usa en Usuarios y en Parroquias ("Quién administra y supervisa").
// El superadministrador da cualquier cargo; el administrador de una parroquia, solo los de la suya.
// Estas reglas también están en la base de datos: aquí solo se muestran las opciones que servirán.
import { h, db, pedir, yo, avisar, icono, Fallo, sinTildes, opcionesParroquia, conDiocesis, parroquiaDeTrabajo } from './nucleo.js'
import { campo, accion, boton, buscarPalabras, formulario, ventana, autocompletar } from './componentes.js'

export async function funcionUsuarios(cuerpo) {
  const { data, error } = await db.functions.invoke('usuarios', { body: cuerpo })
  if (error) { const d = await error.context?.json?.().catch(() => null); throw new Fallo(d?.error || (error.context?.status === 404 ? 'Falta publicar la función “usuarios” en Supabase (paso 3 de LEEME.md).' : 'No se pudo conectar con la función “usuarios”. Revisa que esté publicada en Supabase.')) }
  return data
}
const inventar = () => { const n = crypto.getRandomValues(new Uint32Array(2)), p = ['Paloma', 'Campana', 'Jardin', 'Camino', 'Lucero', 'Rosario', 'Trigo', 'Puente', 'Colibri', 'Montana', 'Velero', 'Manantial']; return `${p[n[0] % p.length]}-${1000 + n[1] % 9000}-${p[(n[0] >>> 8) % p.length].toLowerCase()}` }
export const campoClave = (ayuda) => { const c = campo({ id: 'clave', etiqueta: 'Contraseña inicial', ic: 'lock', requerido: true, max: 72, ayuda, atributos: { autocomplete: 'new-password' }, revisar: (v) => v.length >= 8 && /\d/.test(v) && /[a-záéíóúñ]/i.test(v) ? '' : 'Mínimo 8 caracteres, con letras y números' }); c.nodo.append(h('button', { type: 'button', class: 'enlace', onclick: () => { c.valor = inventar() } }, 'Proponer una')); return c }

// Cargos y lugares que esta persona puede asignar
let catalogo
export function cargarCatalogo() {
  return catalogo ??= (async () => {
    const [cargos, ...l] = await Promise.all([pedir(db.from('cargos').select('*').order('orden')), ...(yo.es_superadmin ? ['diocesis', 'vicarias', 'decanatos'] : []).map((t) => pedir(db.from(t).select(t === 'diocesis' ? 'id,nombre' : 'id,nombre,diocesis_id').order('nombre'))), pedir(db.from('parroquias').select('id,nombre,municipio').eq('activo', true).order('nombre'))])
    const parroquias = l.pop().filter((p) => yo.es_superadmin || yo.puede.usuarios.includes(p.id))
    const d = l[0] || []
    return { cargos: yo.es_superadmin ? cargos : cargos.filter((c) => c.delegable), lugares: { diocesis: d, vicaria: conDiocesis(l[1] || [], d), decanato: conDiocesis(l[2] || [], d), parroquia: opcionesParroquia(parroquias).map(([id, nombre]) => ({ id, nombre })) } }
  })().catch((e) => { catalogo = null; throw e })
}
export const olvidarCatalogo = () => { catalogo = null }   // tras crear una parroquia o un decanato
const ROTULO = { diocesis: 'Diócesis', vicaria: 'Vicaría', decanato: 'Decanato', parroquia: 'Parroquia' }

// u: cuenta por editar (o nada para crear). sumar: cargo ya elegido { cargo, lugar_id }
// habilita: parroquia que se habilita con este administrador; ese cargo queda fijo
export async function formularioUsuario({ u, sumar, habilita, alGuardar }) {
  const { cargos, lugares } = await cargarCatalogo(), items = [], filas = h('div', { class: 'todo-ancho editor-cargos' })
  const agregar = (a = {}) => {
    const cargo = h('select', { 'aria-label': 'Cargo' }, h('option', { value: '' }, 'Elige el cargo'), cargos.map((c) => h('option', { value: c.cargo }, c.nombre))), lugar = h('select', { 'aria-label': 'Lugar' }), nota = h('p', { class: 'campo-ayuda' })
    // Un cargo en una parroquia inhabilitada no está en la lista, pero se conserva
    const llenar = (v) => { const c = cargos.find((x) => x.cargo === cargo.value), de = c ? lugares[c.ambito] : [], L = v && a.lugar && !de.some((l) => l.id === v) ? [...de, { id: v, nombre: a.lugar }] : de; lugar.disabled = !c; lugar.replaceChildren(h('option', { value: '' }, c ? `Elige: ${ROTULO[c.ambito].toLowerCase()}` : '—'), ...L.map((l) => h('option', { value: l.id }, l.nombre))); const t = parroquiaDeTrabajo()?.id; lugar.value = v ?? (c?.ambito === 'parroquia' && L.some((l) => l.id === t) ? t : L.length === 1 ? L[0].id : ''); nota.textContent = c?.descripcion || '' }
    const fijo = !!habilita && a.cargo === 'admin_parroquia' && a.lugar_id === habilita.id
    cargo.value = a.cargo || ''; llenar(a.lugar_id); if (fijo) cargo.disabled = lugar.disabled = true; cargo.addEventListener('change', () => llenar())
    const it = { cargo, lugar }, fila = h('div', { class: 'fila-cargo' }, cargo, lugar, fijo ? h('span') : accion('Quitar cargo', 'times', () => { items.splice(items.indexOf(it), 1); fila.remove() }), nota); items.push(it); filas.insertBefore(fila, mas)
  }
  const mas = boton('Agregar otro cargo', { ic: 'plus', clase: 'secundario chico', alPulsar: () => agregar() }); filas.append(mas);[...(u?.asignaciones || []), ...(sumar ? [sumar] : u?.asignaciones.length ? [] : [{}])].forEach(agregar)
  const admin = campo({ id: 'es_superadmin', etiqueta: 'Superadministrador: habilita parroquias y administra todo el sistema', tipo: 'casilla', valor: u?.es_superadmin, ancho: 'todo-ancho', bloqueado: u?.id === yo.id })
  const verAdmin = () => { filas.hidden = admin.valor }; admin.control.addEventListener('change', verAdmin); verAdmin()
  const nombre = campo({ id: 'nombre_completo', etiqueta: 'Nombre completo', ic: 'user', requerido: true, max: 200, valor: u?.nombre_completo }), usuario = campo({ id: 'username', etiqueta: 'Usuario', ic: 'user-circle', requerido: true, max: 50, valor: u?.username, marcador: 'Ej. jperez', atributos: { autocapitalize: 'none' }, revisar: (v) => /^[a-z0-9][a-z0-9._-]{2,49}$/.test(sinTildes(v)) ? '' : 'De 3 a 50 letras, números, puntos o guiones, sin espacios' })
  if (u) usuario.bloquear(true, 'El nombre de usuario no se cambia')
  // Quien ya tiene cuenta (un párroco que ahora es decano) recibe el cargo en la misma, sin crear otra
  let w
  const existente = !u && sumar && yo.es_superadmin ? autocompletar({ id: 'existente', etiqueta: habilita ? 'Asignar a alguien que ya tiene usuario' : '¿Ya tiene usuario? Búscalo y súmale este cargo', ic: 'search', ancho: 'todo-ancho', marcador: 'Escribe su nombre', ayuda: habilita ? 'O crea su usuario con los datos de abajo.' : 'Si no tiene, llena los datos de abajo para crearlo.', pintar: (x) => [`${x.nombre_completo} (${x.username})`, x.asignaciones.map((a) => `${a.cargo_nombre.split(' / ')[0]} · ${a.lugar}`).join(' — ')],
    buscar: (q) => pedir(buscarPalabras(db.from('v_usuarios').select('*').eq('activo', true).eq('es_superadmin', false), q).order('nombre_completo').limit(10)), alElegir: (x) => { if (!x) return; w.limpio(); w.cerrar(); formularioUsuario({ u: x, sumar: x.asignaciones.some((a) => a.cargo === sumar.cargo && a.lugar_id === sumar.lugar_id) ? null : sumar, habilita, alGuardar }) } }) : null
  const secciones = [{ campos: [nombre, usuario, campo({ id: 'email', etiqueta: 'Correo (opcional)', ic: 'envelope', tipo: 'email', max: 100, valor: u?.email }), ...(u ? [] : [campoClave('Entrégasela en persona: al entrar tendrá que cambiarla.')])] },
    { titulo: 'Cargos', nota: yo.es_superadmin ? 'Una persona puede tener varios. Ejemplo: decano de su decanato y párroco de su parroquia.' : 'Puedes dar cargos de tu parroquia. Los de administrador, decano, vicario u obispo los da el superadministrador.', campos: [...(yo.es_superadmin && !habilita ? [admin] : []), filas] }]
  if (existente) secciones.unshift({ campos: [existente] })
  if (habilita) secciones.unshift({ nota: `${[habilita.nombre, habilita.municipio].filter(Boolean).join(', ')} necesita un administrador para empezar. Esa persona completa los datos de la parroquia y crea a sus usuarios: párroco, secretaria y los demás.`, campos: [] })
  w = formulario({ titulo: habilita ? 'Administrador de la parroquia' : u ? 'Editar usuario' : 'Nuevo usuario', ic: 'user-cog', secciones, ...(habilita ? { textoGuardar: 'Guardar y habilitar' } : {}),
    guardar: async (v) => {
      const asignaciones = v.es_superadmin ? [] : items.filter((i) => i.cargo.value || i.lugar.value).map((i) => ({ cargo: i.cargo.value, lugar_id: Number(i.lugar.value) }))
      if (!v.es_superadmin && (!asignaciones.length || asignaciones.some((a) => !a.cargo || !a.lugar_id))) throw new Fallo('Elige el cargo y el lugar de cada asignación.')
      if (u) {
        await pedir(db.from('usuarios').update({ nombre_completo: v.nombre_completo, email: v.email, ...(yo.es_superadmin && u.id !== yo.id ? { es_superadmin: v.es_superadmin } : {}) }).eq('id', u.id).select('id').single())
        await pedir(db.rpc('guardar_asignaciones', { p_usuario: u.id, p_lista: asignaciones })); avisar('Usuario actualizado')
      } else { await funcionUsuarios({ accion: 'crear', username: sinTildes(v.username), nombre: v.nombre_completo, email: v.email, clave: v.clave, es_superadmin: !!v.es_superadmin, asignaciones }); avisar(`Usuario ${sinTildes(v.username)} creado`) }
      if (habilita) await alGuardar(v.nombre_completo); else alGuardar?.()
    } })
}

// ---------- Quién administra y supervisa una parroquia ----------
// Sube por la jerarquía: su decanato, su vicaría y su diócesis. Quien tiene un cargo ahí la ve sin editarla.
export async function verSupervision(p, alCambiar) {
  const lugares = [['parroquia', p.id], ['decanato', p.decanato_id], ['vicaria', p.vicaria_id], ['diocesis', p.diocesis_id]].filter((l) => l[1])
  const cuerpo = h('div'), w = ventana({ titulo: p.nombre, ic: 'sitemap', contenido: cuerpo, pie: boton('Cerrar', { clase: 'secundario', alPulsar: () => w.cerrar() }) })
  const cargar = async () => {
    const { cargos } = await cargarCatalogo(), porId = new Map()
    const listas = await Promise.all(lugares.map(async ([ambito, id]) => pedir(db.from('v_usuarios').select('*').eq('activo', true).contains('asignaciones', JSON.stringify([{ ambito, lugar_id: id }])).order('nombre_completo'))))
    listas.flat().forEach((u) => porId.set(u.id, u))
    const quien = (cargo, id) => [...porId.values()].filter((u) => u.asignaciones.some((a) => a.cargo === cargo && a.lugar_id === id))
    const renglon = (c, id) => { const l = quien(c.cargo, id); return h('li', {}, h('div', {}, h('strong', {}, c.nombre), h('span', {}, l.length ? l.map((u) => u.nombre_completo).join(', ') : 'Nadie asignado')), boton('Agregar', { ic: 'plus', clase: 'secundario chico', titulo: `Agregar ${c.nombre}`, alPulsar: () => formularioUsuario({ sumar: { cargo: c.cargo, lugar_id: id, lugar: c.ambito === 'parroquia' ? p.nombre : null }, alGuardar: () => { cargar(); alCambiar?.() } }) })) }
    const bloque = (titulo, nota, filas) => [h('h3', { class: 'subtitulo' }, titulo), nota ? h('p', { class: 'campo-ayuda' }, nota) : null, h('ul', { class: 'supervision' }, filas)]
    const de = (a) => cargos.filter((c) => c.ambito === a), falta = (que) => h('li', { class: 'pendiente' }, h('div', {}, h('strong', {}, que), h('span', {}, `La parroquia no tiene ${que.toLowerCase()}. Elígelo en Editar para que alguien la supervise desde ahí.`)))
    cuerpo.replaceChildren(...[
      bloque('Administra la parroquia', 'Crea los usuarios de esta parroquia y restablece sus contraseñas.', cargos.filter((c) => c.cargo === 'admin_parroquia').map((c) => renglon(c, p.id))),
      bloque('Supervisan (ven, no editan)', 'Depende del lugar de la parroquia en la jerarquía. Quien supervisa aquí ve también las demás parroquias de ese decanato, vicaría o diócesis.', [
        ...(p.decanato_id ? de('decanato').map((c) => renglon({ ...c, nombre: `${c.nombre} · ${p.decanato_nombre}` }, p.decanato_id)) : [falta('Decanato')]),
        ...(p.vicaria_id ? de('vicaria').map((c) => renglon({ ...c, nombre: `${c.nombre} · ${p.vicaria_nombre}` }, p.vicaria_id)) : [falta('Vicaría')]), ...de('diocesis').map((c) => renglon(c, p.diocesis_id))]),
      bloque('Trabajan en la parroquia', 'Los gestiona su administrador; tú también puedes.', de('parroquia').filter((c) => c.cargo !== 'admin_parroquia').map((c) => renglon(c, p.id))),
    ].flat().filter(Boolean))
  }
  cuerpo.append(h('p', {}, 'Cargando…'))
  try { await cargar() } catch (e) { cuerpo.replaceChildren(h('p', { class: 'texto-error' }, e.message)) }
}
