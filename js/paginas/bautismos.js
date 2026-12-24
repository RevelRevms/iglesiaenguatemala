import { iniciar } from '../nucleo.js'
import { pantallaLibro } from '../sacramentos.js'
iniciar({ titulo: 'Bautismos', bajada: '' }, (cuerpo) => pantallaLibro('bautismo', cuerpo))
