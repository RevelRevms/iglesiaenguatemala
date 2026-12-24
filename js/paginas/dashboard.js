import { iniciar, h, db, pedir, yo, puedeAqui, icono, fecha, cargoTexto, parroquiaDeTrabajo } from '../nucleo.js'
import { IMAGEN_PORTADA } from '../config.js'
import { LIBROS } from '../sacramentos.js'

// Lo que el administrador de una parroquia recién habilitada tiene que dejar listo. Desaparece cuando está completo.
async function primerosPasos(cuerpo) {
  const id = yo.cargos.find((c) => c.cargo === 'admin_parroquia' && yo.parroquias.some((p) => p.id === c.parroquia_id && p.activo) && (parroquiaDeTrabajo()?.id ?? c.parroquia_id) === c.parroquia_id)?.parroquia_id
  if (!id) return
  const [p, usuarios, clero] = await Promise.all([pedir(db.from('v_parroquias').select('*').eq('id', id).single()), pedir(db.from('v_usuarios').select('id').eq('activo', true).neq('id', yo.id).contains('asignaciones', JSON.stringify([{ ambito: 'parroquia', lugar_id: id }])).limit(1)), pedir(db.from('clerigos').select('id').eq('activo', true).eq('parroquia_actual_id', id).limit(1))])
  const faltan = [['dirección', p.direccion], ['teléfono', p.telefono], ['santo patrono', p.santo_patrono], ['imagen', p.tiene_imagen]].filter((x) => !x[1]).map((x) => x[0])
  const pasos = [
    [!faltan.length, 'Completa los datos de tu parroquia', `Falta: ${faltan.join(', ')}. Salen en las constancias.`, `parroquias.html?editar=${id}`, 'Completar'],
    [!!p.parroco_actual_id, 'Indica quién es el párroco', clero.length ? 'Elígelo como “Párroco actual” en los datos de tu parroquia. Firma los libros y las constancias.' : 'Agrégalo en Clérigos con tu parroquia y después elígelo en los datos de tu parroquia. Firma los libros y las constancias.', clero.length ? `parroquias.html?editar=${id}` : 'clerigos.html?action=nuevo', clero.length ? 'Elegir' : 'Agregar'],
    [!!usuarios.length, 'Crea los usuarios de tu parroquia', 'El párroco, la secretaria y quien registre o consulte.', 'usuarios.html?action=nuevo', 'Crear']]
  if (pasos.every((x) => x[0])) return
  cuerpo.querySelector('.numeros').before(h('section', { class: 'content-section' }, h('h2', {}, 'Primeros pasos'), h('ul', { class: 'supervision' }, pasos.map(([listo, titulo, texto, url, hacer]) =>
    h('li', {}, h('div', {}, h('strong', {}, icono(listo ? 'check-circle' : 'circle'), ` ${titulo}`), h('span', {}, listo ? 'Listo' : texto)), listo ? null : h('a', { class: 'btn donate-btn secundario chico', href: url }, hacer))))))
}

iniciar({ titulo: 'Inicio' }, async (cuerpo) => {
  // La entrada animada de la Web SADP, solo la primera vez tras iniciar sesión
  try { if (!sessionStorage.getItem('saludo')) { document.getElementById('main').classList.add('con-entrada'); sessionStorage.setItem('saludo', '1') } } catch { /* sin almacenamiento: sin animación */ }
  const p = parroquiaDeTrabajo(), numeros = h('div', { class: 'numeros' }), recientes = h('div', { class: 'recientes' }, h('p', {}, 'Cargando…')), foto = h('div', { class: 'welcome-image' })
  cuerpo.append(h('div', { class: 'welcome-content tablero-cabeza' }, h('div', { class: 'welcome-text' }, h('h1', { class: 'welcome-title' }, /^(super)?admin/i.test(yo.nombre) ? '¡Bienvenido!' : `Hola, ${yo.nombre.split(' ')[0]}`), h('p', { class: 'welcome-subtitle' }, cargoTexto()), h('p', { class: 'welcome-quote' }, yo.es_superadmin || yo.cargos.length ? p && yo.parroquias.length > 1 ? `Estás trabajando en ${p.nombre}.` : yo.parroquias.length ? `Tienes a la vista ${yo.parroquias.length === 1 ? yo.parroquias[0].nombre : `${yo.parroquias.length} parroquias`}.` : 'Aún no hay parroquias habilitadas a tu cargo.' : 'Tu usuario aún no tiene cargo asignado. Habla con el administrador.')), foto), numeros)
  if (puedeAqui('registrar')) cuerpo.append(h('section', { class: 'quick-access' }, h('h3', {}, 'Accesos rápidos'), h('div', { class: 'quick-links' },
    [['feligreses.html', 'user-plus', 'Nuevo feligrés'], ['bautismos.html', 'water', 'Nuevo bautismo'], ['confirmaciones.html', 'dove', 'Nueva confirmación'], ['bodas.html', 'ring', 'Nuevo matrimonio']].map(([u, i, t]) => h('a', { href: `${u}?action=nuevo`, class: 'quick-link' }, icono(i), h('span', {}, t))))))
  cuerpo.append(h('section', { class: 'content-section' }, h('h2', {}, 'Actividad reciente'), recientes))
  primerosPasos(cuerpo).catch(() => {})
  // Se ve la imagen de la parroquia de trabajo; con todas a la vista, la general
  const general = () => foto.append(h('img', { src: IMAGEN_PORTADA, alt: '' }))
  if (!p) general()
  else pedir(db.from('parroquias').select('imagen').eq('id', p.id).single()).then(({ imagen }) => { if (imagen) foto.append(h('img', { src: imagen, alt: '' })); else general() }).catch(general)
  const t = await pedir(db.rpc('tablero', { p_parroquia: p?.id ?? null }))
  const mes = new Date().toLocaleDateString('es-GT', { month: 'long' })
  numeros.replaceChildren(...[['users', 'Feligreses', t.feligreses, p ? 'a cargo de esta parroquia' : 'en todas las parroquias', 'feligreses.html'], ['water', 'Bautismos', t.mes.bautismo, `en ${mes} · ${t.anio.bautismo} este año`, 'bautismos.html'], ['dove', 'Confirmaciones', t.mes.confirmacion, `en ${mes} · ${t.anio.confirmacion} este año`, 'confirmaciones.html'], ['ring', 'Matrimonios', t.mes.boda, `en ${mes} · ${t.anio.boda} este año`, 'bodas.html']]
    .map(([i, n, v, s, u]) => h('a', { class: 'numero contact-card', href: u }, h('div', { class: 'contact-icon' }, icono(i)), h('h3', {}, n), h('div', { class: 'stat-number' }, v.toLocaleString('es-GT')), h('p', {}, s))))
  recientes.replaceChildren(...(t.recientes.length ? t.recientes.map((r) => h('a', { class: 'reciente', href: `${LIBROS[r.tipo].tabla}.html?ver=${r.id}` }, icono(LIBROS[r.tipo].ic), h('div', {}, h('strong', {}, r.nombre), h('span', {}, `${LIBROS[r.tipo].nombre} · ${fecha(r.fecha)}${yo.parroquias.length > 1 && !p ? ` · ${r.parroquia}` : ''}`)))) : [h('p', {}, 'Aún no hay registros. Cuando registres el primero aparecerá aquí.')]))
})
