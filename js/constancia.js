// Constancias en PDF. Conservan el texto y el orden de las constancias del sistema anterior.
import { h, db, pedir, avisar, fechaLarga, hoy, CARGOS_CLERO } from './nucleo.js'
import { campo, ventana, boton, ocupado } from './componentes.js'

const limpiar = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '')
const NOMBRE = { bautismo: 'Bautismo', confirmacion: 'Confirmación', boda: 'Matrimonio', matrimonio: 'Matrimonio' }
const TIPO = { parroquia: 'Parroquia', catedral: 'Catedral', basilica: 'Basílica', cuasiparroquia: 'Cuasiparroquia', santuario: 'Santuario', capilla: 'Capilla', oratorio: 'Oratorio' }

export function pedirConstancia(tipo, fila, alTerminar) {
  const quien = tipo === 'boda' ? `${fila.esposo_nombre} y ${fila.esposa_nombre}` : fila.feligres_nombre
  const req = campo({ id: 'requisitos', etiqueta: 'La presente se extiende para requisitos de', ic: 'comment', max: 200, marcador: tipo === 'boda' ? 'Ej. Visa, trámite civil…' : 'Ej. Primera comunión, Matrimonio…', atributos: { autocomplete: 'on' }, ayuda: 'Se imprime en la constancia y queda en el historial. No cambia el asiento del libro.' })
  const btn = boton('Generar PDF', { ic: 'file-pdf', alPulsar: () => ocupado(btn, async () => {
    const base = tipo === 'boda' ? `ConstanciaMatrimonio_${limpiar(fila.esposo_nombre)}Y${limpiar(fila.esposa_nombre)}` : `Constancia${limpiar(NOMBRE[tipo])}_${limpiar(fila.feligres_nombre)}`
    const archivo = `${base}_${hoy().replace(/-/g, '')}.pdf`
    const d = await pedir(db.rpc('emitir_constancia', { p_tipo: tipo, p_id: fila.id, p_requisitos: req.valor, p_archivo: archivo }))
    await generarPDF(tipo, d, archivo); w.cerrar(); avisar(`Constancia N.º ${d.numero} generada`); alTerminar?.()
  }) })
  const w = ventana({ titulo: `Constancia de ${NOMBRE[tipo]}`, ic: 'file-pdf', ancho: 'chica', contenido: [h('p', {}, h('strong', {}, quien)), req.nodo], pie: [boton('Cancelar', { clase: 'secundario', alPulsar: () => w.cerrar() }), btn] })
  req.control.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); btn.click() } })
}

async function imagenPNG(imagen, altoMax) {
  try {
    const img = new Image(); img.src = imagen; await img.decode()
    const alto = Math.min(altoMax, img.naturalHeight), c = document.createElement('canvas'); c.height = alto; c.width = Math.round(img.naturalWidth * alto / img.naturalHeight)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return { datos: c.toDataURL('image/png'), razon: c.width / c.height }
  } catch { return null }   // sin imagen la constancia sale igual
}
// La imagen para constancias va a la izquierda y de fondo; la del patrono, a la derecha. Si la parroquia solo tiene la del patrono, va a la izquierda
async function imagenesDe(parroquia) {
  const x = await pedir(db.from('parroquias').select('*').eq('id', parroquia).single()).catch(() => ({}))
  const [propia, patrono] = await Promise.all([x.imagen_constancia && imagenPNG(x.imagen_constancia, 800), x.imagen && imagenPNG(x.imagen, 500)])
  return { fondo: propia, izquierda: propia || patrono, derecha: propia && patrono }
}

// sello: texto que cruza la hoja cuando la constancia ya no vale (se guarda solo como comprobante de lo que se extendió)
export async function generarPDF(tipo, d, archivo, sello) {
  const p = d.parroquia, doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' }), A = 612, L = 72, R = A - 72
  const color = (c) => doc.setTextColor(...c), OSCURO = [60, 36, 16], CAFE = [107, 68, 35], ORO = [201, 184, 154]
  doc.setProperties({ title: `Constancia de ${NOMBRE[tipo]} ${d.numero}`, author: p.nombre, subject: `Constancia de ${NOMBRE[tipo]}` })
  doc.setDrawColor(...ORO); doc.setLineWidth(1.4).rect(36, 36, A - 72, 720); doc.setLineWidth(0.5).rect(41, 41, A - 82, 710)
  const { fondo, izquierda, derecha } = await imagenesDe(p.id)
  if (fondo) {   // marca de agua: centrada, muy tenue y debajo del texto
    const ancho = Math.min(390, 430 * fondo.razon), alto = ancho / fondo.razon
    doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.08 })); doc.addImage(fondo.datos, 'PNG', (A - ancho) / 2, 420 - alto / 2, ancho, alto, 'izquierda', 'FAST'); doc.restoreGraphicsState()
  }
  if (sello) {
    const g = 50 * Math.PI / 180; let tam = 110; doc.setFont('helvetica', 'bold').setFontSize(tam); while (doc.getTextWidth(sello) > 640) doc.setFontSize(tam -= 4)
    const w = doc.getTextWidth(sello); doc.setTextColor(240, 200, 196); doc.text(sello, A / 2 - Math.cos(g) * w / 2 + Math.sin(g) * tam * 0.35, 410 + Math.sin(g) * w / 2 + Math.cos(g) * tam * 0.35, { angle: 50 })
  }
  for (const [img, lado] of [[izquierda, 'izquierda'], [derecha, 'derecha']]) if (img) { const ancho = Math.min(92 * img.razon, 80); doc.addImage(img.datos, 'PNG', lado === 'derecha' ? A - 60 - ancho : 60, 56, ancho, ancho / img.razon, lado, 'FAST') }
  // Encabezado según la jerarquía de la parroquia
  const centro = (t, y, tam, estilo = 'normal', c = OSCURO, ancho = 350) => { doc.setFont('times', estilo).setFontSize(tam); color(c); const ls = doc.splitTextToSize(t, ancho); doc.text(ls, A / 2, y, { align: 'center' }); return y + ls.length * tam * 1.15 }
  let y = centro(p.arquidiocesis || p.diocesis, 72, 12)
  if (p.arquidiocesis) y = centro(p.diocesis, y, 12)
  if (p.vicaria) y = centro(p.vicaria, y, 12)
  if (!new RegExp(`^${TIPO[p.tipo]}`, 'i').test(p.nombre)) y = centro(TIPO[p.tipo], y + 6, 14)
  y = centro(p.nombre, y + 10, 20, 'bold', CAFE)
  y = Math.max(y, 158); doc.setDrawColor(...ORO).setLineWidth(1).line(60, y, A - 60, y)
  doc.setFont('times', 'normal').setFontSize(10); color(CAFE); doc.text(`N.º ${d.numero}`, R + 12, y + 16, { align: 'right' })
  y = centro(`Constancia de ${NOMBRE[tipo]}`, y + 40, 19, 'bold') + 14
  // Renglones: etiqueta y dato sobre línea punteada
  const renglon = (et, valor, libre) => {
    if (!valor && !libre) valor = '— — —'   // un dato vacío no debe poder rellenarse a mano
    doc.setFont('times', 'normal').setFontSize(12.5); color(OSCURO); doc.text(et, L, y)
    const x = L + doc.getTextWidth(et) + 6, lineas = valor ? (doc.setFont('times', 'bold'), doc.splitTextToSize(String(valor), R - x)) : ['']
    lineas.forEach((t, i) => { doc.setFont('times', 'bold'); if (t) doc.text(t, x + 2, y); doc.setDrawColor(170, 150, 120).setLineWidth(0.5).setLineDashPattern([1, 2], 0).line(x, y + 3, R, y + 3).setLineDashPattern([], 0); if (i < lineas.length - 1) y += 18 }); y += 25
  }
  const libro = () => { doc.setFont('times', 'normal').setFontSize(12.5); let x = L; for (const [e, v] of [['Libro: ', d.libro], ['Folio: ', d.folio], ['Acta: ', d.partida]]) { doc.setFont('times', 'normal').text(e, x, y); x += doc.getTextWidth(e); doc.setFont('times', 'bold').text(String(v), x, y); x += doc.getTextWidth(String(v)) + 34 } y += 25 }
  const padrinos = d.padrino && d.madrina ? `${d.padrino} y ${d.madrina}` : d.padrino || d.madrina
  renglon('En esta Parroquia el día:', fechaLarga(d.fecha))
  if (tipo === 'bautismo') {
    renglon('Se bautizó a:', d.nombre); renglon('Que nació el:', fechaLarga(d.nacimiento)); renglon('Hijo(a) de:', d.padre); renglon('y de:', d.madre); renglon('Padrinos:', padrinos)
    renglon('Notas marginales:', [d.notas_marginales, d.observaciones].filter(Boolean).join(' '))
  } else if (tipo === 'confirmacion') { renglon('Fue confirmado(a):', d.nombre); renglon('Hijo(a) de:', d.padre); renglon('y de:', d.madre); renglon('Quien fue bautizado(a) en:', d.lugar_bautismo); renglon('Padrinos:', padrinos)
  } else {
    renglon('Contrajo matrimonio:', d.esposo); renglon('Hijo de:', d.padre_esposo); renglon('y de:', d.madre_esposo); renglon('Con:', d.esposa); renglon('Hija de:', d.padre_esposa); renglon('y de:', d.madre_esposa); renglon('Testigos:', `${d.testigo1} y ${d.testigo2}`)
    if (d.fin_vinculo) renglon('Nota:', `Vínculo terminado por ${d.fin_vinculo === 'disolucion' ? 'disolución' : d.fin_vinculo} el ${fechaLarga(d.fin_vinculo_fecha)}`)
  }
  renglon('Celebró:', d.celebrante && `${d.celebrante} (${CARGOS_CLERO[d.celebrante_cargo] || ''})`)
  libro()
  renglon('La presente certificación se extiende para requisitos de:', d.requisitos, true)
  y += 4; doc.setFont('times', 'normal').setFontSize(12.5); color(OSCURO)
  doc.text(`${[p.municipio || p.nombre, p.departamento].filter(Boolean).join(', ')}, ${fechaLarga(d.emision)}`, L, y)
  // Firma del párroco y lugar para el sello (c. 535 §3)
  y = Math.max(y + 62, 660); doc.setDrawColor(...OSCURO).setLineWidth(0.7).line(206, y, 406, y)
  centro(`Pbro. ${d.parroco}`, y + 15, 12, 'bold'); centro('Párroco', y + 29, 11)
  doc.setFont('times', 'italic').setFontSize(9); color([160, 140, 110]); doc.text('Sello parroquial', 486, y + 4, { align: 'center' })
  centro([p.direccion, p.municipio, p.departamento].filter(Boolean).join(', ') + (p.telefono ? `  ·  Tel. ${p.telefono}` : ''), 742, 9.5, 'normal', CAFE, 480)
  doc.save(sello ? archivo.replace(/(\.pdf)?$/i, '_ANULADA.pdf') : archivo)
}
