import { iniciar, h, db, pedir, yo, puede, puedeAqui, parroquiaDeTrabajo, fecha, parametro } from '../nucleo.js'
import { campo, listado, accion, boton, buscarPalabras } from '../componentes.js'
import { formularioFeligres, verFeligres, eliminarFeligres, conRegistro } from '../personas.js'

iniciar({ titulo: 'Feligreses', bajada: 'Todas las parroquias comparten este directorio. Cada ficha la edita la parroquia donde la persona fue bautizada.' }, async (cuerpo) => {
  const t = parroquiaDeTrabajo(), mias = t ? [t.id] : yo.puede.registrar
  const lista = listado({ titulo: 'Directorio de feligreses', ic: 'users', vacioTexto: 'No hay feligreses registrados', filtros: [campo({ id: 'buscar', etiqueta: 'Buscar (nombre, apellido o documento)', tipo: 'search', marcador: 'Ej. María Pérez', ancho: 'crece' }), campo({ id: 'sexo', etiqueta: 'Sexo', tipo: 'select', opciones: [['', 'Todos'], ['M', 'Masculino'], ['F', 'Femenino']] }),
    ...(t || (mias.length && !yo.es_superadmin) ? [campo({ id: 'alcance', etiqueta: 'Mostrar', tipo: 'select', opciones: [['', 'Todas las parroquias'], ['mias', yo.parroquias.length > 1 && t ? 'Los de esta parroquia' : yo.parroquias.length > 1 ? 'Los de mis parroquias' : 'Los de mi parroquia']] })] : [])],
    columnas: [{ titulo: 'Nombre', valor: (f) => h('button', { type: 'button', class: 'enlace fuerte', onclick: () => verFeligres(f.id, lista.cargar) }, f.nombre_completo) }, { titulo: 'Documento', valor: (f) => f.documento_identidad }, { titulo: 'Nacimiento', valor: (f) => fecha(f.fecha_nacimiento), clase: 'corta' },
      { titulo: 'Sexo', valor: (f) => f.sexo === 'M' ? 'Masculino' : 'Femenino' }, { titulo: 'Teléfono', valor: (f) => f.telefono, clase: 'corta' }, { titulo: 'Parroquia de origen', valor: (f) => f.parroquia_origen_nombre }, { titulo: 'Parroquia de registro', valor: (f) => f.parroquia_registro_nombre },
      { titulo: 'Acciones', clase: 'acciones', valor: (f) => h('div', { class: 'grupo-acciones' }, accion('Ver ficha', 'eye', () => verFeligres(f.id, lista.cargar)), puede('registrar', f.parroquia_id) ? accion('Editar', 'edit', () => formularioFeligres(f.id, lista.cargar)) : null, puede('eliminar_feligres', f.parroquia_id) ? accion('Eliminar', 'trash', () => eliminarFeligres(f, lista.cargar), 'peligro') : null) }],
    consulta: async (f, a, b) => { let q = db.from('v_feligreses').select('id,nombre_completo,documento_identidad,fecha_nacimiento,sexo,telefono,parroquia_id,parroquia_registro_id,parroquia_origen_nombre', { count: 'exact' }); if (f.sexo) q = q.eq('sexo', f.sexo); if (f.alcance) q = q.in('parroquia_id', mias); const r = await pedir(buscarPalabras(q, f.buscar).order('apellidos').order('nombres').order('id').range(a, b)); return { ...r, filas: await conRegistro(r.filas) } } })
  cuerpo.append(puedeAqui('registrar') ? h('div', { class: 'barra-acciones' }, boton('Nuevo feligrés', { ic: 'user-plus', alPulsar: () => formularioFeligres(null, lista.cargar) })) : '', lista.nodo)
  await lista.cargar(1)
  if (parametro('action') === 'nuevo' && puedeAqui('registrar')) { history.replaceState(null, '', location.pathname); formularioFeligres(null, lista.cargar) }
})
