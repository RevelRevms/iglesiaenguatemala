// Función "usuarios": crea usuarios y restablece contraseñas.
// Es lo único que usa la llave secreta de Supabase, por eso vive en el servidor.
// La base de datos decide quién puede: el superadministrador, todas las cuentas;
// el administrador de una parroquia, solo las de su parroquia.
import { createClient } from 'npm:@supabase/supabase-js@2'

const DOMINIO = 'registros.local' // igual que en js/config.js

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

class Aviso extends Error {}

// Supabase entrega las llaves con nombres nuevos o antiguos, según el proyecto
function llaves(nuevas: string, antigua: string, propia?: string): string[] {
  const lista: string[] = []
  if (propia && Deno.env.get(propia)) lista.push(Deno.env.get(propia)!)
  try { lista.push(...Object.values(JSON.parse(Deno.env.get(nuevas) ?? '{}')) as string[]) } catch { /* sin llaves nuevas */ }
  if (Deno.env.get(antigua)) lista.push(Deno.env.get(antigua)!)
  return lista
}

function revisarClave(clave: unknown): string {
  if (typeof clave !== 'string' || clave.length < 8 || clave.length > 72 || !/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(clave) || !/\d/.test(clave)) {
    throw new Aviso('La contraseña debe tener al menos 8 caracteres, con letras y números')
  }
  return clave
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const publica = llaves('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')[0]
    const secretas = llaves('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY', 'CLAVE_SERVICIO')
    const opciones = { auth: { persistSession: false, autoRefreshToken: false } }

    // Quien llama, con sus propios permisos: la base decide qué puede hacer
    const autorizacion = req.headers.get('Authorization') ?? ''
    if (!/^Bearer .+/.test(autorizacion)) return responder({ error: 'Inicia sesión' }, 401)
    const quien = createClient(url, publica, { ...opciones, global: { headers: { Authorization: autorizacion } } })
    const { data: sesion, error: errorSesion } = await quien.rpc('mi_sesion')
    if (errorSesion || !sesion) return responder({ error: 'Tu sesión no es válida. Entra de nuevo.' }, 401)
    if (!sesion.es_superadmin && !sesion.puede?.usuarios?.length) return responder({ error: 'No tienes permiso para gestionar usuarios' }, 403)

    // La primera llave secreta que funcione
    let admin = null
    for (const llave of secretas) {
      const c = createClient(url, llave, opciones)
      if (!(await c.auth.admin.listUsers({ page: 1, perPage: 1 })).error) { admin = c; break }
    }
    if (!admin) throw new Aviso('La función no tiene una llave secreta válida. Agrega CLAVE_SERVICIO en Edge Functions → Secrets.')

    const d = await req.json()
    if (d.accion === 'crear') {
      const username = String(d.username ?? '').trim().toLowerCase()
      if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(username)) throw new Aviso('El usuario lleva de 3 a 50 letras, números, puntos o guiones, sin espacios')
      const clave = revisarClave(d.clave)
      const { data, error } = await admin.auth.admin.createUser({ email: `${username}@${DOMINIO}`, password: clave, email_confirm: true })
      if (error) throw new Aviso(/already|registered|exists/i.test(error.message) ? 'Ese nombre de usuario ya está en uso' : `No se pudo crear: ${error.message}`)
      const { error: e2 } = await quien.rpc('crear_perfil', {
        p_id: data.user.id, p_username: username, p_nombre: String(d.nombre ?? ''), p_email: d.email || null, p_superadmin: d.es_superadmin === true, p_asignaciones: d.asignaciones ?? [],
      })
      if (e2) { await admin.auth.admin.deleteUser(data.user.id); throw new Aviso(e2.message) }
      return responder({ id: data.user.id })
    }
    if (d.accion === 'clave') {
      const clave = revisarClave(d.clave)
      // Primero el permiso, después el cambio
      const { data: puede } = await quien.rpc('puede_gestionar_usuario', { p_id: d.id })
      if (puede !== true) return responder({ error: 'Esa cuenta la gestiona el superadministrador' }, 403)
      const { error } = await admin.auth.admin.updateUserById(String(d.id), { password: clave })
      if (error) throw new Aviso(`No se pudo cambiar la contraseña: ${error.message}`)
      const { error: e2 } = await quien.rpc('clave_restablecida', { p_id: d.id })
      if (e2) throw new Aviso(e2.message)
      return responder({ ok: true })
    }
    throw new Aviso('Acción no válida')
  } catch (e) {
    if (e instanceof Aviso) return responder({ error: e.message }, 400)
    console.error(e)
    return responder({ error: 'Error interno de la función' }, 500)
  }
})
