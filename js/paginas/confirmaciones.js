import { iniciar } from '../nucleo.js'
import { pantallaLibro } from '../sacramentos.js'
iniciar({ titulo: 'Confirmaciones', bajada: '' }, (cuerpo) => pantallaLibro('confirmacion', cuerpo))
