import { iniciar } from '../nucleo.js'
import { pantallaLibro } from '../sacramentos.js'
iniciar({ titulo: 'Matrimonios', bajada: '' }, (cuerpo) => pantallaLibro('boda', cuerpo))
