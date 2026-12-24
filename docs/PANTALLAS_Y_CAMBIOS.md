# Pantallas: qué se llena solo, qué no se edita y qué cambió

Comparado con la copia más reciente del sistema anterior (la de la unidad E, abril de 2026).

## Pantalla por pantalla

**Feligreses**
- Se llena solo: el departamento, al elegir el municipio. Sugerencias en lugar de nacimiento, aldea, municipio y departamento.
- No se edita: la ficha de otra parroquia; la parroquia de origen cuando ya hay bautismo en el sistema.
- Antes de guardar avisa si ya existe alguien parecido, para no duplicarlo.

**Bautismos y Confirmaciones**
- Se llena solo: celebrante y párroco que firma (con el párroco actual), los datos y padres de la persona, y el siguiente número de partida si lo aceptas.
- No se edita: la parroquia si solo tienes una; la persona de un asiento ya guardado (si es un error, se anula y se registra de nuevo).
- Si la persona no existe, se registra ahí mismo sin perder lo escrito.

**Matrimonios**
- Se llena solo: los padres de cada contrayente, desde su ficha, y dónde consta su bautismo.
- No se edita: esos padres (se corrigen en la ficha).
- Bloquea a quien ya tiene un matrimonio vigente y dice dónde y cuándo fue. Los dos testigos son obligatorios.

**Clérigos**: quien ya celebró no se borra; se le quita "Activo" y deja de aparecer en registros nuevos, sin afectar los antiguos.

**Inicio**: el administrador de una parroquia ve sus *Primeros pasos* (datos de la parroquia, párroco y usuarios) hasta completarlos.

**Parroquias**
- Abre con las habilitadas; el filtro *Estado* muestra las del directorio que están por habilitar.
- *Habilitar parroquia* (solo superadmin): se busca en el directorio y en el mismo paso se crea o se asigna su administrador. Sin administrador no se habilita.
- El superadmin edita todo; el canciller, nombre y párroco; el admin de la parroquia, su párroco y sus datos; el párroco, solo los datos de contacto.
- *Quién administra y supervisa* (solo superadmin): muestra y agrega al admin, al equipo y a quienes la ven desde el decanato, la vicaría y la diócesis.

**Diócesis y decanatos**: la estructura solo la cambia el superadmin, porque de ella depende quién ve cada parroquia.

**Reportes**: resumen, los tres libros, historial de constancias y exportación para Excel. Cada quien ve solo lo que su cargo permite.

**Usuarios**: el superadmin ve todos; el admin de la parroquia, los suyos. **Auditoría**: superadmin, admin de la parroquia y párroco. **Mi cuenta**: cambiar contraseña.

## Fallas del sistema anterior que quedaron corregidas
- El límite por parroquia solo se aplicaba en las listas: se podía abrir, editar y registrar en otra parroquia.
- El usuario de solo lectura podía guardar cambios.
- Dos parroquias no podían usar el mismo libro, folio y partida.
- "Ya está casado" bloqueaba a cualquier persona.
- Si se cambiaba el texto después de elegir a alguien, se guardaba la persona anterior.
- Los totales y gráficas de los reportes ignoraban los filtros.
- Al crear una parroquia no se guardaban el párroco ni las observaciones.
- Con un clérigo inactivo no se podían corregir registros antiguos.
- Borrar a un feligrés podía dejar matrimonios sin el dato del padre.
- La auditoría guardaba contraseñas.
- Un texto con código HTML podía ejecutarse en la pantalla.
- Una partida repetida aparecía como "Error de conexión".

## Lo que cambió a propósito
- **Anular en vez de borrar** los asientos, con motivo y fecha.
- **Los requisitos de la constancia** ya no reemplazan las observaciones del asiento: quedan en el historial de constancias.
- **Datos vacíos en la constancia** salen con guiones, para que nadie los rellene a mano. "Para requisitos de" sí puede ir en blanco.
- **Cargos** según la jerarquía de la Iglesia, en lugar de los cuatro roles anteriores.
