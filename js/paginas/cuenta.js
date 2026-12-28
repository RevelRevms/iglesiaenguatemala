import { iniciar, h, db, pedir, yo, avisar, Fallo, traducir } from '../nucleo.js'
import { campo, boton, ocupado, datos } from '../componentes.js'
iniciar({ titulo: 'Mi cuenta', bajada: '' }, async (cuerpo) => {
  const C = (id, etiqueta, auto) => campo({ id, etiqueta, ic: 'lock', tipo: 'password', requerido: true, max: 72, atributos: { autocomplete: auto } })
  const actual = C('actual', 'Contraseña actual', 'current-password'), nueva = C('nueva', 'Contraseña nueva', 'new-password'), otra = C('otra', 'Repite la contraseña nueva', 'new-password'), alerta = h('div', { class: 'aviso-formulario', role: 'alert', hidden: !yo.debe_cambiar_clave }, yo.debe_cambiar_clave ? 'Antes de empezar, elige una contraseña que solo tú conozcas.' : '')
  nueva.ayuda('Mínimo 8 caracteres, con letras y números')
  const decir = (m) => { alerta.textContent = m; alerta.hidden = false }, btn = boton('Cambiar contraseña', { ic: 'save', tipo: 'submit' })
  const form = h('form', { class: 'content-section formulario-cuenta', noValidate: true, onsubmit: (e) => { e.preventDefault(); if (![actual, nueva, otra].map((c) => c.validar()).every(Boolean)) return; ocupado(btn, async () => {
    const n = nueva.control.value
    if (n.length < 8 || !/\d/.test(n) || !/[a-záéíóúñ]/i.test(n)) { nueva.error('Mínimo 8 caracteres, con letras y números'); return }
    if (n !== otra.control.value) { otra.error('No coincide con la contraseña nueva'); return }
    if (n === actual.control.value) { nueva.error('Elige una distinta de la actual'); return }
    // El correo con el que entró: el del superadmin se escribe en Supabase y puede no terminar en @registros.local
    const correo = (await db.auth.getSession()).data.session?.user.email
    const r = await db.auth.signInWithPassword({ email: correo, password: actual.control.value })
    if (r.error) { if (r.error.status === 400) { actual.error('La contraseña actual no es correcta'); return } throw new Fallo(traducir(r.error)) }
    const { error } = await db.auth.updateUser({ password: n, current_password: actual.control.value })
    if (error?.code === 'current_password_invalid') { actual.error('La contraseña actual no es correcta'); return }
    if (error?.code === 'same_password') { nueva.error('Elige una distinta de la actual'); return }
    if (error) throw new Fallo(/weak|pwned/i.test(error.message) ? 'Esa contraseña es muy común. Elige otra.' : traducir(error))
    await pedir(db.rpc('clave_cambiada')); await db.auth.signOut({ scope: 'others' }); avisar('Contraseña cambiada'); if (yo.debe_cambiar_clave) setTimeout(() => location.replace('dashboard.html'), 900); else form.reset()
  }, decir) } }, h('h2', {}, 'Contraseña'), alerta, actual.nodo, nueva.nodo, otra.nodo, btn)
  const cargos = await pedir(db.from('cargos').select('cargo,descripcion'))
  cuerpo.append(h('div', { class: 'grid-2' }, form, h('section', { class: 'content-section' }, h('h2', {}, 'Tus datos'), datos([['Nombre', yo.nombre], ['Usuario', yo.username], ['Correo', yo.email]]), h('h3', { class: 'subtitulo' }, 'Lo que puedes hacer'), yo.es_superadmin ? h('p', {}, 'Superadministrador: habilitas parroquias, defines quién las supervisa y administras todo el sistema.') : h('ul', { class: 'lista-cargos' }, yo.cargos.map((c) => h('li', {}, h('strong', {}, `${c.nombre} · ${c.lugar}`), h('span', {}, cargos.find((x) => x.cargo === c.cargo)?.descripcion)))))))
})
