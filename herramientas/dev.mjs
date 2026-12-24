// Servidor local para trabajar en el proyecto: npm run dev
// No necesita npm install. Solo atiende a esta computadora y recarga la página al guardar un archivo.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { watch } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUERTO = Number(process.env.PORT) || 5173
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8' }

// Recarga: va en un archivo aparte porque la política de seguridad de las páginas no admite código incrustado
const RECARGA = "let caido = false\nconst e = new EventSource('/__cambios')\ne.addEventListener('cambio', () => location.reload())\ne.onerror = () => { caido = true }\ne.onopen = () => { if (caido) location.reload() }\n"
const abiertas = new Set()
let reloj
watch(RAIZ, { recursive: true }, (_, archivo) => {
  if (!archivo || !/\.(html|css|js|svg|webp|png|jpg)$/i.test(archivo) || /(^|[\\/])(node_modules|\.git|supabase)([\\/]|$)/.test(archivo)) return
  clearTimeout(reloj)
  reloj = setTimeout(() => { for (const r of abiertas) r.write('event: cambio\ndata: 1\n\n') }, 120)
})

const servidor = createServer(async (pedido, respuesta) => {
  const responder = (codigo, tipo, cuerpo) => { respuesta.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); respuesta.end(pedido.method === 'HEAD' ? undefined : cuerpo) }
  if (!['GET', 'HEAD'].includes(pedido.method)) return responder(405, 'text/plain', 'Método no permitido')
  let ruta
  try { ruta = decodeURIComponent(pedido.url.split('?')[0]) } catch { return responder(400, 'text/plain', 'Dirección no válida') }
  if (ruta === '/__cambios') {
    respuesta.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); respuesta.write(': listo\n\n')
    abiertas.add(respuesta); pedido.on('close', () => abiertas.delete(respuesta)); return
  }
  if (ruta === '/__recarga.js') return responder(200, TIPOS['.js'], RECARGA)
  // Solo archivos de esta carpeta, y nunca los ocultos (.env, .git)
  let archivo = path.join(RAIZ, ruta.endsWith('/') ? ruta + 'index.html' : ruta)
  const dentro = path.relative(RAIZ, archivo)
  if (ruta.includes('\0') || dentro.startsWith('..') || path.isAbsolute(dentro) || dentro.split(path.sep).some((p) => p.startsWith('.'))) return responder(404, 'text/plain; charset=utf-8', 'No existe')
  try {
    if (!path.extname(archivo) && !(await stat(archivo).catch(() => null))) archivo += '.html'   // como GitHub Pages
    const tipo = TIPOS[path.extname(archivo).toLowerCase()] || 'text/plain; charset=utf-8'
    let cuerpo = await readFile(archivo)
    if (tipo.startsWith('text/html')) cuerpo = cuerpo.toString('utf8').replace('</body>', '<script src="/__recarga.js" defer></script>\n</body>')
    responder(200, tipo, cuerpo)
  } catch { responder(404, 'text/plain; charset=utf-8', `No existe: ${ruta}`) }
})

let puerto = PUERTO
servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && puerto < PUERTO + 20) { puerto++; servidor.listen(puerto, 'localhost') } else { console.error(`No se pudo iniciar: ${e.message}`); process.exit(1) }
})
servidor.on('listening', async () => {
  console.log(`\n  Registros Parroquiales\n\n  ➜  Local:  http://localhost:${puerto}/\n\n  Ctrl + clic para abrirlo. Ctrl + C para detenerlo.`)
  const config = await readFile(path.join(RAIZ, 'js', 'config.js'), 'utf8').catch(() => '')
  if (/SUPABASE_(URL|LLAVE)\s*=\s*(['"`])\2/.test(config)) console.log('\n  Falta llenar js/config.js con los datos de Supabase (paso 4 de LEEME.md).')
  if (/sb_secret_\w{8}/.test(config)) console.log('\n  ¡CUIDADO! js/config.js tiene una llave SECRETA. Cámbiala por la publishable antes de publicar.')
  console.log('')
})
servidor.listen(puerto, 'localhost')
