import { iniciar, h, db, pedir, yo, puedeAlguna, avisar, fechaHora, icono, opcionesParroquia, parroquiaDeTrabajo, parametro } from '../nucleo.js'
import { campo, listado, accion, boton, buscarPalabras, formulario, confirmar } from '../componentes.js'
import { cargarCatalogo, campoClave, formularioUsuario, funcionUsuarios } from '../usuarios.js'

iniciar({ titulo: 'Usuarios', bajada: 'Cada persona ve y edita según su cargo en la Iglesia.', permiso: () => puedeAlguna('usuarios') }, async (cuerpo) => {
  const { cargos } = await cargarCatalogo(), jefe = yo.es_superadmin
  const lista = listado({ titulo: 'Cuentas del sistema', ic: 'users-cog', clasificar: (u) => u.activo ? '' : 'inactivo', filtros: [campo({ id: 'buscar', etiqueta: 'Buscar (nombre o usuario)', tipo: 'search', ancho: 'crece' }),
    ...(jefe ? [campo({ id: 'parroquia', etiqueta: 'Parroquia', tipo: 'select', opciones: { lista: opcionesParroquia(yo.parroquias), primero: 'Todas' }, valor: parroquiaDeTrabajo()?.id ?? '' })] : []),
    campo({ id: 'cargo', etiqueta: 'Cargo', tipo: 'select', opciones: { lista: [...(jefe ? [['superadmin', 'Superadministrador']] : []), ...cargos.map((c) => [c.cargo, c.nombre])], primero: 'Todos' } }), campo({ id: 'estado', etiqueta: 'Estado', tipo: 'select', opciones: [['', 'Todos'], ['si', 'Activos'], ['no', 'Inactivos']] })],
    columnas: [{ titulo: 'Nombre', valor: (u) => h('strong', {}, u.nombre_completo) }, { titulo: 'Usuario', valor: (u) => u.username },
      { titulo: 'Cargo y alcance', valor: (u) => u.es_superadmin ? h('span', { class: 'etiqueta admin' }, 'Superadministrador') : h('div', { class: 'cargos' }, u.asignaciones.map((a) => h('span', {}, h('strong', {}, a.cargo_nombre.split(' / ')[0]), ` · ${a.lugar}`))) },
      { titulo: 'Estado', valor: (u) => h('span', { class: `etiqueta ${u.activo ? 'si' : 'no'}` }, u.activo ? 'Activo' : 'Inactivo') }, { titulo: 'Último acceso', valor: (u) => fechaHora(u.ultimo_acceso), clase: 'corta' },
      { titulo: 'Acciones', clase: 'acciones', valor: (u) => u.gestionable ? h('div', { class: 'grupo-acciones' }, accion('Editar', 'edit', () => formularioUsuario({ u, alGuardar: lista.cargar })), accion('Restablecer contraseña', 'key', () => clave(u)), u.id === yo.id ? null : accion(u.activo ? 'Desactivar' : 'Reactivar', u.activo ? 'ban' : 'check', () => alternar(u), u.activo ? 'peligro' : ''))
        : h('span', { class: 'campo-ayuda' }, icono('lock'), u.id === yo.id ? ' Tu cuenta' : ' La gestiona el superadministrador') }],
    consulta: (f, a, b) => {
      let q = db.from('v_usuarios').select('*', { count: 'exact' })
      if (f.cargo === 'superadmin') q = q.eq('es_superadmin', true); else if (f.cargo || f.parroquia) q = q.contains('asignaciones', JSON.stringify([{ ...(f.cargo ? { cargo: f.cargo } : {}), ...(f.parroquia ? { ambito: 'parroquia', lugar_id: f.parroquia } : {}) }]))
      if (f.estado) q = q.eq('activo', f.estado === 'si')
      return pedir(buscarPalabras(q, f.buscar).order('activo', { ascending: false }).order('nombre_completo').range(a, b))
    } })
  function clave(u) { formulario({ titulo: 'Restablecer contraseña', ic: 'key', ancho: 'chica', textoGuardar: 'Restablecer', secciones: [{ nota: `${u.nombre_completo} (${u.username}). Se cerrarán sus sesiones abiertas y al entrar tendrá que elegir una nueva.`, campos: [campoClave()] }], guardar: async (v) => { await funcionUsuarios({ accion: 'clave', id: u.id, clave: v.clave }); avisar('Contraseña restablecida') } }) }
  async function alternar(u) { if (u.activo && !await confirmar({ titulo: 'Desactivar usuario', texto: `${u.nombre_completo} no podrá entrar hasta que lo reactives. Sus registros se conservan.`, si: 'Desactivar', peligro: true })) return; try { await pedir(db.from('usuarios').update({ activo: !u.activo }).eq('id', u.id).select('id').single()); avisar(u.activo ? 'Usuario desactivado' : 'Usuario reactivado'); lista.cargar() } catch (e) { avisar(e.message, 'error') } }
  cuerpo.append(h('div', { class: 'barra-acciones' }, boton('Nuevo usuario', { ic: 'plus', alPulsar: () => formularioUsuario({ alGuardar: lista.cargar }) })), lista.nodo, h('details', { class: 'content-section guia-cargos' }, h('summary', {}, icono('sitemap'), ' ¿Qué puede hacer cada cargo?'), h('dl', {}, cargos.map((c) => [h('dt', {}, c.nombre), h('dd', {}, c.descripcion)])))); await lista.cargar(1)
  if (parametro('action') === 'nuevo') { history.replaceState(null, '', location.pathname); formularioUsuario({ alGuardar: lista.cargar }) }
})
