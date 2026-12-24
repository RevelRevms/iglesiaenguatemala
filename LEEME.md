# Registros Parroquiales en Supabase

Sistema de bautismos, confirmaciones y matrimonios para varias parroquias.
Las páginas son HTML, CSS y JavaScript; la base de datos, las contraseñas y los permisos viven en Supabase.
Publicado no necesita Node ni MySQL. Node solo se usa para trabajar en tu computadora con `npm run dev`.

## Instalación (una sola vez)

### 1. Crear el proyecto y la base de datos
1. En [supabase.com](https://supabase.com) crea un proyecto nuevo y guarda la contraseña de la base en un lugar seguro.
2. Abre **SQL Editor**, pega todo el contenido de `supabase/INSTALAR_TODO.sql` y pulsa **Run**.
   Si algo falla no se instala nada: puedes corregir y volver a correrlo.
3. En otra consulta pega `supabase/06_iglesia_en_guatemala.sql` y pulsa **Run**. Carga las diócesis, vicarías, decanatos y parroquias del país,
   todas las parroquias **por habilitar**. No cambia lo que ya tengas y se puede correr varias veces. Al final muestra cuántas entraron por diócesis.

### 2. Crear tu usuario superadmin
1. En **Authentication → Sign In / Providers** desactiva **Allow new users to sign up**. Así nadie se registra por su cuenta.
2. En el mismo lugar, en el proveedor **Email**, pon **8** como largo mínimo de contraseña.
3. En **Authentication → Users → Add user** crea el usuario con el correo `superadmin@registros.local`,
   tu contraseña y la opción de confirmar el correo automáticamente marcada. (Ese correo no existe ni hace falta: es solo el nombre interno.)
4. En **SQL Editor** ejecuta:

   ```sql
   select public.hacer_superadmin('superadmin@registros.local');
   ```

   Debe responder: *Listo. Entra al sistema con el usuario: superadmin*.

### 3. Publicar la función `usuarios`
Es la que crea cuentas y restablece contraseñas; por eso vive en el servidor.
1. En **Edge Functions → Deploy a new function → Via Editor**, ponle el nombre exacto `usuarios`.
2. Borra el ejemplo, pega el contenido de `supabase/functions/usuarios/index.ts` y publícala.
3. En los detalles de la función, **desactiva la verificación de JWT**. La función revisa por sí misma quién la llama y qué puede hacer.
4. Solo si al crear un usuario dice que no tiene una llave secreta válida: en **Edge Functions → Secrets** agrega `CLAVE_SERVICIO`
   con una llave secreta (`sb_secret_…`) de **Settings → API Keys**.

### 4. Conectar las páginas
Abre `js/config.js` y llena:
- `SUPABASE_URL`: la dirección del proyecto, como `https://abcdefgh.supabase.co`
- `SUPABASE_LLAVE`: la llave **publishable** (`sb_publishable_…`) de **Settings → API Keys**

La llave publishable puede quedar a la vista. **Nunca** pongas aquí la llave secreta (`sb_secret_…` o `service_role`).

### 5. Probar y publicar
- En tu computadora: abre esta carpeta en VS Code, abre la terminal (**Terminal → Nueva terminal**) y ejecuta:

  ```bash
  npm run dev
  ```

  Abre la dirección que muestra, normalmente `http://localhost:5173/`. No hace falta `npm install`, solo tener Node. Al guardar un archivo la página se recarga sola.
  Con doble clic en `index.html` no funciona, porque el navegador bloquea los módulos.
- En GitHub Pages: sube el contenido de esta carpeta. No contiene contraseñas.

### 6. Primeros pasos dentro del sistema (como superadmin)
1. **Parroquias → Habilitar parroquia**: búscala por nombre, municipio, colonia o como la conocen.
2. En el mismo paso crea a su **administrador**, o asígnale el cargo a alguien que ya tiene usuario. Sin administrador no se habilita.
3. Ese administrador entra, cambia su contraseña y en **Inicio** ve sus *Primeros pasos*: completar los datos de su parroquia, indicar al párroco y crear a sus usuarios.
4. Si quieres, en **Parroquias → Quién administra y supervisa** agrega a su decano, vicario u obispo.

A una parroquia que ya estaba habilitada sin administrador (sale como **Sin admin**), agrégaselo en **Quién administra y supervisa**.

## El directorio de parroquias
El archivo `06_iglesia_en_guatemala.sql` trae 16 jurisdicciones, 6 vicarías, 46 decanatos o zonas y 496 lugares (parroquias, cuasiparroquias, rectorías y santuarios).

| Jurisdicción | En la lista | Fuente |
|---|---|---|
| Santiago de Guatemala | 193 | Directorio oficial del Arzobispado |
| Los Altos | 39 | Sitio oficial |
| Sololá-Chimaltenango | 51 | Sitio oficial |
| Huehuetenango | 31 | Sitio oficial. Solo publica qué parroquias son del Decanato Centro |
| Quiché | 30 | Sitio oficial, por regiones |
| Zacapa | 24 de 24 | Calendario diocesano del Congreso Eucarístico 2024 |
| La Verapaz | 34 de 37 | Directorio oficial, por zonas pastorales |
| Escuintla | 18 de 19 | Nombramientos del obispado y GCatholic |
| Jalapa | 18 de 21 | Estudio de la USAC (distribución de 1951 a 1969): confirmar |
| Izabal | 14 de 19 | Presentación del vicariato |
| Suchitepéquez-Retalhuleu | 14 de 25 | Listas históricas y Wikipedia: confirmar |
| Jutiapa | 11 de 16 | Listas históricas: confirmar |
| Santa Rosa | 7 de 24 | GCatholic y listas históricas |
| San Marcos | 6 de 30 | Nombramientos de la Conferencia Episcopal y GCatholic |
| Petén | 4 de 18 | Conferencia Episcopal y GCatholic |
| Esquipulas | 2 de 6 | Conferencia Episcopal |

- En 64 parroquias la nota dice **Por confirmar** o **confirmar que siga vigente**. Revísala al habilitarlas.
- Las que faltan se agregan en **Habilitar parroquia → Agrégala tú**.
- Las parroquias por habilitar no aparecen en los libros, reportes ni usuarios. Sí se pueden elegir como **parroquia de origen** de un feligrés bautizado en otro lugar.

## Quién puede hacer qué

| Usuario | Qué ve | Qué puede hacer |
|---|---|---|
| **Superadmin** | Todo | Habilita parroquias, define la jerarquía, nombra a los admin y a quienes supervisan. También puede hacer todo lo demás. |
| **Admin de la parroquia** | Su parroquia | Completa los datos de su parroquia, crea y gestiona sus usuarios, cambia su párroco actual. Registra, corrige, anula y extiende constancias. |
| **Párroco** | Su parroquia | Registra, corrige, anula, extiende constancias, agrega clérigos, edita los datos de contacto, ve la auditoría. |
| **Vicario parroquial / Secretario** | Su parroquia | Registra, corrige y extiende constancias. No anula. |
| **Solo consulta** | Su parroquia | Nada más mira. |
| **Decano** | Las parroquias de su decanato | Solo mira. Si además es párroco, edita en la suya. |
| **Vicario episcopal** | Las de su vicaría | Solo mira. |
| **Obispo / Vicario general** | Las de su diócesis | Solo mira. |
| **Canciller** | Las de su diócesis | Mantiene clérigos, párrocos y datos de las parroquias. No habilita parroquias ni toca los libros. |

Una persona puede tener varios cargos en la misma cuenta.

**El admin de una parroquia no puede:** nombrar a otro admin, dar cargos de supervisión, ni tocar cuentas que también tengan cargos fuera de su parroquia.
Por ejemplo, si el decano es a la vez su párroco, esa cuenta la gestiona el superadmin; de otro modo, cambiándole la contraseña podría entrar con los permisos de decano.

**Feligreses:** todas las parroquias ven la ficha completa y la usan en sus sacramentos. Solo la edita la parroquia donde la persona fue bautizada
(o la que la registró, mientras no haya bautismo en el sistema).

## Reglas de los libros
- Los asientos no se borran: se **anulan** con un motivo y se pueden restaurar.
- Libro, folio y partida no se repiten dentro de una parroquia; dos parroquias sí pueden tener los mismos números.
- Un bautismo y una confirmación por persona. No se puede casar quien tiene un matrimonio vigente;
  el párroco o el admin puede anotar que el vínculo terminó (viudez, nulidad o disolución).
- El padrino es hombre, la madrina es mujer, y los dos testigos son distintos.
- La constancia de bautismo lleva las notas marginales (confirmación y matrimonio) que consten en el sistema.
- Cada constancia tiene número por parroquia y año, y se puede volver a descargar igual desde Reportes.
- En una parroquia inhabilitada, sus usuarios consultan pero no registran.

## Seguridad
- Los permisos se revisan en la base de datos, no solo en la pantalla.
- La sesión se cierra al cerrar la pestaña, tras 30 minutos sin uso, al desactivar al usuario y al restablecer su contraseña.
- Toda persona cambia su contraseña inicial antes de empezar.
- La auditoría guarda quién, cuándo, desde dónde y qué cambió. Nadie puede modificarla y nunca guarda contraseñas.

## Respaldo
El plan gratuito de Supabase no guarda respaldos descargables y **pausa el proyecto tras una semana sin uso**.
Exporta la base con frecuencia (por ejemplo con `supabase db dump`) y guarda la copia fuera de internet: contiene datos personales.

## Archivos
- `*.html`: una página por sección · `js/`: funcionamiento · `styles/main.css`: estilo de la Web San Antonio de Padua · `styles/sistema.css`: lo propio del sistema
- `lib/`: librerías guardadas aquí mismo (Supabase, jsPDF, Chart.js, Font Awesome)
- `herramientas/dev.mjs` y `package.json`: el servidor local de `npm run dev`
- `supabase/`: base de datos (`INSTALAR_TODO.sql` es la unión de 01 a 05; `06_iglesia_en_guatemala.sql` es el directorio) y función `usuarios`
