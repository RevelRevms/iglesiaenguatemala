-- =====================================================================
-- 06. LA IGLESIA EN GUATEMALA: 16 jurisdicciones, 6 vicarías, 46 decanatos o zonas y 496 parroquias
--
-- Pega este archivo completo en Supabase → SQL Editor → Run, después de INSTALAR_TODO.sql.
-- Si Supabase pide confirmar, acepta: el archivo no borra ningún dato.
--
--  · Las parroquias entran INHABILITADAS. Se activan una por una en Parroquias → Habilitar parroquia.
--  · Lo que ya tienes no se toca: ni nombres, ni usuarios, ni registros, ni qué está habilitado.
--    A lo que ya existía solo se le completan la ubicación y el teléfono si estaban vacíos.
--  · Se puede correr varias veces: lo que ya entró no se repite (cada fila tiene su código).
--  · Si algo falla no se guarda nada.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Ajustes para trabajar con un directorio completo
-- ---------------------------------------------------------------------
alter table public.diocesis   add column if not exists codigo text unique check (length(codigo) <= 20);
alter table public.vicarias   add column if not exists codigo text unique check (length(codigo) <= 20);
alter table public.decanatos  add column if not exists codigo text unique check (length(codigo) <= 20);
alter table public.parroquias add column if not exists codigo text unique check (length(codigo) <= 20);
-- Se agrega el tipo "rectoría" (iglesias con rector, que normalmente no llevan libros propios)
alter table public.parroquias drop constraint if exists parroquias_tipo_check;
alter table public.parroquias add constraint parroquias_tipo_check check (tipo in
  ('parroquia','catedral','basilica','cuasiparroquia','rectoria','santuario','capilla','oratorio'));

create or replace view public.v_parroquias with (security_invoker = true) as
select p.id, p.nombre, p.tipo, p.diocesis_id, p.vicaria_id, p.decanato_id, p.direccion, p.municipio, p.departamento, p.pais, p.codigo_postal,
       p.telefono, p.email, p.sitio_web, p.fecha_fundacion, p.santo_patrono, p.festividad_patrono, p.parroco_actual_id, p.redes, p.activo,
       p.observaciones, p.imagen is not null as tiene_imagen,
       d.nombre as diocesis_nombre, v.nombre as vicaria_nombre, k.nombre as decanato_nombre,
       c.nombres || ' ' || c.apellidos as parroco_nombre, c.activo as parroco_activo,
       -- Solo lo ve quien puede ver esas cuentas (superadministrador y administrador de la parroquia)
       (select string_agg(u.nombre_completo, ', ' order by u.nombre_completo) from public.asignaciones a join public.usuarios u on u.id = a.usuario_id and u.activo
         where a.parroquia_id = p.id and a.cargo = 'admin_parroquia') as administradores,
       public.sin_tildes(concat_ws(' ', p.nombre, p.municipio, p.departamento, p.direccion, p.observaciones)) as busqueda
from public.parroquias p join public.diocesis d on d.id = p.diocesis_id
left join public.vicarias v on v.id = p.vicaria_id left join public.decanatos k on k.id = p.decanato_id
left join public.clerigos c on c.id = p.parroco_actual_id;

create or replace view public.v_diocesis with (security_invoker = true) as
select d.id, d.nombre, d.tipo, d.arquidiocesis_superior_id, d.pais, d.region, d.obispo_actual_id, d.direccion, d.telefono, d.email, d.sitio_web, d.fecha_ereccion,
       d.activo, d.observaciones, d.creado_en, d.actualizado_en, s.nombre as superior_nombre, c.nombres || ' ' || c.apellidos as obispo_nombre,
       (select count(*) from public.parroquias p where p.diocesis_id = d.id) as parroquias,
       (select count(*) from public.parroquias p where p.diocesis_id = d.id and p.activo) as habilitadas
from public.diocesis d left join public.diocesis s on s.id = d.arquidiocesis_superior_id left join public.clerigos c on c.id = d.obispo_actual_id;

create or replace view public.v_vicarias with (security_invoker = true) as
select v.id, v.diocesis_id, v.nombre, v.vicario_id, v.activo, v.observaciones, v.creado_en, v.actualizado_en, d.nombre as diocesis_nombre, c.nombres || ' ' || c.apellidos as vicario_nombre,
       (select count(*) from public.parroquias p where p.vicaria_id = v.id) as parroquias,
       (select count(*) from public.parroquias p where p.vicaria_id = v.id and p.activo) as habilitadas
from public.vicarias v join public.diocesis d on d.id = v.diocesis_id left join public.clerigos c on c.id = v.vicario_id;

create or replace view public.v_decanatos with (security_invoker = true) as
select k.id, k.diocesis_id, k.vicaria_id, k.nombre, k.decano_id, k.activo, k.observaciones, k.creado_en, k.actualizado_en, d.nombre as diocesis_nombre, v.nombre as vicaria_nombre, c.nombres || ' ' || c.apellidos as decano_nombre,
       (select count(*) from public.parroquias p where p.decanato_id = k.id) as parroquias,
       (select count(*) from public.parroquias p where p.decanato_id = k.id and p.activo) as habilitadas
from public.decanatos k join public.diocesis d on d.id = k.diocesis_id left join public.vicarias v on v.id = k.vicaria_id left join public.clerigos c on c.id = k.decano_id;

create or replace view public.v_feligreses with (security_invoker = true) as
select f.*, f.nombres || ' ' || f.apellidos as nombre_completo,
       pa.nombres || ' ' || pa.apellidos as padre_nombre, pa.documento_identidad as padre_documento,
       ma.nombres || ' ' || ma.apellidos as madre_nombre, ma.documento_identidad as madre_documento,
       p.nombre as parroquia_nombre, nullif(concat_ws(', ', o.nombre, o.municipio), '') as parroquia_origen_nombre
from public.feligreses f
left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id
join public.parroquias p on p.id = f.parroquia_id left join public.parroquias o on o.id = f.parroquia_origen_id;

create or replace function public.mi_sesion() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.usuarios; n int; r jsonb;
begin
  select * into u from public.usuarios where id = privado.usuario();
  if u.id is null then return null; end if;
  select jsonb_build_object(
    'id', u.id, 'username', u.username, 'nombre', u.nombre_completo, 'email', u.email, 'es_superadmin', u.es_superadmin, 'debe_cambiar_clave', u.debe_cambiar_clave,
    'cargos', coalesce((select jsonb_agg(jsonb_build_object('cargo', a.cargo, 'nombre', c.nombre, 'ambito', c.ambito,
        'lugar', coalesce(d.nombre, v.nombre, k.nombre, p.nombre), 'parroquia_id', a.parroquia_id) order by (c.ambito = 'parroquia') desc, c.orden, a.id)
      from public.asignaciones a join public.cargos c on c.cargo = a.cargo
      left join public.diocesis d on d.id = a.diocesis_id left join public.vicarias v on v.id = a.vicaria_id
      left join public.decanatos k on k.id = a.decanato_id left join public.parroquias p on p.id = a.parroquia_id where a.usuario_id = u.id), '[]'),
    'parroquias', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'municipio', p.municipio, 'departamento', p.departamento, 'direccion', p.direccion,
        'telefono', p.telefono, 'redes', p.redes, 'parroco_id', c.id, 'parroco_nombre', c.nombres || ' ' || c.apellidos, 'activo', p.activo) order by p.nombre)
      from public.parroquias p left join public.clerigos c on c.id = p.parroco_actual_id and c.activo 
        where p.id = any ((select privado.parroquias_ver())::bigint[])
          -- Del directorio solo cuentan las que ya se usan: habilitadas, con usuarios o con libros
          and (p.activo or exists (select 1 from public.asignaciones x where x.parroquia_id = p.id) or exists (select 1 from public.bautismos x where x.parroquia_id = p.id)
            or exists (select 1 from public.confirmaciones x where x.parroquia_id = p.id) or exists (select 1 from public.bodas x where x.parroquia_id = p.id))), '[]'),
    'puede', jsonb_build_object('registrar', to_jsonb(privado.parroquias_con('registrar')), 'constancia', to_jsonb(privado.parroquias_con('constancia')),
      'anular', to_jsonb(privado.parroquias_con('anular')), 'eliminar_feligres', to_jsonb(privado.parroquias_con('eliminar_feligres')),
      'editar_parroquia', to_jsonb(privado.parroquias_con('editar_parroquia')), 'clerigos', to_jsonb(privado.parroquias_con('clerigos')),
      'auditoria', to_jsonb(privado.parroquias_con('auditoria')), 'usuarios', to_jsonb(privado.parroquias_con('usuarios')), 'directorio', to_jsonb(privado.diocesis_directorio()))
  ) into r;
  return r;
end $$;

create or replace function public.datos_constancia(p_tipo text, p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; parr bigint;
begin
  if p_tipo in ('bautismo', 'confirmacion') then
    execute format('select s.parroquia_id, jsonb_build_object(''fecha'', s.%2$I, ''libro'', s.libro_numero, ''folio'', s.folio_numero, ''partida'', s.partida_numero, ''observaciones'', s.observaciones,
        ''nombre'', f.nombres || '' '' || f.apellidos, ''sexo'', f.sexo, ''nacimiento'', f.fecha_nacimiento, ''lugar_nacimiento'', f.lugar_nacimiento,
        ''padre'', privado.nombre_feligres(f.padre_id), ''madre'', privado.nombre_feligres(f.madre_id), ''padrino'', privado.nombre_feligres(s.padrino_id), ''madrina'', privado.nombre_feligres(s.madrina_id),
        ''celebrante'', s.celebrante_id, ''parroco'', s.parroco_cargo_id, ''feligres'', f.id, ''origen'', f.parroquia_origen_id)
      from public.%1$I s join public.feligreses f on f.id = s.feligres_id where s.id = $1 and s.anulado_en is null', privado.tabla_de(p_tipo), 'fecha_' || p_tipo) into parr, r using p_id;
    if p_tipo = 'bautismo' then r := r || jsonb_build_object('notas_marginales', privado.notas_marginales((r->>'feligres')::bigint));
    else r := r || jsonb_build_object('lugar_bautismo', coalesce(
      (select concat_ws(', ', p.nombre, p.municipio) from public.bautismos b join public.parroquias p on p.id = b.parroquia_id where b.feligres_id = (r->>'feligres')::bigint and b.anulado_en is null),
      (select concat_ws(', ', nombre, municipio) from public.parroquias where id = (r->>'origen')::bigint))); end if;
  elsif p_tipo = 'boda' then
    select b.parroquia_id, jsonb_build_object('fecha', b.fecha_boda, 'libro', b.libro_numero, 'folio', b.folio_numero, 'partida', b.partida_numero, 'observaciones', b.observaciones,
        'esposo', privado.nombre_feligres(b.esposo_id), 'esposa', privado.nombre_feligres(b.esposa_id), 'padre_esposo', privado.nombre_feligres(b.padre_esposo_id), 'madre_esposo', privado.nombre_feligres(b.madre_esposo_id),
        'padre_esposa', privado.nombre_feligres(b.padre_esposa_id), 'madre_esposa', privado.nombre_feligres(b.madre_esposa_id), 'testigo1', privado.nombre_feligres(b.testigo1_id), 'testigo2', privado.nombre_feligres(b.testigo2_id),
        'fin_vinculo', b.fin_vinculo, 'fin_vinculo_fecha', b.fin_vinculo_fecha, 'celebrante', b.celebrante_id, 'parroco', b.parroco_cargo_id)
      into parr, r from public.bodas b where b.id = p_id and b.anulado_en is null;
  else raise exception 'Tipo no válido'; end if;
  if r is null then raise exception 'El registro no existe o está anulado'; end if;
  if not (parr = any (privado.parroquias_con('constancia'))) then
    raise exception 'Las constancias las extiende la parroquia donde está asentado el sacramento' using errcode = '42501'; end if;
  return (r - 'feligres' - 'origen') || jsonb_build_object(
    'celebrante', (select nombres || ' ' || apellidos from public.clerigos where id = (r->>'celebrante')::bigint),
    'celebrante_cargo', (select cargo from public.clerigos where id = (r->>'celebrante')::bigint),
    'parroco', (select nombres || ' ' || apellidos from public.clerigos where id = (r->>'parroco')::bigint),
    'parroquia', (select jsonb_build_object('id', p.id, 'nombre', p.nombre, 'tipo', p.tipo, 'direccion', p.direccion, 'municipio', p.municipio, 'departamento', p.departamento, 'telefono', p.telefono,
        'diocesis', d.nombre, 'arquidiocesis', s.nombre, 'vicaria', v.nombre) from public.parroquias p join public.diocesis d on d.id = p.diocesis_id
        left join public.diocesis s on s.id = d.arquidiocesis_superior_id left join public.vicarias v on v.id = p.vicaria_id where p.id = parr));
end $$;

-- ---------------------------------------------------------------------
-- 2. Datos. Una línea por lugar; los campos se separan con |
-- ---------------------------------------------------------------------
do $carga$
declare
  -- codigo|nombre|tipo|depende de|región|dirección|teléfono|sitio web|erección|observaciones
  t_diocesis text := $datos$
GUA|Arquidiócesis de Santiago de Guatemala|archidiocesis||Guatemala y Sacatepéquez|7a. Avenida 6-21, zona 1, Ciudad de Guatemala|2232-9707|https://directorio.arzobispadodeguatemala.org|1534-12-18|Arquidiócesis desde el 16 de diciembre de 1743. Lista tomada del directorio oficial del Arzobispado (diciembre de 2026).
ALT|Arquidiócesis de Los Altos Quetzaltenango-Totonicapán|archidiocesis||Quetzaltenango y Totonicapán|11 Avenida 6-27, zona 1, Quetzaltenango|7761-2840|https://arquidiocesisdelosaltos.gt|1921-07-27|Arquidiócesis desde el 13 de febrero de 1996. Lista tomada de su sitio oficial (diciembre de 2026).
SOL|Diócesis de Sololá-Chimaltenango|diocesis|ALT|Sololá y Chimaltenango|Apartado postal 1, Sololá|7762-1215|https://diocesisdesololachimaltenango.com|1951-03-10|Lista tomada de su sitio oficial (diciembre de 2026).
HUE|Diócesis de Huehuetenango|diocesis|ALT|Huehuetenango|5a. Calle 9-95, zona 1, Huehuetenango|7764-1227|https://diocesisdehuehuetenango.org.gt|1961-07-22|Prelatura en 1961 y diócesis desde el 23 de diciembre de 1967. Lista tomada de su sitio oficial, que solo publica qué parroquias forman el Decanato Centro: falta asignar las demás a Norte, Huista y Mam.
QUI|Diócesis de Quiché|diocesis|ALT|Quiché|4a. Calle 3-12, zona 5, Santa Cruz del Quiché|7755-1111|https://www.diocesisdequiche.org|1967-04-27|Se organiza en regiones, que aquí ocupan el lugar de los decanatos. Lista tomada de su sitio oficial (página de 2020).
MAR|Diócesis de San Marcos|diocesis|ALT|San Marcos|10a. Avenida 6-28, zona 4, San Marcos|7760-2315||1951-03-10|Lista incompleta: la diócesis no la publica en internet.
REU|Diócesis de Suchitepéquez-Retalhuleu|diocesis|ALT|Suchitepéquez y Retalhuleu|Carretera antigua a Samayac 0-170, zona 1, Mazatenango|7872-2929||1996-12-31|Lista incompleta: la diócesis no la publica en internet. Varias vienen de una lista histórica.
ESC|Diócesis de Escuintla|diocesis|GUA|Escuintla|4a. Calle 2-11, zona 1, Escuintla|7888-0276||1968-05-09|Prelatura en 1968 y diócesis desde el 29 de julio de 1994. Lista reunida de nombramientos del obispado y de GCatholic.
JAL|Diócesis de Jalapa|diocesis|GUA|Jalapa y El Progreso|7a. Avenida 0-42, zona 1, Jalapa|7922-4022||1951-03-10|La mayoría viene de un estudio de la USAC con la distribución de 1951 a 1969: confirmar con el obispado.
JUT|Diócesis de San Francisco de Asís de Jutiapa|diocesis|GUA|Jutiapa||7844-1191||2016-01-25|Lista incompleta. La mayoría viene de listas históricas: confirmar con el obispado.
ROS|Diócesis de Santa Rosa de Lima|diocesis|GUA|Santa Rosa|Calle principal a Utzumazate, Colonia Las Torres, Barberena|7792-5775||1996-07-20|Lista incompleta: la diócesis no la publica en internet.
VER|Diócesis de La Verapaz|diocesis|GUA|Alta Verapaz y Baja Verapaz|Convento de Santo Domingo, 1a. Avenida 1-33, zona 3, Cobán|7952-1564|https://diocesisdelaverapaz.blogspot.com|1935-01-14|Erigida en 1561, vicariato apostólico en 1921 y restaurada como diócesis en 1935. Se organiza en zonas pastorales, que aquí ocupan el lugar de los decanatos. Lista tomada de su directorio oficial.
ZAC|Diócesis de Zacapa|diocesis|GUA|Zacapa y Chiquimula|3a. Calle 3-07, zona 1, Zacapa|7941-0153|https://www.diocesisdezacapa.org|1951-03-10|Lista completa, tomada del calendario diocesano del Congreso Eucarístico Nacional 2024.
ESQ|Prelatura de Santo Cristo de Esquipulas|prelatura|GUA|Esquipulas|Esquipulas, Chiquimula|7943-1108||1956-09-21|Lista incompleta: la prelatura no la publica en internet.
PET|Vicariato Apostólico de Petén|vicariato_apostolico||Petén|Residencia San Pablo, Ciudad Flores, Petén|7926-1270||1951-03-10|Depende directamente de la Santa Sede. Vicariato desde el 3 de febrero de 1984. Lista incompleta: no se publica en internet.
IZA|Vicariato Apostólico de Izabal|vicariato_apostolico||Izabal|17 Avenida y 19 Calle, Puerto Barrios|7948-2159||1968-04-30|Depende directamente de la Santa Sede. Vicariato desde el 12 de marzo de 1988. Lista incompleta, tomada de una presentación del vicariato.
$datos$;
  -- codigo|nombre
  t_vicarias text := $datos$
GUA-V1|Vicaría del Centro "Nuestra Señora de la Asunción"
GUA-V2|Vicaría Nor-Oriente "La Santa Cruz"
GUA-V3|Vicaría Nor-Occidente "Nuestra Señora del Rosario"
GUA-V4|Vicaría Sur "La Inmaculada Concepción"
GUA-V5|Vicaría de Sacatepéquez "Santo Hermano Pedro"
GUA-V6|Vicaría Sur-Oriente "Nuestra Señora de Guadalupe"
$datos$;
  -- codigo|nombre|vicaría
  t_decanatos text := $datos$
GUA-D01|Decanato 1|GUA-V1
GUA-D02|Decanato 2|GUA-V1
GUA-D03|Decanato 3|GUA-V1
GUA-D04|Decanato 4|GUA-V1
GUA-D05|Decanato 5|GUA-V1
GUA-D06|Decanato 6|GUA-V1
GUA-D07|Decanato 7|GUA-V6
GUA-D08|Decanato 8|GUA-V2
GUA-D09|Decanato 9|GUA-V2
GUA-D10|Decanato 10|GUA-V2
GUA-D11|Decanato 11|GUA-V3
GUA-D12|Decanato 12|GUA-V3
GUA-D13|Decanato 13|GUA-V3
GUA-D14|Decanato 14|GUA-V3
GUA-D15|Decanato 15|GUA-V4
GUA-D16|Decanato 16|GUA-V4
GUA-D17|Decanato 17|GUA-V4
GUA-D18|Decanato 18|GUA-V5
GUA-D19|Decanato 19|GUA-V5
GUA-D20|Decanato 20|GUA-V5
GUA-D21|Decanato 21|GUA-V6
ALT-D01|Decanato Centro|
ALT-D02|Decanato Samalá|
ALT-D03|Decanato Totonicapán|
ALT-D04|Decanato Costa-Mam|
SOL-D01|Decanato I|
SOL-D02|Decanato II|
SOL-D03|Decanato III|
SOL-D04|Decanato IV|
SOL-D05|Decanato V|
SOL-D06|Decanato VI|
HUE-D01|Decanato Centro|
QUI-D01|Región Ixcán|
QUI-D02|Región Norte|
QUI-D03|Región Centro|
QUI-D04|Región Sur|
VER-D01|Zona Urbana|
VER-D02|Zona Q'eqchi' Central|
VER-D03|Zona Q'eqchi' Polochic|
VER-D04|Zona Q'eqchi' CLC (Cahabón, Lanquín, Campur)|
VER-D05|Zona Q'eqchi' Norte|
VER-D06|Zona Poqomchi'|
VER-D07|Zona Baja Verapaz|
HUE-D02|Decanato Norte|
HUE-D03|Decanato Huista|
HUE-D04|Decanato Mam|
$datos$;
  -- codigo|decanato|nombre|tipo|municipio|departamento|dirección|teléfono|observaciones
  t_parroquias text := $datos$
# Arquidiócesis de Santiago de Guatemala (193)
GUA-001|GUA-D01|Parroquia El Sagrario|catedral|Guatemala|Guatemala|7a. Avenida 6-73, zona 1|2504-6868|Catedral Metropolitana.
GUA-002|GUA-D01|Parroquia El Santísimo Nombre de Jesús|parroquia|Guatemala|Guatemala|3a. Avenida 2-24, zona 1|2251-5087|Conocida como La Recolección.
GUA-003|GUA-D01|Parroquia Nuestra Señora de Candelaria|parroquia|Guatemala|Guatemala|13 Avenida 1-12, zona 1|2251-2478|
GUA-004|GUA-D01|Parroquia Nuestra Señora de Fátima|parroquia|Guatemala|Guatemala|11 Avenida 9-83, zona 2, Ciudad Nueva|2254-1535|
GUA-005|GUA-D01|Parroquia Nuestra Señora de Las Mercedes|parroquia|Guatemala|Guatemala|5a. Calle 11-73, zona 1|2251-3119|Conocida como La Merced.
GUA-006|GUA-D01|Parroquia Nuestra Señora de la Asunción|parroquia|Guatemala|Guatemala|7a. Avenida 5-45, zona 2|2254-1277|
GUA-007|GUA-D01|Parroquia Nuestra Señora de los Remedios|parroquia|Guatemala|Guatemala|6a. Avenida "A" 18-36, zona 1|2232-6424|Conocida como El Calvario.
GUA-008|GUA-D01|Parroquia Rectoral San Sebastián|parroquia|Guatemala|Guatemala|6a. Avenida y 2a. Calle, zona 1|2232-7023|
GUA-009|GUA-D01|Parroquia Santa María Magdalena|parroquia|Guatemala|Guatemala|14 Avenida 19-27, zona 1|2308-4357|
GUA-010|GUA-D01|Parroquia Santo Domingo de Guzmán|basilica|Guatemala|Guatemala|12 Avenida 10-09, zona 1|2502-2727|Conocida como Basílica Nuestra Señora del Rosario.
GUA-011|GUA-D01|Parroquia del Señor de las Misericordias|parroquia|Guatemala|Guatemala|1a. Avenida 11-02, zona 1|2232-9723|
GUA-012|GUA-D01|Rectoría Nuestra Señora de la Medalla Milagrosa|rectoria|Guatemala|Guatemala|2a. Avenida "A" 13-12, zona 1|2232-2323|
GUA-013|GUA-D01|Rectoría San Miguel de Capuchinas|rectoria|Guatemala|Guatemala|||
GUA-014|GUA-D01|Rectoría Santa Catalina|rectoria|Guatemala|Guatemala|5a. Calle 3-61, zona 1|2232-0849|
GUA-015|GUA-D01|Rectoría Santa Teresa|rectoria|Guatemala|Guatemala||2232-9124|
GUA-016|GUA-D01|Santuario Nuestra Señora del Carmen|santuario|Guatemala|Guatemala|12 Avenida final y 2a. Calle, zona 1|2232-4687|Conocida como Cerrito del Carmen (rectoría).
GUA-017|GUA-D01|Rectoría Nuestra Señora del Carmen|rectoria|Guatemala|Guatemala|8a. Avenida y 10a. Calle, zona 1|2232-8717|Conocida como El Carmen, 8a. Calle.
GUA-018|GUA-D01|Rectoría de San Francisco|rectoria|Guatemala|Guatemala|13 Calle 6-44, zona 1|2232-3625|
GUA-019|GUA-D01|Rectoría Beatas de Belén|rectoria|Guatemala|Guatemala|14 Calle 9-30, zona 1|2232-3605|
GUA-020|GUA-D01|Rectoría San Agustín|rectoria|Guatemala|Guatemala|11 Calle 4-45, zona 1|2232-7129|
GUA-021|GUA-D01|Rectoría Santa Clara|rectoria|Guatemala|Guatemala|6a. Avenida y 13 Calle, zona 1|2251-5087|
GUA-022|GUA-D01|Rectoría Santa Rosa|rectoria|Guatemala|Guatemala|Zona 1|2504-6868|
GUA-023|GUA-D01|Rectoría de Belén|rectoria|Guatemala|Guatemala|13 Calle y 10a. Avenida, zona 1|2232-4474|
GUA-024|GUA-D01|Santuario Arquidiocesano del Señor San José|santuario|Guatemala|Guatemala|13 Avenida 4-87, zona 1|2251-6546|
GUA-025|GUA-D01|Santuario de Guadalupe|santuario|Guatemala|Guatemala|1a. Avenida y 8a. Calle, zona 1|2232-5333|
GUA-026|GUA-D02|Parroquia María Auxiliadora|parroquia|Guatemala|Guatemala|25 Avenida 24-41, zona 5, Barrio La Palmita|2335-5950|
GUA-027|GUA-D02|Parroquia Nuestra Señora de la Preciosa Sangre|parroquia|Guatemala|Guatemala|4a. Avenida y 6a. Calle esquina, Colonia Santa Rosita, zona 16|2238-5078|Conocida como Santa Rosita.
GUA-028|GUA-D02|Parroquia San Juan Bautista|parroquia|Guatemala|Guatemala|Diagonal 14, Bulevar Asunción 13-01, zona 5, Jardines de la Asunción|2335-0704|
GUA-029|GUA-D02|Parroquia San Juan María Vianney|parroquia|Guatemala|Guatemala|14 Calle "A" 34-25, zona 5, Colonia Abril|2334-8590|Conocida como Santo Cura de Ars.
GUA-030|GUA-D02|Parroquia San Pedro Apóstol|parroquia|Guatemala|Guatemala|13 Avenida 29-11, zona 5, Barrio San Pedrito|2331-7273|Conocida como San Pedrito.
GUA-031|GUA-D02|Parroquia Santa Ana|parroquia|Guatemala|Guatemala|34 Avenida 28-87, zona 5, Colonia Santa Ana|5513-4144|
GUA-032|GUA-D02|Parroquia Santa Rosa de Lima|parroquia|Guatemala|Guatemala|20 Calle 43-71, Colonia Saravia, zona 5|2336-4937|
GUA-033|GUA-D03|Parroquia La Divina Providencia|parroquia|Guatemala|Guatemala|7a. Avenida 39-75, zona 8|2472-1460|
GUA-034|GUA-D03|Parroquia La Virgen de la Medalla Milagrosa|parroquia|Guatemala|Guatemala|11 Calle "E" 10-01, zona 7|2473-5105|Conocida como La Verbena.
GUA-035|GUA-D03|Parroquia Nuestra Señora del Carmen|parroquia|Guatemala|Guatemala|12 Avenida 0-77, zona 7|2471-3593|Conocida como El Carmelo.
GUA-036|GUA-D03|Parroquia San José Obrero|parroquia|Guatemala|Guatemala|9a. Calle 7-20, zona 7, Castillo Lara|2475-2691|
GUA-037|GUA-D03|Parroquia San Juan de la Cruz|parroquia|Guatemala|Guatemala|34 Avenida y 38 Calle final, El Amparo, zona 7|3017-1651|
GUA-038|GUA-D03|Parroquia San Vicente de Paúl|parroquia|Guatemala|Guatemala|Avenida Moctezuma 25-45, Colonia Bethania, zona 7|2232-0485|
GUA-039|GUA-D03|Parroquia Santa Marta|parroquia|Guatemala|Guatemala|3a. Avenida 24-67, zona 3|2232-3015|
GUA-040|GUA-D03|Parroquia Santuario Nacional Expiatorio al Sagrado Corazón de Jesús|parroquia|Guatemala|Guatemala|26 Calle y Avenida Santa Cecilia, zona 1|2246-5143|Conocida como Santa Cecilia, Don Bosco.
GUA-041|GUA-D03|Parroquia Santísima Trinidad|parroquia|Guatemala|Guatemala|14 Calle "C" 4-53, zona 3|3291-6734|Conocida como Barrio El Gallito.
GUA-042|GUA-D04|Cuasiparroquia San Esteban|cuasiparroquia|Guatemala|Guatemala|16 Calle 33-96, zona 7, Villa Linda 2|2434-9657|
GUA-043|GUA-D04|Parroquia Divino Redentor|parroquia|Guatemala|Guatemala|32 Avenida 2-29, Colonia Jardines de Utatlán II, zona 11|2439-7620|
GUA-044|GUA-D04|Parroquia El Espíritu Santo|parroquia|Guatemala|Guatemala|32 Calle 11-01, zona 11, Las Charcas|2216-4555|Conocida como Las Charcas.
GUA-045|GUA-D04|Parroquia Nuestro Señor Jesucristo Crucificado de Esquipulas|parroquia|Guatemala|Guatemala|20 Calle, 11 Avenida Mariscal 20-76, zona 11, Colonia Mariscal|2473-1333|Conocida como Esquipulitas.
GUA-046|GUA-D04|Parroquia San Cayetano|parroquia|Guatemala|Guatemala|30 Avenida "D" 13-73, zona 7, Ciudad de Plata II|2473-8455|
GUA-047|GUA-D04|Parroquia San Cristóbal|parroquia|Guatemala|Guatemala|10a. Avenida 7-76, zona 11, Colonia Roosevelt|2471-5813|
GUA-048|GUA-D04|Parroquia San Juan Bosco|parroquia|Guatemala|Guatemala|20 Avenida 13-45, zona 11, Mirador 2|2473-8256|Conocida como María Auxiliadora.
GUA-049|GUA-D04|Parroquia San Pablo Apóstol|parroquia|Guatemala|Guatemala|31 Avenida "C" 8-64, zona 7, Colonia Centro América|2464-9648|
GUA-050|GUA-D04|Parroquia Santiago Apóstol|parroquia|Guatemala|Guatemala|38 Avenida 4-61, Colonia El Rodeo, zona 7|2433-2115|
GUA-051|GUA-D04|Rectoría Nuestra Señora del Perpetuo Socorro|rectoria|Guatemala|Guatemala|2a. Calle 31-90, zona 7, Utatlán II||
GUA-052|GUA-D04|Rectoría San José del Buen Consejo|rectoria|Mixco|Guatemala|12 Calle 7-44, zona 3, Colonia Nueva Monserrat|2433-1289|
GUA-053|GUA-D05|Cuasiparroquia Personal Castrense San Miguel Arcángel|cuasiparroquia|Guatemala|Guatemala|6a. Avenida 1-50, zona 10, interior de la Brigada de Policía Militar Guardia de Honor|4125-4596|
GUA-054|GUA-D05|Parroquia Cristo Rey|parroquia|Guatemala|Guatemala|3a. Calle 10-50, zona 15, Colonia Tecún Umán|2211-2220|
GUA-055|GUA-D05|Parroquia de la Inmaculada Concepción|parroquia|Guatemala|Guatemala|2a. Avenida 7-32, zona 10|2361-3052|Conocida como Ciudad Vieja, zona 10.
GUA-056|GUA-D05|Parroquia Nuestra Señora de Guadalupe|parroquia|Guatemala|Guatemala|15 Avenida 18-45, zona 10|2245-6969|Conocida como La Villa.
GUA-057|GUA-D05|Parroquia San Judas Tadeo|parroquia|Guatemala|Guatemala|10a. Calle 1-35, zona 14|2228-7537|
GUA-058|GUA-D05|Parroquia San Martín de Porres|parroquia|Guatemala|Guatemala|2a. Calle 21-54, zona 15, Vista Hermosa 2|2210-2727|Conocida como Vista Hermosa.
GUA-059|GUA-D05|Parroquia Santa María Goretti|parroquia|Guatemala|Guatemala|28 Calle 12-69, zona 13, Colonia Santa Fe|2333-3219|
GUA-060|GUA-D05|Parroquia Santa Teresa de Calcuta|parroquia|Guatemala|Guatemala|24 Avenida 37-40, Colonia Hacienda Real, zona 16|4714-2767|
GUA-061|GUA-D05|Parroquia Santo Tomás de Aquino|parroquia|Guatemala|Guatemala|1a. Avenida 9-14, zona 9|2331-0703|Conocida como Tívoli.
GUA-062|GUA-D06|Parroquia El Buen Pastor|parroquia|Guatemala|Guatemala|10a. Avenida 10-22, zona 12, La Reformita|3068-3096|Conocida como La Reformita de la Inmaculada Concepción.
GUA-063|GUA-D06|Parroquia Inmaculado Corazón de María|parroquia|Guatemala|Guatemala|7a. Avenida 27-03, zona 12, Colonia La Reformita|2476-3742|
GUA-064|GUA-D06|Parroquia Jesucristo Resucitado|parroquia|Villa Nueva|Guatemala|3a. Avenida 52-00, Villa Lobos II, zona 12|2479-8492|Conocida como Villalobos.
GUA-065|GUA-D06|Parroquia Nuestra Señora de los Ángeles|parroquia|Guatemala|Guatemala|35 Calle 21-40, zona 12, Colonia Santa Elisa|2476-0028|Conocida como Santa Elisa.
GUA-066|GUA-D06|Parroquia San Carlos Borromeo|parroquia|Guatemala|Guatemala|5a. Avenida 47-60, zona 12, Colonia Monte María 3|2477-3031|
GUA-067|GUA-D06|Parroquia San Fermín|parroquia|Guatemala|Guatemala|4a. Avenida "A" 13-66, Colonia Lomas de Pamplona, zona 13|2471-1284|Conocida como Pamplona.
GUA-068|GUA-D06|Parroquia San Francisco Javier|parroquia|Villa Nueva|Guatemala|51 Calle 1-39, zona 11|2477-3745|Conocida como Castañas.
GUA-069|GUA-D07|Parroquia La Inmaculada Concepción|parroquia|Palencia|Guatemala|Sector 1, Lote 41-20, Aldea La Concepción|5208-3133|Conocida como Aldea La Concepción.
GUA-070|GUA-D07|Parroquia La Resurrección del Señor|parroquia|Palencia|Guatemala|8a. Avenida, Lote 5, zona 0, Aldea El Paraíso|5755-8099|Conocida como El Paraíso.
GUA-071|GUA-D07|Parroquia San José|parroquia|San José Pinula|Guatemala|1a. Calle 3-02, zona 2|6634-3221|
GUA-072|GUA-D07|Parroquia San José|parroquia|Palencia|Guatemala|Calle Real, km 19, Cantón Agua Tibia, zona 0|6640-0313|
GUA-073|GUA-D07|Parroquia San Mateo Apóstol|parroquia|Santa Catarina Pinula|Guatemala|Aldea El Pajón, lote 100|6634-6787|Conocida como El Pajón.
GUA-074|GUA-D08|Parroquia Corpus Christi|parroquia|Guatemala|Guatemala|8a. Calle 14-09, zona 6|2288-2152|
GUA-075|GUA-D08|Parroquia El Divino Salvador del Mundo|parroquia|Guatemala|Guatemala|18 Avenida 26-68, Colonia Proyecto 4-3, zona 6|2288-8338|Conocida como Proyectos 4-3.
GUA-076|GUA-D08|Parroquia Nuestra Señora de las Victorias|parroquia|Guatemala|Guatemala|20 Avenida 1-95, Colonia Las Victorias, zona 1|2221-4373|
GUA-077|GUA-D08|Parroquia San Antonio de Padua|parroquia|Guatemala|Guatemala|23 Avenida final y 16 Calle, Barrio San Antonio, zona 6|2288-9019|
GUA-078|GUA-D08|Parroquia San Jerónimo Emiliani|parroquia|Chinautla|Guatemala|15 Avenida, lote 19, Colonia Santa Isabel|2286-8609|
GUA-079|GUA-D08|Parroquia San Juan Apóstol|parroquia|Guatemala|Guatemala|16 Avenida 18-68, zona 6, Proyectos 4-4|2393-3009|Conocida como Proyectos 4-4.
GUA-080|GUA-D08|Parroquia San Julián|parroquia|Chinautla|Guatemala|Sector 2, lote 97, zona 6, Nueva Chinautla|2286-8689|
GUA-081|GUA-D08|Parroquia Santa Cruz|parroquia|Guatemala|Guatemala|4a. Calle 15-43, zona 6|2288-8695|
GUA-082|GUA-D08|Parroquia Santa Cruz|parroquia|Chinautla|Guatemala|Cantón Central Santa Cruz Chinautla||
GUA-083|GUA-D08|Parroquia Santos Ángeles Custodios|parroquia|Guatemala|Guatemala|24 Avenida "A", Parque San Ángel, zona 2|4874-5460|
GUA-084|GUA-D09|Parroquia Cristo Nuestra Paz|parroquia|Guatemala|Guatemala|23 Avenida 13-01, Colonia El Limón, zona 18|4171-3785|Conocida como El Limón.
GUA-085|GUA-D09|Parroquia Jesús de la Montaña de Santa Elena|parroquia|Guatemala|Guatemala|16 Calle 29-14, Colonia Santa Elena III, zona 18|4045-3578|
GUA-086|GUA-D09|Parroquia La Inmaculada Concepción de María|parroquia|Guatemala|Guatemala|Km 15.5 Ruta al Atlántico, lote 34, Aldea El Chato, zona 18|2298-2453|Conocida como Aldea El Chato.
GUA-087|GUA-D09|Parroquia Natividad de María|parroquia|Guatemala|Guatemala|Colonia Alameda, Avenida 12, Calle "A" 25-01, zona 18|4404-3825|Conocida como Alameda.
GUA-088|GUA-D09|Parroquia Nuestro Señor Jesucristo de Esquipulas|parroquia|Guatemala|Guatemala|Lote 1, manzana 52, Cantón Central, Canalitos|3571-1349|Conocida como Canalitos.
GUA-089|GUA-D09|Parroquia San Ignacio de Loyola|parroquia|Guatemala|Guatemala|Área Cívica, lote 891, Colonia Maya, zona 18|2260-0272|Conocida como La Maya.
GUA-090|GUA-D09|Parroquia San Marcos|parroquia|Guatemala|Guatemala|3a. Avenida y 5a. Calle, lote 200, zona 18, Colonia Kennedy|2242-8958|Conocida como Kennedy.
GUA-091|GUA-D09|Parroquia San Rafael Arcángel|parroquia|Guatemala|Guatemala|6a. Calle y 3a. Avenida, San Rafael La Laguna 1, zona 18|2242-6426|
GUA-092|GUA-D09|Parroquia Santa Lucía|parroquia|Guatemala|Guatemala|Lote 6, sector 1, Santa Lucía Los Ocotes, zona 25|5511-9299|Conocida como Los Ocotes.
GUA-093|GUA-D09|Parroquia Santa María|parroquia|Guatemala|Guatemala|10a. Calle "A" 10-06, Colonia Lomas del Norte, zona 17|2256-1408|Conocida como Lomas del Norte.
GUA-094|GUA-D09|Parroquia La Preciosísima Sangre|parroquia|Guatemala|Guatemala|10a. Avenida 10-16, Atlántida, zona 18|2256-0113|Conocida como Atlántida.
GUA-095|GUA-D10|Cuasiparroquia El Santo Hermano Pedro de San José de Betancourt|cuasiparroquia|Chinautla|Guatemala|Vuelta El Suquinay, Colonia Buena Vista, camino viejo a San Pedro|3017-2712|Conocida como Aldea El Durazno.
GUA-096|GUA-D10|Parroquia Inmaculada Concepción de María|parroquia|San Pedro Ayampuc|Guatemala|Aldea El Carrizal|5906-4040|Conocida como El Carrizal.
GUA-097|GUA-D10|Parroquia Nuestra Señora del Rosario|parroquia|San Pedro Ayampuc|Guatemala|Lote 70, manzana "P", sector 2, La Leyenda|4642-5112|Conocida como La Leyenda.
GUA-098|GUA-D10|Parroquia San José Nacahuil|parroquia|San Pedro Ayampuc|Guatemala|San José Nacahuil|5865-6732|
GUA-099|GUA-D10|Parroquia San José|parroquia|San José del Golfo|Guatemala|1a. Avenida 3-02, zona 1|6641-6203|
GUA-100|GUA-D10|Parroquia San Pedro y San Pablo|parroquia|San Pedro Ayampuc|Guatemala|5a. Calle "A" 03-82, Cantón El Centro, zona 1|4268-0565|
GUA-101|GUA-D10|Parroquia Sangre de Cristo|parroquia|San Pedro Ayampuc|Guatemala|Aldea La Labor, km 14.5, carretera a San Pedro Ayampuc|5751-9341|Conocida como La Labor Vieja.
GUA-102|GUA-D10|Parroquia Santa María La Lagunilla|parroquia|San Pedro Ayampuc|Guatemala|Casa cural, Aldea La Lagunilla|4276-0753|
GUA-103|GUA-D11|Cuasiparroquia La Inmaculada Concepción|cuasiparroquia|Mixco|Guatemala|13 Calle 18-35, zona 9, Aldea El Aguacate|2484-3261|Conocida como Aldea El Aguacate.
GUA-104|GUA-D11|Parroquia Corazón de María|parroquia|Villa Nueva|Guatemala|2a. Avenida "D" entre 6a. y 7a. Calle, Ciudad Peronia|2478-6508|Conocida como Ciudad Peronia.
GUA-105|GUA-D11|Parroquia Nuestra Señora del Sagrado Corazón|parroquia|Mixco|Guatemala|7a. Avenida 0-81, Colonia El Tesoro, zona 2|2250-4597|Conocida como El Tesoro.
GUA-106|GUA-D11|Parroquia Personal Comunidad Católica Coreana|parroquia|Mixco|Guatemala|1a. Calle "B" 5-29, Lotificación Cotió, zona 2|4215-1282|Conocida como San Andrés Mártir.
GUA-107|GUA-D11|Parroquia Personal Penitenciaria|parroquia|Mixco|Guatemala|9a. Calle "A" 9-29, zona 8, sector A-10|2443-3154|
GUA-108|GUA-D11|Parroquia San Antonio María Claret|parroquia|Mixco|Guatemala|13 Avenida "A" 1-95, sector B-1, San Cristóbal, zona 8|2478-4603|Conocida como San Cristóbal.
GUA-109|GUA-D11|Parroquia San Pedro Nolasco|parroquia|Mixco|Guatemala|9a. Calle "A" 9-29, sector A-10, zona 8, Ciudad San Cristóbal|2443-3174|
GUA-110|GUA-D11|Parroquia San Ramón Nonato|parroquia|Mixco|Guatemala|3a. Avenida 26-51 "A", San José La Comunidad, zona 10|2241-1725|Conocida como La Comunidad.
GUA-111|GUA-D11|Parroquia San Roque|parroquia|Mixco|Guatemala|Bulevar principal, lote 1, manzana 1, Proyecto 2, Ciudad Satélite, zona 9|2484-3261|Conocida como Ciudad Satélite.
GUA-112|GUA-D11|Parroquia Santo Domingo de Guzmán|parroquia|Mixco|Guatemala|5a. Avenida 4-33, zona 1|2434-4715|Conocida como Villa de Mixco.
GUA-113|GUA-D11|Parroquia Santo Hermano Pedro|parroquia|Mixco|Guatemala|6a. Calle "B" 5-24, sector C-2, Panorama, Ciudad San Cristóbal, zona 8|3098-1625|Conocida como Panorama.
GUA-114|GUA-D11|Rectoría Santa Rita|rectoria|Mixco|Guatemala|1a. Calle 1-76, Santa Rita 1, zona 2|2250-3719|
GUA-115|GUA-D11|Santuario Arquidiocesano de Adoración Perpetua|santuario|Mixco|Guatemala|Km 15.5, Calzada Roosevelt, zona 3|4072-5230|
GUA-116|GUA-D11|Santuario de Nuestra Señora del Sagrado Corazón|santuario|Mixco|Guatemala|3a. Calle 50-25, Colonia Molino de las Flores, zona 2|2435-4332|
GUA-117|GUA-D12|Cuasiparroquia Santa María del Encinal|cuasiparroquia|Mixco|Guatemala|Tronco 2, lote 11 "A", rama 1, Bulevar Sunsín, Residenciales El Encinal|4530-9709|Conocida como El Encinal.
GUA-118|GUA-D12|Parroquia Santa María Auxilio de los Cristianos|parroquia|Mixco|Guatemala|3a. Calle, 1a. Avenida 30-01, Colonia Carolingia, zona 6|4214-9150|Conocida como Carolingia.
GUA-119|GUA-D12|Parroquia Jesús Nipalakin "Jesús Camina con Nosotros"|parroquia|San Juan Sacatepéquez|Guatemala|Manzana 42, lote 16, Colonia Las Fuentes, Ciudad Quetzal|3704-6645|Conocida como Ciudad Quetzal.
GUA-120|GUA-D12|Parroquia Jesús Obrero|parroquia|Mixco|Guatemala|Sección QQ, lote 175, Colonia El Milagro, zona 6|2436-4658|Conocida como El Milagro.
GUA-121|GUA-D12|Parroquia La Ascensión del Señor|parroquia|Mixco|Guatemala|29 Calle final 13-47, Lo de Bran 1, zona 6|2436-5452|Conocida como Lo de Bran 1.
GUA-122|GUA-D12|Parroquia Nuestra Señora de Belén|parroquia|Mixco|Guatemala|9a. Calle "A" 1-55, Colonia Belén|2432-3190|
GUA-123|GUA-D12|Parroquia Nuestra Señora de Guadalupe|parroquia|San Juan Sacatepéquez|Guatemala|Colonia La Económica, calle principal, lote 1, Colonia Arcadias, zona 0||Conocida como La Económica.
GUA-124|GUA-D12|Parroquia Nuestra Señora del Milagro|parroquia|Mixco|Guatemala|23 Avenida 1-77, Colonia Villa Victoria, zona 6|2431-3828|Conocida como Los Pinos.
GUA-125|GUA-D12|Parroquia San Francisco de Asís|parroquia|Mixco|Guatemala|15 Calle 8-72, Colonia San Francisco 1, zona 6|2432-3301|
GUA-126|GUA-D12|Parroquia San José Las Rosas|parroquia|Mixco|Guatemala|15 Calle "A" 12-90, Colonia San José Las Rosas, sector 2, zona 6|2484-5273|
GUA-127|GUA-D12|Parroquia Santa Cecilia|parroquia|Mixco|Guatemala|13 Avenida 15-07, Colonia San Ignacio, zona 7|2436-1088|Conocida como San Ignacio.
GUA-128|GUA-D13|Parroquia Jesús Resucitado|parroquia|Mixco|Guatemala|15 Calle 5-41, zona 5, Colonia Primero de Julio|2435-7646|Conocida como Primero de Julio.
GUA-129|GUA-D13|Parroquia La Sagrada Familia|parroquia|Mixco|Guatemala|4a. Avenida 5-54, zona 5, Colonia Santa Marta|2433-0603|Conocida como Santa Marta.
GUA-130|GUA-D13|Parroquia Madre del Redentor|parroquia|Mixco|Guatemala|4a. Calle 12-43, Colonia Monte Real, zona 4|2431-0354|Conocida como Monte Real.
GUA-131|GUA-D13|Parroquia Nuestra Señora de Montserrat|parroquia|Mixco|Guatemala|5a. Calle 3-11, Colonia Monserrat II, zona 4|2432-9712|
GUA-132|GUA-D13|Parroquia Nuestra Señora del Rosario|parroquia|Guatemala|Guatemala|8a. Avenida 5-94, zona 19, La Florida|2431-0394|Conocida como La Florida, zona 19.
GUA-133|GUA-D13|Parroquia San Juan de la Cruz|parroquia|Mixco|Guatemala|12 Avenida 14-88, Planes de Minerva, zona 11|2483-3250|Conocida como Planes de Minerva.
GUA-134|GUA-D13|Parroquia San Marcos Evangelista|parroquia|Chinautla|Guatemala|Manzana 21 "A", lote 1, Tierra Nueva 1|2484-0276|Conocida como Tierra Nueva.
GUA-135|GUA-D13|Parroquia San Nicolás de Tolentino|parroquia|Mixco|Guatemala|11 Calle 27-10, zona 4, Bosques de San Nicolás|2436-0690|Conocida como Bosques de San Nicolás.
GUA-136|GUA-D14|Parroquia Nuestra Señora de Candelaria|parroquia|San Juan Sacatepéquez|Guatemala|Km 43.8, calle principal, Aldea Montúfar|4605-8611|Conocida como Aldea Montúfar.
GUA-137|GUA-D14|Parroquia San Juan Bautista|parroquia|San Juan Sacatepéquez|Guatemala|7a. Avenida 7-41, zona 1|6630-2081|
GUA-138|GUA-D14|Parroquia San Juan XXIII|parroquia|San Pedro Sacatepéquez|Guatemala|Km 21.1 carretera a San Pedro Sacatepéquez, Aldea Vista Hermosa|4588-2302|Conocida como Vista Hermosa.
GUA-139|GUA-D14|Parroquia San Óscar Romero|parroquia|San Juan Sacatepéquez|Guatemala|Sector 3, lote 135, Comunidad Concepción El Pilar 1, zona 0|3009-3558|
GUA-140|GUA-D14|Parroquia San Pedro|parroquia|Chuarrancho|Guatemala|Cantón Central, casa parroquial|5151-2871|
GUA-141|GUA-D14|Parroquia San Pedro|parroquia|San Pedro Sacatepéquez|Guatemala|3a. Calle 6-85, zona 3|6629-6042|
GUA-142|GUA-D14|Parroquia San Raymundo de Peñafort|parroquia|San Raymundo|Guatemala|2a. Avenida 4-80, zona 4|6630-8048|
GUA-143|GUA-D15|Parroquia Beata Madre Encarnación Rosal|parroquia|San Miguel Petapa|Guatemala|37 Avenida 17-70, sector 1, Villa Hermosa 1|2448-2265|
GUA-144|GUA-D15|Parroquia Cristo Hermano|parroquia|Guatemala|Guatemala|2a. Avenida 3-78, Ciudad Real I, zona 12|2477-5080|Conocida como Ciudad Real.
GUA-145|GUA-D15|Parroquia Dios con Nosotros|parroquia|Villa Nueva|Guatemala|1a. Avenida entre 5a. y 6a. Calle, El Mezquital, zona 12|2477-2076|Conocida como El Mezquital.
GUA-146|GUA-D15|Parroquia El Sagrado Corazón de Jesús|parroquia|San Miguel Petapa|Guatemala|Lotes 41 y 42, manzana B, sector 6, Prados de Villa Hermosa, zona 7|6664-7467|Conocida como Prados de Villa Hermosa.
GUA-147|GUA-D15|Parroquia San Miguel Febres Cordero|parroquia|Guatemala|Guatemala|16 Avenida 10-49, zona 21, Colonia Venezuela|2448-8686|Conocida como Colonia Venezuela.
GUA-148|GUA-D15|Parroquia Santa Clara de Asís|parroquia|Guatemala|Guatemala|33 Avenida "A" 10-90, zona 21, Colonia Justo Rufino Barrios|2449-7104|
GUA-149|GUA-D15|Parroquia Santa María del Camino|parroquia|Villa Nueva|Guatemala|22 Calle 3-95, zona 12, Villa Lobos 1|6676-8905|Conocida como Villa Lobos 1.
GUA-150|GUA-D15|Parroquia Santa María del Tepeyac|parroquia|Guatemala|Guatemala|4a. Calle y 4a. Avenida, Calle Guajitos, zona 21|2479-3354|Conocida como Guajitos.
GUA-151|GUA-D16|Parroquia La Inmaculada Concepción|parroquia|Villa Canales|Guatemala|3a. Avenida "A" 2-01, zona 1, Boca del Monte|2442-7874|Conocida como Boca del Monte.
GUA-152|GUA-D16|Parroquia Nuestra Señora de Fátima|parroquia|San Miguel Petapa|Guatemala|7a. Avenida 0-98, Colonia Ribera del Río, zona 13|6610-2227|Conocida como Ribera del Río.
GUA-153|GUA-D16|Parroquia San Joaquín|parroquia|Villa Canales|Guatemala|2a. Avenida y 7a. Calle, zona 1|6635-0245|
GUA-154|GUA-D16|Parroquia Santa Elena|parroquia|Villa Canales|Guatemala|3a. Avenida y 4a. Calle 3-31, zona 1, Santa Elena Barillas|6632-4098|Conocida como Santa Elena Barillas.
GUA-155|GUA-D17|Cuasiparroquia Divina Misericordia|cuasiparroquia|Villa Nueva|Guatemala|10a. Calle 0-09, Residencial Naciones Unidas 1, zona 10|6610-8354|Conocida como Naciones Unidas.
GUA-156|GUA-D17|Parroquia La Inmaculada Concepción|parroquia|Villa Nueva|Guatemala|6a. Avenida 4-64, zona 1|6631-0084|
GUA-157|GUA-D17|Parroquia Medalla Milagrosa|parroquia|Villa Nueva|Guatemala|14 Avenida 5-22, Colonia Linda Vista, zona 4|6630-6784|Conocida como Linda Vista.
GUA-158|GUA-D17|Parroquia Nuestra Señora Virgen de Guadalupe|parroquia|Villa Nueva|Guatemala|7a. Calle 6-87, zona 5, Los Planes|6610-5070|Conocida como Los Planes.
GUA-159|GUA-D17|Parroquia San Juan Bautista|parroquia|Amatitlán|Guatemala|2a. Avenida entre 6a. y 7a. Calle, Barrio San Antonio|6633-0341|
GUA-160|GUA-D17|Parroquia San Juan Pablo II|parroquia|Villa Nueva|Guatemala|11 Calle 11-19, Santa Isabel II, zona 3|5923-8766|Conocida como Santa Isabel.
GUA-161|GUA-D17|Parroquia San Miguel Arcángel|parroquia|San Miguel Petapa|Guatemala|1a. Calle 1-91, zona 1|5033-2528|
GUA-162|GUA-D17|Parroquia San Nicolás de Bari|parroquia|Amatitlán|Guatemala|3a. Avenida 3-15, Colonia Valle de la Mariposa|4188-7276|
GUA-163|GUA-D17|Parroquia San Pedro y San Pablo|parroquia|Villa Nueva|Guatemala|8a. Calle 4-61, zona 2, San José|6629-9099|Conocida como San José.
GUA-164|GUA-D18|Cuasiparroquia Sagrado Corazón de Jesús Las Victorias|cuasiparroquia|Jocotenango|Sacatepéquez|Calle límite E, Las Victorias, sección F, lote 0|7831-0012|Conocida como Los Llanos y Las Victorias.
GUA-165|GUA-D18|Parroquia El Dulce Nombre de Jesús|parroquia|Santa María de Jesús|Sacatepéquez|Calle Real, lote 4, Cantón 1, zona 0|7874-4664|
GUA-166|GUA-D18|Parroquia Nuestra Señora de la Asunción|parroquia|Jocotenango|Sacatepéquez|Plazuela de Jocotenango|7831-0009|
GUA-167|GUA-D18|Parroquia Nuestra Señora de los Remedios|parroquia|Antigua Guatemala|Sacatepéquez|1a. Avenida Sur, Calle de los Pasos, esquina Belén|7832-0332|Conocida como Escuela de Cristo.
GUA-168|GUA-D18|Parroquia San Dionisio Areopagita|parroquia|Pastores|Sacatepéquez|Plazuela, zona 0|3047-3363|
GUA-169|GUA-D18|Parroquia San José Catedral|parroquia|Antigua Guatemala|Sacatepéquez|5a. Calle Oriente y 4a. Avenida Norte, frente a la Plaza Central|7832-0909|Catedral de Antigua Guatemala.
GUA-170|GUA-D18|Parroquia San Sebastián|parroquia|Antigua Guatemala|Sacatepéquez|6a. Avenida Norte y 1a. Calle Poniente|7832-0559|Conocida como La Merced.
GUA-171|GUA-D18|Santuario Arquidiocesano del Santo Hermano Pedro, Templo de San Francisco El Grande|santuario|Antigua Guatemala|Sacatepéquez|7a. Calle Oriente y Calle de los Pasos|7882-4439|Conocida como San Francisco El Grande.
GUA-172|GUA-D18|Santuario San Felipe Apóstol|santuario|Antigua Guatemala|Sacatepéquez|Calle Real de San Felipe, zona 0, Aldea San Felipe de Jesús, casa 3|4141-1323|Conocida como San Felipe de Jesús.
GUA-173|GUA-D19|Parroquia Purísima Concepción|parroquia|Ciudad Vieja|Sacatepéquez|3a. Avenida 2-23, zona 4|7831-5794|
GUA-174|GUA-D19|Parroquia San Antonio de Padua|parroquia|San Antonio Aguas Calientes|Sacatepéquez|3a. Avenida 1-09, zona 3|7943-9753|
GUA-175|GUA-D19|Parroquia San Juan Bautista|parroquia|Alotenango|Sacatepéquez|6a. Calle "A" y 4a. Avenida, zona 1|7830-6438|
GUA-176|GUA-D19|Parroquia San Miguel Arcángel|parroquia|San Miguel Dueñas|Sacatepéquez|4a. Avenida 0-70|7834-0144|
GUA-177|GUA-D19|Parroquia San Miguel Escobar|parroquia|Ciudad Vieja|Sacatepéquez|3a. Avenida 3-60, zona 6, San Miguel Escobar|7888-6891|
GUA-178|GUA-D19|Parroquia San Pedro y San Juan Bautista|parroquia|Antigua Guatemala|Sacatepéquez|3a. Avenida, 1a. Calle número 22 "A", Primer Cantón, San Pedro Las Huertas|7937-2451|Conocida como San Pedro Las Huertas.
GUA-179|GUA-D20|Cuasiparroquia Santa Lucía Virgen y Mártir|cuasiparroquia|Santa Lucía Milpas Altas|Sacatepéquez|3a. Calle, zona 1|7725-6752|
GUA-180|GUA-D20|Parroquia San Agustín|parroquia|Sumpango|Sacatepéquez|0 Calle 1-35, zona 3|7833-1366|
GUA-181|GUA-D20|Parroquia San Bartolomé Apóstol|parroquia|San Bartolomé Milpas Altas|Sacatepéquez|4a. Calle 0-52, zona 1|3648-0471|
GUA-182|GUA-D20|Parroquia San Lucas Evangelista|parroquia|San Lucas Sacatepéquez|Sacatepéquez|6a. Calle y 5a. Avenida 4-00, zona 1|7830-3286|
GUA-183|GUA-D20|Parroquia Santa María Magdalena|parroquia|Magdalena Milpas Altas|Sacatepéquez|4a. Calle "A" B-7|7728-3732|
GUA-184|GUA-D20|Parroquia Santa María de la Asunción|parroquia|Santiago Sacatepéquez|Sacatepéquez|2a. Calle "A" 5-14, zona 1, Santa María Cauqué|7725-9878|Conocida como Santa María Cauqué.
GUA-185|GUA-D20|Parroquia Santiago Apóstol|parroquia|Santiago Sacatepéquez|Sacatepéquez|2a. Calle 4-61, zona 4|7830-2711|
GUA-186|GUA-D20|Parroquia Santo Domingo de Guzmán|parroquia|Santo Domingo Xenacoj|Sacatepéquez|1a. Calle 0-63, zona 4|7882-3084|
GUA-187|GUA-D20|Parroquia Santo Tomás|parroquia|Santa Lucía Milpas Altas|Sacatepéquez|2a. Calle 2-01, zona 1, Aldea Santo Tomás Milpas Altas|7830-2057|Conocida como Santo Tomás Milpas Altas.
GUA-188|GUA-D21|Cuasiparroquia Nuestra Señora de Fátima|cuasiparroquia|Fraijanes|Guatemala|1a. Avenida 4-91, zona 1, calle principal, Lo de Diéguez|6669-5331|Conocida como Lo de Diéguez.
GUA-189|GUA-D21|Cuasiparroquia San Juan Pablo II|cuasiparroquia|Fraijanes|Guatemala|Km 27.5 carretera a El Salvador, Finca Rabanales|3995-9127|Conocida como CAES.
GUA-190|GUA-D21|Parroquia El Sagrado Corazón de Jesús|parroquia|Fraijanes|Guatemala|1a. Avenida 1-30, zona 2|6634-4028|
GUA-191|GUA-D21|Parroquia El Señor de Esquipulas|parroquia|Santa Catarina Pinula|Guatemala|Km 16.5 carretera a El Salvador, Aldea Don Justo|6663-5353|Conocida como Don Justo.
GUA-192|GUA-D21|Parroquia Nuestra Señora del Carmen|parroquia|Santa Catarina Pinula|Guatemala|Sector Central 4, lote 55, zona 10, Aldea El Carmen|6675-6854|Conocida como Aldea El Carmen.
GUA-193|GUA-D21|Parroquia Santa Catarina de Alejandría|parroquia|Santa Catarina Pinula|Guatemala|3a. Avenida 0-25, zona 1|2363-2463|
# Arquidiócesis de Los Altos Quetzaltenango-Totonicapán (39)
ALT-001|ALT-D01|Parroquia Espíritu Santo|catedral|Quetzaltenango|Quetzaltenango||7761-2539|Catedral metropolitana.
ALT-002|ALT-D01|Parroquia Nuestra Señora de la Merced|parroquia|Quetzaltenango|Quetzaltenango||7761-2705|
ALT-003|ALT-D01|Rectoría San Juan de Dios|rectoria|Quetzaltenango|Quetzaltenango||7765-0587|
ALT-004|ALT-D01|Parroquia San Bartolomé|parroquia|Quetzaltenango|Quetzaltenango||7761-4532|
ALT-005|ALT-D01|Parroquia San Nicolás - Universidad Mesoamericana|parroquia|Quetzaltenango|Quetzaltenango||7761-4921|
ALT-006|ALT-D01|Parroquia Nuestra Señora de Soledad|parroquia|Quetzaltenango|Quetzaltenango||7761-4838|Conocida como El Calvario.
ALT-007|ALT-D01|Parroquia Sagrada Familia|parroquia|Quetzaltenango|Quetzaltenango||7763-5114|
ALT-008|ALT-D01|Parroquia Personal San Ignacio de Loyola|parroquia|Quetzaltenango|Quetzaltenango|||
ALT-009|ALT-D01|Parroquia San José Patriarca|parroquia|Quetzaltenango|Quetzaltenango|Trigales|7767-2844|Conocida como Trigales.
ALT-010|ALT-D01|Parroquia La Santa Cruz|parroquia|La Esperanza|Quetzaltenango||7767-6404|
ALT-011|ALT-D01|Parroquia San Mateo Apóstol|parroquia|San Mateo|Quetzaltenango|||
ALT-012|ALT-D02|Parroquia San Francisco de Asís|parroquia|San Francisco La Unión|Quetzaltenango|||
ALT-013|ALT-D02|Parroquia San Juan Bautista|parroquia|Olintepeque|Quetzaltenango||7763-9056|
ALT-014|ALT-D02|Parroquia San Carlos Borromeo|parroquia|San Carlos Sija|Quetzaltenango||7768-4182|
ALT-015|ALT-D02|Parroquia Santa Catalina de Alejandría|parroquia|Zunil|Quetzaltenango||7765-3830|
ALT-016|ALT-D02|Parroquia Nuestra Señora de Los Ángeles|parroquia|Cantel|Quetzaltenango||7763-8015|
ALT-017|ALT-D02|Parroquia Santiago Apóstol|parroquia|El Palmar|Quetzaltenango|||
ALT-018|ALT-D02|Parroquia San Luis Rey de Francia|parroquia|Salcajá|Quetzaltenango||7768-9541|
ALT-019|ALT-D02|Parroquia San Pedro|parroquia|Almolonga|Quetzaltenango||7766-8062|
ALT-020|ALT-D02|Parroquia San Juan Pablo II|parroquia|Sibilia|Quetzaltenango|||Atiende Sibilia y Palestina de Los Altos.
ALT-021|ALT-D03|Parroquia San Bartolomé Apóstol|parroquia|San Bartolo Aguas Calientes|Totonicapán|||
ALT-022|ALT-D03|Parroquia Santiago El Mayor|parroquia|Momostenango|Totonicapán||7736-5008|
ALT-023|ALT-D03|Parroquia Santiago Apóstol|parroquia|San Cristóbal Totonicapán|Totonicapán||7737-4596|
ALT-024|ALT-D03|Parroquia San Antonio de Padua|parroquia|Momostenango|Totonicapán|Pologuá||Conocida como Pologuá.
ALT-025|ALT-D03|Parroquia San Francisco de Asís|parroquia|San Francisco El Alto|Totonicapán||7738-4209|
ALT-026|ALT-D03|Parroquia Santa Lucía Virgen y Mártir|parroquia|Santa Lucía La Reforma|Totonicapán||7768-9477|Por confirmar: el municipio.
ALT-027|ALT-D03|Parroquia Natividad de la Virgen María|parroquia|Santa María Chiquimula|Totonicapán|||
ALT-028|ALT-D03|Parroquia Santa Isabel de Hungría|parroquia|Momostenango|Totonicapán|San Vicente Buenabaj||Conocida como San Vicente Buenabaj.
ALT-029|ALT-D03|Parroquia San Miguel Arcángel|parroquia|Totonicapán|Totonicapán|||Concatedral.
ALT-030|ALT-D03|Parroquia San Andrés Apóstol|parroquia|San Andrés Xecul|Totonicapán||7737-4624|
ALT-031|ALT-D04|Parroquia San Juan Bautista|parroquia|San Juan Ostuncalco|Quetzaltenango||7763-8568|
ALT-032|ALT-D04|Parroquia Santiago Apóstol El Mayor|parroquia|Cabricán|Quetzaltenango||7704-5216|Atiende Cabricán y Huitán.
ALT-033|ALT-D04|Parroquia Santa Cruz|parroquia|Cajolá|Quetzaltenango|||
ALT-034|ALT-D04|Parroquia Santiago Apóstol|parroquia|Coatepeque|Quetzaltenango||7775-1209|
ALT-035|ALT-D04|Parroquia Nuestra Señora de Candelaria|parroquia|Flores Costa Cuca|Quetzaltenango|||
ALT-036|ALT-D04|Parroquia San Martín de Tours|parroquia|San Martín Sacatepéquez|Quetzaltenango|||
ALT-037|ALT-D04|Parroquia Santo Cristo de Esquipulas|parroquia|Colomba|Quetzaltenango||7772-3050|
ALT-038|ALT-D04|Parroquia Inmaculada Concepción de María|parroquia|Concepción Chiquirichapa|Quetzaltenango||7768-5337|
ALT-039|ALT-D04|Parroquia Inmaculada Concepción de la Virgen María|parroquia|Génova|Quetzaltenango|||
# Diócesis de Sololá-Chimaltenango (51)
SOL-001|SOL-D01|Parroquia Nuestra Señora de la Asunción|catedral|Sololá|Sololá|||Catedral.
SOL-002|SOL-D01|Parroquia San Pablo|parroquia|Sololá|Sololá|El Tablón||Conocida como El Tablón.
SOL-003|SOL-D01|Parroquia San Marcos Evangelista|parroquia|Sololá|Sololá|Pujujil II||Conocida como Pujujil II.
SOL-004|SOL-D01|Parroquia Nuestra Señora de la Concepción|parroquia|Concepción|Sololá|||
SOL-005|SOL-D01|Parroquia San Francisco de Asís|parroquia|Panajachel|Sololá|||
SOL-006|SOL-D01|Parroquia San Lucas Evangelista|parroquia|San Lucas Tolimán|Sololá|||
SOL-007|SOL-D01|Parroquia San Miguel Arcángel|parroquia|San Miguel Pochuta|Chimaltenango|||
SOL-008|SOL-D01|Parroquia San Andrés|parroquia|San Andrés Semetabaj|Sololá|||
SOL-009|SOL-D01|Parroquia San José|parroquia|San José Chacayá|Sololá|||
SOL-010|SOL-D02|Parroquia Santa Catalina de Alejandría|parroquia|Santa Catarina Ixtahuacán|Sololá|Nueva Santa Catarina Ixtahuacán||Conocida como Nueva Santa Catarina Ixtahuacán.
SOL-011|SOL-D02|Parroquia Santa Catalina de Alejandría (Antigua)|parroquia|Santa Catarina Ixtahuacán|Sololá|Antigua Santa Catarina Ixtahuacán||Conocida como Antigua Santa Catarina Ixtahuacán.
SOL-012|SOL-D02|Parroquia Santa Catalina de Alejandría|parroquia|Nahualá|Sololá|||
SOL-013|SOL-D02|Parroquia San Juan Bautista|parroquia|Sololá|Sololá|Argueta||Conocida como Argueta.
SOL-014|SOL-D02|Parroquia Santa Lucía|parroquia|Santa Lucía Utatlán|Sololá|||
SOL-015|SOL-D02|Parroquia San Francisco Javier|parroquia|||||Por confirmar: el municipio.
SOL-016|SOL-D02|Parroquia Nuestra Señora de Lourdes|parroquia|||||Por confirmar: el municipio.
SOL-017|SOL-D02|Parroquia Sagrado Corazón de Jesús|parroquia|||||Por confirmar: el municipio.
SOL-018|SOL-D02|Parroquia Santa Teresita del Niño Jesús|parroquia|||Boca Costa||Conocida como Boca Costa. Por confirmar: el municipio.
SOL-019|SOL-D03|Parroquia Santiago Apóstol|parroquia|Santiago Atitlán|Sololá|||
SOL-020|SOL-D03|Parroquia San Martín de Tours|parroquia|Santiago Atitlán|Sololá|Cerro de Oro||Conocida como Cerro de Oro.
SOL-021|SOL-D03|Parroquia San Pedro|parroquia|San Pedro La Laguna|Sololá|||
SOL-022|SOL-D03|Parroquia San Juan|parroquia|San Juan La Laguna|Sololá|||
SOL-023|SOL-D03|Parroquia San Pablo|parroquia|San Pablo La Laguna|Sololá|||
SOL-024|SOL-D03|Parroquia Santa Clara de Asís|parroquia|Santa Clara La Laguna|Sololá|||
SOL-025|SOL-D03|Parroquia Santa María Visitación|parroquia|Santa María Visitación|Sololá|||
SOL-026|SOL-D04|Parroquia Santos Inocentes|parroquia|Parramos|Chimaltenango|||
SOL-027|SOL-D04|Parroquia San Andrés|parroquia|San Andrés Itzapa|Chimaltenango|||
SOL-028|SOL-D04|Parroquia San Sebastián|parroquia|El Tejar|Chimaltenango|||
SOL-029|SOL-D04|Parroquia Santa Ana|parroquia|Chimaltenango|Chimaltenango|||Concatedral.
SOL-030|SOL-D04|Parroquia Santo Hermano Pedro|parroquia|Chimaltenango|Chimaltenango|||
SOL-031|SOL-D04|Parroquia San Martín de Tours|parroquia|San Martín Jilotepeque|Chimaltenango|||
SOL-032|SOL-D04|Parroquia San Juan XXIII|parroquia|San Martín Jilotepeque|Chimaltenango|Patzaj||Conocida como Patzaj.
SOL-033|SOL-D04|Parroquia Beato Stanley Rother|parroquia|||||Por confirmar: el municipio.
SOL-034|SOL-D04|Parroquia San Ignacio de Loyola|parroquia|||||Por confirmar: el municipio.
SOL-035|SOL-D04|Parroquia María Auxiliadora|parroquia|||||Por confirmar: el municipio.
SOL-036|SOL-D04|Parroquia Divina Misericordia|parroquia|||||Por confirmar: el municipio.
SOL-037|SOL-D05|Parroquia Santiago Apóstol|parroquia|Patzicía|Chimaltenango|||
SOL-038|SOL-D05|Parroquia Santa Cruz|parroquia|Santa Cruz Balanyá|Chimaltenango|||
SOL-039|SOL-D05|Parroquia San Juan Pablo II|parroquia|Patzicía|Chimaltenango|El Camán||Conocida como El Camán.
SOL-040|SOL-D05|Parroquia Sagrado Corazón de Jesús|parroquia|San Juan Comalapa|Chimaltenango|||
SOL-041|SOL-D05|Parroquia San Pedro Apóstol|parroquia|San Pedro Yepocapa|Chimaltenango|||
SOL-042|SOL-D05|Parroquia San Antonio Nejapa|parroquia|||San Antonio Nejapa||Por confirmar: el municipio.
SOL-043|SOL-D05|Parroquia San Bernabé Apóstol|parroquia|Acatenango|Chimaltenango|||
SOL-044|SOL-D05|Parroquia Nuestra Señora del Pilar|parroquia|Zaragoza|Chimaltenango|||
SOL-045|SOL-D06|Parroquia Santo Cura de Ars|parroquia|Patzún|Chimaltenango|Chipiacul||Conocida como Chipiacul.
SOL-046|SOL-D06|Parroquia San Bernardino de Siena|parroquia|Patzún|Chimaltenango|||
SOL-047|SOL-D06|Parroquia San Francisco de Asís|parroquia|Tecpán Guatemala|Chimaltenango|||
SOL-048|SOL-D06|Parroquia Santo Tomás Apóstol|parroquia|Tecpán Guatemala|Chimaltenango|Paquip||Conocida como Paquip.
SOL-049|SOL-D06|Parroquia Nuestra Señora de Guadalupe|parroquia|||Xecoxol||Conocida como Xecoxol. Por confirmar: el municipio.
SOL-050|SOL-D06|Parroquia Santa Apolonia|parroquia|Santa Apolonia|Chimaltenango|||
SOL-051|SOL-D06|Parroquia San José|parroquia|San José Poaquil|Chimaltenango|||
# Diócesis de Huehuetenango (31)
HUE-001|HUE-D01|Parroquia Inmaculada Concepción|catedral|Huehuetenango|Huehuetenango|||Catedral.
HUE-002|HUE-D01|Parroquia Nuestra Señora de Candelaria|parroquia|Chiantla|Huehuetenango|||
HUE-003|HUE-D01|Parroquia Nuestra Señora de la Encarnación|parroquia|Aguacatán|Huehuetenango|||
HUE-004|HUE-D01|Parroquia Santa Ana|parroquia|Malacatancito|Huehuetenango|||
HUE-005||Parroquia San Juan|parroquia|San Juan Ixcoy|Huehuetenango|||
HUE-006||Parroquia San Pedro|parroquia|San Pedro Soloma|Huehuetenango|||
HUE-007||Parroquia Santa Eulalia|parroquia|Santa Eulalia|Huehuetenango|||
HUE-008||Parroquia San Mateo|parroquia|San Mateo Ixtatán|Huehuetenango|||
HUE-009||Parroquia Santa Cruz|parroquia|Santa Cruz Barillas|Huehuetenango|||
HUE-010||Parroquia San Sebastián Mártir|parroquia|San Sebastián Coatán|Huehuetenango|||
HUE-011||Parroquia San Rafael|parroquia|San Rafael La Independencia|Huehuetenango|||
HUE-012||Parroquia San Miguel|parroquia|San Miguel Acatán|Huehuetenango|||
HUE-013||Parroquia Cristo de Esquipulas|parroquia|Nentón|Huehuetenango|||
HUE-014||Parroquia Santa Ana|parroquia|Santa Ana Huista|Huehuetenango|||
HUE-015||Parroquia San Antonio|parroquia|San Antonio Huista|Huehuetenango|||
HUE-016||Parroquia Nuestra Señora de Candelaria|parroquia|Jacaltenango|Huehuetenango|||
HUE-017||Parroquia Inmaculada Concepción|parroquia|Concepción Huista|Huehuetenango|||
HUE-018||Parroquia Todos Santos|parroquia|Todos Santos Cuchumatán|Huehuetenango|||
HUE-019||Parroquia Santa Teresa|parroquia|La Democracia|Huehuetenango|||
HUE-020||Parroquia Cristo de Esquipulas|parroquia|La Libertad|Huehuetenango|||
HUE-021||Parroquia San Pedro|parroquia|San Pedro Necta|Huehuetenango|||
HUE-022||Parroquia Santiago|parroquia|Santiago Chimaltenango|Huehuetenango|||
HUE-023||Parroquia Nuestra Señora de la Asunción|parroquia|Colotenango|Huehuetenango|||
HUE-024||Parroquia San Gaspar|parroquia|San Gaspar Ixchil|Huehuetenango|||
HUE-025||Parroquia San Ildefonso|parroquia|San Ildefonso Ixtahuacán|Huehuetenango|||
HUE-026||Parroquia San Andrés|parroquia|Cuilco|Huehuetenango|||
HUE-027||Parroquia San Sebastián Mártir|parroquia|San Sebastián Huehuetenango|Huehuetenango|||
HUE-028||Parroquia San Rafael|parroquia|San Rafael Petzal|Huehuetenango|||
HUE-029||Parroquia San Juan|parroquia|San Juan Atitán|Huehuetenango|||
HUE-030||Parroquia Santa Bárbara|parroquia|Santa Bárbara|Huehuetenango|||
HUE-031||Parroquia Virgen de Guadalupe|parroquia|||||Erigida el 27 de marzo de 2023. Por confirmar: el municipio.
# Diócesis de Quiché (30)
QUI-001|QUI-D01|Parroquia Cristo Redentor|parroquia|Ixcán|Quiché|Playa Grande||Conocida como Playa Grande.
QUI-002|QUI-D01|Parroquia Candelaria de los Mártires|parroquia|Ixcán|Quiché|Pueblo Nuevo||Conocida como Pueblo Nuevo.
QUI-003|QUI-D01|Parroquia San José|parroquia|Ixcán|Quiché|||
QUI-004|QUI-D02|Parroquia Nuestra Señora de Guadalupe|parroquia|Chajul|Quiché|Chel||Conocida como Chel.
QUI-005|QUI-D02|Parroquia San Gaspar|parroquia|Chajul|Quiché|||
QUI-006|QUI-D02|Parroquia San Juan|parroquia|San Juan Cotzal|Quiché|||
QUI-007|QUI-D02|Parroquia Santa María|parroquia|Nebaj|Quiché|||
QUI-008|QUI-D02|Parroquia Santa María|parroquia|Cunén|Quiché|||
QUI-009|QUI-D02|Parroquia Santo Domingo|parroquia|Sacapulas|Quiché|||
QUI-010|QUI-D02|Parroquia Santa María Reina|parroquia|Uspantán|Quiché|Lancetillo||Conocida como Lancetillo.
QUI-011|QUI-D02|Parroquia San Martín de Porres|parroquia|Chicamán|Quiché|||
QUI-012|QUI-D02|Parroquia San Miguel|parroquia|Uspantán|Quiché|||
QUI-013|QUI-D03|Parroquia San Bartolomé|parroquia|San Bartolomé Jocotenango|Quiché|||
QUI-014|QUI-D03|Parroquia San Pedro|parroquia|San Pedro Jocopilas|Quiché|||
QUI-015|QUI-D03|Parroquia San Antonio|parroquia|San Antonio Ilotenango|Quiché|||
QUI-016|QUI-D03|Parroquia Candelaria|parroquia|Patzité|Quiché|||
QUI-017|QUI-D03|Parroquia La Santa Cruz|catedral|Santa Cruz del Quiché|Quiché|||Catedral.
QUI-018|QUI-D03|Parroquia Sagrado Corazón de Jesús|parroquia|Santa Cruz del Quiché|Quiché|||Por confirmar: el municipio.
QUI-019|QUI-D03|Parroquia Inmaculado Corazón de María|parroquia|Santa Cruz del Quiché|Quiché|||Por confirmar: el municipio.
QUI-020|QUI-D04|Parroquia San Andrés|parroquia|San Andrés Sajcabajá|Quiché|||
QUI-021|QUI-D04|Parroquia Inmaculada Concepción|parroquia|Canillá|Quiché|||
QUI-022|QUI-D04|Parroquia Santo Cristo de Esquipulas|parroquia|Chinique|Quiché|||
QUI-023|QUI-D04|Parroquia Santo Tomás|parroquia|Chiché|Quiché|||
QUI-024|QUI-D04|Parroquia Santo Tomás|parroquia|Chichicastenango|Quiché|||
QUI-025|QUI-D04|Parroquia Santa Teresita del Niño Jesús|parroquia|Chichicastenango|Quiché|Chuchipacá II||Conocida como Chuchipacá II. Por confirmar: el municipio.
QUI-026|QUI-D04|Parroquia Nuestra Señora de Guadalupe|parroquia|Chichicastenango|Quiché|Chupol||Conocida como Chupol.
QUI-027|QUI-D04|Parroquia Espíritu Santo|parroquia|Zacualpa|Quiché|||
QUI-028|QUI-D04|Parroquia Santa María|parroquia|Joyabaj|Quiché|||
QUI-029|QUI-D04|Cuasiparroquia Sagrado Corazón de Jesús|cuasiparroquia|Joyabaj|Quiché|Estanzuela||Conocida como Estanzuela.
QUI-030|QUI-D04|Parroquia Todos los Santos|parroquia|Pachalum|Quiché|||
# Diócesis de San Marcos (6)
MAR-001||Parroquia San Marcos|catedral|San Marcos|San Marcos|||Catedral.
MAR-002||Parroquia Santa Cruz|parroquia|Comitancillo|San Marcos|||
MAR-003||Parroquia Santiago Apóstol|parroquia|Tejutla|San Marcos|||
MAR-004||Parroquia Señor de las Tres Caídas|parroquia|Ayutla|San Marcos|Ciudad Tecún Umán||Conocida como Tecún Umán.
MAR-005||Parroquia Nuestra Señora de la Asunción|parroquia|Tacaná|San Marcos|||
MAR-006||Parroquia San Rafael|parroquia|Esquipulas Palo Gordo|San Marcos|||Por confirmar: el nombre.
# Diócesis de Suchitepéquez-Retalhuleu (14)
REU-001||Parroquia San Bartolomé Apóstol|catedral|Mazatenango|Suchitepéquez|||Catedral.
REU-002||Parroquia San José Patriarca|parroquia|San José El Ídolo|Suchitepéquez|||
REU-003||Parroquia San Bernardino de Siena|parroquia|San Bernardino|Suchitepéquez|||
REU-004||Parroquia Señor de Esquipulas y Santos Reyes|parroquia|Cuyotenango|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-005||Parroquia Santa María Magdalena|parroquia|Patulul|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-006||Parroquia Limpia Concepción|parroquia|Samayac|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-007||Parroquia San Antonio de Padua|parroquia|San Antonio Suchitepéquez|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-008||Parroquia San Gabriel|parroquia|San Gabriel|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-009||Parroquia Santo Domingo de Guzmán|parroquia|Santo Domingo Suchitepéquez|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-010||Parroquia Santo Tomás|parroquia|Santo Tomás La Unión|Suchitepéquez|||Viene de una lista antigua: confirmar que siga vigente.
REU-011||Parroquia San Antonio de Padua|parroquia|Retalhuleu|Retalhuleu|||Viene de una lista antigua: confirmar que siga vigente.
REU-012||Parroquia San Felipe Apóstol|parroquia|San Felipe|Retalhuleu|||Viene de una lista antigua: confirmar que siga vigente.
REU-013||Parroquia San Sebastián|parroquia|San Sebastián|Retalhuleu|||Viene de una lista antigua: confirmar que siga vigente.
REU-014||Parroquia San Andrés|parroquia|San Andrés Villa Seca|Retalhuleu|||Viene de una lista antigua: confirmar que siga vigente.
# Diócesis de Escuintla (18)
ESC-001||Parroquia Nuestra Señora de Concepción|catedral|Escuintla|Escuintla|||Catedral.
ESC-002||Parroquia Nuestra Señora de Guadalupe|parroquia|Escuintla|Escuintla|Zona 2|7884-1782|
ESC-003||Parroquia San Pablo Apóstol|parroquia|Escuintla|Escuintla|Zona 3||
ESC-004||Parroquia San Juan Pablo II|parroquia|Escuintla|Escuintla|Zona 3||
ESC-005||Parroquia Nuestra Señora del Rosario|parroquia|Escuintla|Escuintla|||Viene de una lista antigua: confirmar que siga vigente.
ESC-006||Parroquia San Benito de Palermo|parroquia|La Democracia|Escuintla|||
ESC-007||Parroquia San Diego de Alcalá|parroquia|La Gomera|Escuintla|||
ESC-008||Parroquia San Lorenzo Diácono y Mártir|parroquia|Guanagazapa|Escuintla|||
ESC-009||Parroquia San Rafael Arcángel|parroquia|Iztapa|Escuintla|||
ESC-010||Parroquia Nuestra Señora de Candelaria|parroquia|Masagua|Escuintla|||
ESC-011||Parroquia La Inmaculada Concepción|parroquia|Nueva Concepción|Escuintla|||
ESC-012||Cuasiparroquia San Francisco de Asís|cuasiparroquia|Nueva Concepción|Escuintla|||
ESC-013||Parroquia San Cristóbal|parroquia|Palín|Escuintla|||
ESC-014||Parroquia San José|parroquia|San José|Escuintla|Puerto San José||Conocida como Puerto San José.
ESC-015||Parroquia Santa Lucía Virgen y Mártir|parroquia|Santa Lucía Cotzumalguapa|Escuintla|||
ESC-016||Parroquia San Vicente Mártir|parroquia|San Vicente Pacaya|Escuintla|||
ESC-017||Parroquia Santa Catalina de Alejandría|parroquia|Siquinalá|Escuintla|||
ESC-018||Parroquia Sagrado Corazón de Jesús|parroquia|Tiquisate|Escuintla|||
# Diócesis de Jalapa (18)
JAL-001||Parroquia Nuestra Señora de la Expectación|catedral|Jalapa|Jalapa|||Catedral, La Montaña.
JAL-002||Parroquia Nuestra Señora del Carmen|parroquia|Jalapa|Jalapa|||Conocida como El Carmen.
JAL-003||Parroquia Sagrado Corazón de Jesús|parroquia|Jalapa|Jalapa|||Conocida como El Predio.
JAL-004||Parroquia San Pedro Apóstol|parroquia|San Pedro Pinula|Jalapa|||
JAL-005||Parroquia San Carlos|parroquia|San Carlos Alzatate|Jalapa|||Viene de una lista antigua: confirmar que siga vigente.
JAL-006||Parroquia San Luis Rey de Francia|parroquia|San Luis Jilotepeque|Jalapa|||Viene de una lista antigua: confirmar que siga vigente.
JAL-007||Parroquia Santiago Apóstol|parroquia|Mataquescuintla|Jalapa|||Viene de una lista antigua: confirmar que siga vigente.
JAL-008||Parroquia Nuestra Señora de Concepción|parroquia|Monjas|Jalapa|||Viene de una lista antigua: confirmar que siga vigente.
JAL-009||Parroquia Santo Cristo de Esquipulas|parroquia|Guastatoya|El Progreso|||
JAL-010||Parroquia Nuestra Señora del Rosario|parroquia|Sanarate|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-011||Parroquia San Agustín Obispo|parroquia|San Agustín Acasaguastlán|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-012||Parroquia San José Obrero|parroquia|San Agustín Acasaguastlán|El Progreso|El Rancho||Conocida como El Rancho. Viene de una lista antigua: confirmar que siga vigente.
JAL-013||Parroquia Nuestra Señora de la Merced|parroquia|Sansare|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-014||Parroquia San Antonio de Padua|parroquia|San Antonio La Paz|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-015||Parroquia San Vicente Ferrer|parroquia|San Antonio La Paz|El Progreso|Aldea Agua Caliente||Conocida como Agua Caliente. Viene de una lista antigua: confirmar que siga vigente.
JAL-016||Parroquia La Sagrada Familia|parroquia|El Jícaro|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-017||Parroquia Inmaculada Concepción de María|parroquia|Morazán|El Progreso|||Viene de una lista antigua: confirmar que siga vigente.
JAL-018||Parroquia Nuestra Señora del Carmen|parroquia||El Progreso|||Por confirmar: el municipio. Viene de una lista antigua: confirmar que siga vigente.
# Diócesis de San Francisco de Asís de Jutiapa (11)
JUT-001||Parroquia San Cristóbal|catedral|Jutiapa|Jutiapa|||Catedral.
JUT-002||Parroquia San Juan Bautista|parroquia|Moyuta|Jutiapa|||
JUT-003||Parroquia Nuestra Señora de Lourdes|parroquia|El Progreso|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-004||Parroquia Nuestra Señora de la Asunción|parroquia|Asunción Mita|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-005||Parroquia Santa Catarina|parroquia|Santa Catarina Mita|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-006||Parroquia Santo Tomás Apóstol|parroquia|Jalpatagua|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-007||Parroquia San José|parroquia|El Adelanto|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-008||Parroquia San Pedro Apóstol|parroquia|Conguaco|Jutiapa|||Viene de una lista antigua: confirmar que siga vigente.
JUT-009||Parroquia de Atescatempa|parroquia|Atescatempa|Jutiapa|||Por confirmar: el nombre. Viene de una lista antigua: confirmar que siga vigente.
JUT-010||Parroquia de Comapa|parroquia|Comapa|Jutiapa|||Por confirmar: el nombre. Viene de una lista antigua: confirmar que siga vigente.
JUT-011||Parroquia de Yupiltepeque|parroquia|Yupiltepeque|Jutiapa|||Por confirmar: el nombre. Viene de una lista antigua: confirmar que siga vigente.
# Diócesis de Santa Rosa de Lima (7)
ROS-001||Parroquia Niño Dios|catedral|Cuilapa|Santa Rosa|||Catedral.
ROS-002||Parroquia Cristo Rey|parroquia|Nueva Santa Rosa|Santa Rosa|||
ROS-003||Parroquia San Miguel Arcángel|parroquia|Taxisco|Santa Rosa|||
ROS-004||Parroquia Santa Cruz|parroquia|Chiquimulilla|Santa Rosa|||Viene de una lista antigua: confirmar que siga vigente.
ROS-005||Parroquia Nuestra Señora de la Asunción|parroquia|Guazacapán|Santa Rosa|||Viene de una lista antigua: confirmar que siga vigente.
ROS-006||Parroquia San Rafael|parroquia|San Rafael Las Flores|Santa Rosa|||Viene de una lista antigua: confirmar que siga vigente.
ROS-007||Parroquia Santa Rosa de Lima|parroquia|Santa Rosa de Lima|Santa Rosa|||Viene de una lista antigua: confirmar que siga vigente.
# Diócesis de La Verapaz (34)
VER-001|VER-D01|Parroquia Santo Domingo de Guzmán|catedral|Cobán|Alta Verapaz|2a. Avenida 1-18, zona 3||Catedral.
VER-002|VER-D01|Parroquia San Martín de Porres|parroquia|Cobán|Alta Verapaz|2a. Calle 9-11, zona 2||
VER-003|VER-D02|Parroquia El Calvario|parroquia|Cobán|Alta Verapaz|7a. Avenida 3-45, zona 1||
VER-004|VER-D02|Parroquia San Marcos|parroquia|Cobán|Alta Verapaz|9a. Avenida 4-55, zona 4||También forma parte de la Zona Urbana.
VER-005|VER-D02|Parroquia Señor de Esquipulas|parroquia|Cobán|Alta Verapaz|5a. Calle 9-11, zona 12||Conocida como El Esfuerzo. También forma parte de la Zona Urbana.
VER-006|VER-D02|Parroquia San Juan Bautista|parroquia|San Juan Chamelco|Alta Verapaz|||También forma parte de la Zona Urbana.
VER-007|VER-D02|Parroquia San Pedro Apóstol|parroquia|San Pedro Carchá|Alta Verapaz|5a. Calle 7-68, zona 1||También forma parte de la Zona Urbana.
VER-008|VER-D03|Parroquia San Antonio de Padua|parroquia|Senahú|Alta Verapaz|||
VER-009|VER-D03|Parroquia Santa Rosa de Lima|parroquia|Panzós|Alta Verapaz|||
VER-010|VER-D03|Cuasiparroquia San Marcos|cuasiparroquia|Panzós|Alta Verapaz|Telemán||Conocida como Telemán.
VER-011|VER-D03|Parroquia Santa Catalina Mártir|parroquia|Santa Catalina La Tinta|Alta Verapaz|||
VER-012|VER-D03|Parroquia San Miguel Arcángel|parroquia|Tucurú|Alta Verapaz|||
VER-013|VER-D04|Parroquia Santa María del Rosario|parroquia|Cahabón|Alta Verapaz|||
VER-014|VER-D04|Parroquia San Agustín|parroquia|Lanquín|Alta Verapaz|||
VER-015|VER-D04|Cuasiparroquia San José|cuasiparroquia|San Pedro Carchá|Alta Verapaz|Campur||Conocida como Campur.
VER-016|VER-D05|Parroquia San Agustín|parroquia|Chahal|Alta Verapaz|||
VER-017|VER-D05|Parroquia San Isidro|parroquia|Fray Bartolomé de las Casas|Alta Verapaz|Boloncó||Conocida como Boloncó.
VER-018|VER-D05|Parroquia Santa Cruz|parroquia|Fray Bartolomé de las Casas|Alta Verapaz|||
VER-019|VER-D05|Parroquia El Espíritu Santo|parroquia|Chisec|Alta Verapaz|||
VER-020|VER-D05|Parroquia María Auxiliadora|parroquia|Raxruhá|Alta Verapaz|||
VER-021|VER-D06|Parroquia San Cristóbal|parroquia|San Cristóbal Verapaz|Alta Verapaz|||También forma parte de la Zona Urbana.
VER-022|VER-D06|Parroquia Santa María de la Asunción|parroquia|Tactic|Alta Verapaz|||También forma parte de la Zona Urbana.
VER-023|VER-D06|Parroquia Santa Cruz|parroquia|Santa Cruz Verapaz|Alta Verapaz|||También forma parte de la Zona Urbana.
VER-024|VER-D06|Parroquia San Pablo|parroquia|Tamahú|Alta Verapaz|||
VER-025|VER-D06|Parroquia San Antonio de Padua|parroquia|Purulhá|Baja Verapaz|5a. Avenida 2-83, zona 1||También forma parte de la Zona Urbana.
VER-026|VER-D07|Parroquia San Mateo Apóstol|parroquia|Salamá|Baja Verapaz|7a. Calle 8-61, zona 1||
VER-027|VER-D07|Parroquia San Jerónimo|parroquia|San Jerónimo|Baja Verapaz|||
VER-028|VER-D07|Parroquia Inmaculada Concepción de María|parroquia|Santa Cruz El Chol|Baja Verapaz|||
VER-029|VER-D07|Parroquia San Miguel Arcángel|parroquia|San Miguel Chicaj|Baja Verapaz|||
VER-030|VER-D07|Parroquia San Pablo Apóstol|parroquia|Rabinal|Baja Verapaz|2a. Avenida 1-55, zona 4||
VER-031|VER-D07|Parroquia Santiago Apóstol|parroquia|Cubulco|Baja Verapaz|Barrio Santiago||
VER-032|VER-D07|Parroquia Cristo Negro de Esquipulas|parroquia|Granados|Baja Verapaz|||
VER-033||Capellanía San Francisco Javier|capilla|Cobán|Alta Verapaz|Barrio Las Casas, zona 8||
VER-034||Cuasiparroquia Santa María de los Mártires|cuasiparroquia||Alta Verapaz|Salawin||Conocida como Salawin. Por confirmar: el municipio.
# Diócesis de Zacapa (24)
ZAC-001||Parroquia San Pedro Apóstol|catedral|Zacapa|Zacapa|||Catedral.
ZAC-002||Parroquia Santa María de la Cruz|parroquia|Zacapa|Zacapa|||
ZAC-003||Cuasiparroquia San Francisco Javier|cuasiparroquia|Zacapa|Zacapa|||
ZAC-004||Parroquia San Miguel Arcángel|parroquia|Gualán|Zacapa|||
ZAC-005||Parroquia Nuestra Señora de Candelaria|parroquia|Teculután|Zacapa|||
ZAC-006||Parroquia Nuestra Señora de Candelaria|parroquia|Río Hondo|Zacapa|||
ZAC-007||Parroquia San Juan Bautista|parroquia|Usumatlán|Zacapa|||
ZAC-008||Parroquia Santa Cecilia|parroquia|Estanzuela|Zacapa|||
ZAC-009||Parroquia Santa Rosa de Lima|parroquia|Huité|Zacapa|||
ZAC-010||Parroquia San Jorge|parroquia|San Jorge|Zacapa|||
ZAC-011||Parroquia San Sebastián|parroquia|Cabañas|Zacapa|||
ZAC-012||Parroquia San Francisco de Asís|parroquia|La Unión|Zacapa|||
ZAC-013||Parroquia San Diego|parroquia|San Diego|Zacapa|||
ZAC-014||Parroquia La Asunción|parroquia|Chiquimula|Chiquimula|||
ZAC-015||Parroquia San Francisco de Asís|parroquia|Chiquimula|Chiquimula|||
ZAC-016||Parroquia San Juan Bautista|parroquia|San Juan Ermita|Chiquimula|||
ZAC-017||Parroquia Santa María Madre de Dios|parroquia|Olopa|Chiquimula|||
ZAC-018||Parroquia San José|parroquia|San José La Arada|Chiquimula|||
ZAC-019||Parroquia Santiago Apóstol|parroquia|Jocotán|Chiquimula|||
ZAC-020||Parroquia San Ildefonso|parroquia|Ipala|Chiquimula|||
ZAC-021||Parroquia San Juan Bautista|parroquia|Camotán|Chiquimula|||
ZAC-022||Parroquia San Jacinto|parroquia|San Jacinto|Chiquimula|||
ZAC-023||Parroquia San Francisco de Asís|parroquia|Quezaltepeque|Chiquimula|||
ZAC-024||Parroquia Inmaculada Concepción de María|parroquia|Concepción Las Minas|Chiquimula|||
# Prelatura de Santo Cristo de Esquipulas (2)
ESQ-001||Basílica del Cristo Negro de Esquipulas|basilica|Esquipulas|Chiquimula|||Conocida como Señor de Esquipulas.
ESQ-002||Parroquia Santiago|parroquia|Esquipulas|Chiquimula|||
# Vicariato Apostólico de Petén (4)
PET-001||Parroquia Nuestra Señora de los Remedios y San Pablo Itzá|catedral|Flores|Petén|||Catedral.
PET-002||Parroquia San Antonio de Padua|parroquia|Sayaxché|Petén|||
PET-003||Parroquia San Pedro de Verona|parroquia|Poptún|Petén|||
PET-004||Parroquia Nuestra Señora de los Dolores|parroquia|Dolores|Petén|||Por confirmar: el nombre.
# Vicariato Apostólico de Izabal (14)
IZA-001||Parroquia Inmaculada Concepción de María|catedral|Puerto Barrios|Izabal|||Catedral.
IZA-002||Parroquia San José|parroquia|Morales|Izabal|||
IZA-003||Parroquia Santa Teresita|parroquia|Morales|Izabal|Bananera||Conocida como Bananera.
IZA-004||Parroquia Sagrado Corazón de Jesús|parroquia|Los Amates|Izabal|Quiriguá||Conocida como Quiriguá.
IZA-005||Parroquia San Antonio María Claret|parroquia|Livingston|Izabal|Río Dulce||Conocida como Río Dulce.
IZA-006||Parroquia Nuestra Señora del Rosario|parroquia|Livingston|Izabal|||
IZA-007||Parroquia Espíritu Santo|parroquia||Izabal|||Por confirmar: el municipio.
IZA-008||Parroquia Santo Tomás de Aquino|parroquia||Izabal|||Por confirmar: el municipio.
IZA-009||Parroquia Nuestra Señora de Fátima|parroquia||Izabal|||Por confirmar: el municipio.
IZA-010||Parroquia San Isidro Labrador|parroquia||Izabal|||Por confirmar: el municipio.
IZA-011||Parroquia San Luis Gonzaga|parroquia||Izabal|||Por confirmar: el municipio.
IZA-012||Parroquia Santa Cruz|parroquia||Izabal|||Por confirmar: el municipio.
IZA-013||Parroquia San Pedro Apóstol|parroquia||Izabal|||Por confirmar: el municipio.
IZA-014||Parroquia San Antonio de Padua|parroquia||Izabal|||Por confirmar: el municipio.
$datos$;
  c text[]; dio bigint; vic bigint; dec bigint; previo bigint; nuevas int := 0; tabla text;
begin
  -- La carga no llena la auditoría con cientos de renglones: al final se anota uno solo
  foreach tabla in array array['diocesis','vicarias','decanatos','parroquias'] loop execute format('alter table public.%I disable trigger z_auditar', tabla); end loop;

  for c in select string_to_array(l, '|') from regexp_split_to_table(t_diocesis, '\r?\n') with ordinality x(l, n) where l <> '' order by n loop
    if not exists (select 1 from public.diocesis where codigo = c[1]) then
      select min(id) into previo from public.diocesis where codigo is null and public.sin_tildes(nombre) in (public.sin_tildes(c[2]), replace(public.sin_tildes(c[2]), 'santiago de ', ''));
      if previo is null then insert into public.diocesis (codigo, nombre, tipo) values (c[1], c[2], c[3]);
      else update public.diocesis set codigo = c[1] where id = previo; end if;
    end if;
    update public.diocesis d set arquidiocesis_superior_id = coalesce(d.arquidiocesis_superior_id, (select s.id from public.diocesis s where s.codigo = c[4])), region = coalesce(d.region, nullif(c[5], '')),
      direccion = coalesce(d.direccion, nullif(c[6], '')), telefono = coalesce(d.telefono, nullif(c[7], '')), sitio_web = coalesce(d.sitio_web, nullif(c[8], '')),
      fecha_ereccion = coalesce(d.fecha_ereccion, nullif(c[9], '')::date), observaciones = coalesce(d.observaciones, nullif(c[10], '')) where d.codigo = c[1];
  end loop;

  for c in select string_to_array(l, '|') from regexp_split_to_table(t_vicarias, '\r?\n') l where l <> '' loop
    select id into dio from public.diocesis where codigo = split_part(c[1], '-', 1);
    if not exists (select 1 from public.vicarias where codigo = c[1]) then
      update public.vicarias set codigo = c[1] where diocesis_id = dio and codigo is null and public.sin_tildes(nombre) = public.sin_tildes(c[2]);
      if not found then insert into public.vicarias (codigo, diocesis_id, nombre) values (c[1], dio, c[2]); end if;
    end if;
  end loop;

  for c in select string_to_array(l, '|') from regexp_split_to_table(t_decanatos, '\r?\n') l where l <> '' loop
    select id into dio from public.diocesis where codigo = split_part(c[1], '-', 1);
    if not exists (select 1 from public.decanatos where codigo = c[1]) then
      update public.decanatos set codigo = c[1] where diocesis_id = dio and codigo is null and public.sin_tildes(nombre) = public.sin_tildes(c[2]);
      if not found then insert into public.decanatos (codigo, diocesis_id, nombre, vicaria_id) values (c[1], dio, c[2], (select id from public.vicarias where codigo = nullif(c[3], ''))); end if;
    end if;
  end loop;

  for c in select string_to_array(l, '|') from regexp_split_to_table(t_parroquias, '\r?\n') with ordinality x(l, n) where l <> '' and l not like '#%' order by n loop
    if exists (select 1 from public.parroquias where codigo = c[1]) then continue; end if;
    select id into dio from public.diocesis where codigo = split_part(c[1], '-', 1);
    -- ¿Ya la habías creado a mano? Entonces se reconoce y se respeta
    select min(id) into previo from public.parroquias where diocesis_id = dio and codigo is null
      and regexp_replace(public.sin_tildes(nombre), '^parroquia (de )?', '') = regexp_replace(public.sin_tildes(c[3]), '^parroquia (de )?', '')
      and (municipio is null or c[5] = '' or public.sin_tildes(municipio) = public.sin_tildes(c[5]));
    if previo is not null then
      update public.parroquias set codigo = c[1], municipio = coalesce(municipio, nullif(c[5], '')), departamento = coalesce(departamento, nullif(c[6], '')),
        direccion = coalesce(direccion, nullif(c[7], '')), telefono = coalesce(telefono, nullif(c[8], '')) where id = previo;
    else
      select id into dec from public.decanatos where codigo = nullif(c[2], '');
      insert into public.parroquias (codigo, nombre, tipo, diocesis_id, decanato_id, municipio, departamento, direccion, telefono, observaciones, activo)
      values (c[1], c[3], c[4], dio, dec, nullif(c[5], ''), nullif(c[6], ''), nullif(c[7], ''), nullif(c[8], ''), nullif(c[9], ''), false);
      nuevas := nuevas + 1;
    end if;
  end loop;

  -- Municipios para el autocompletado. Los que se repiten en dos departamentos se omiten para no llenar el equivocado
  insert into public.lugares (campo, valor, departamento)
  select 'municipio', min(p.municipio), min(p.departamento) from public.parroquias p where p.codigo is not null and p.municipio is not null and p.departamento is not null
    and p.municipio not in ('La Democracia','La Libertad','San José','San Lorenzo','Santa Bárbara','San Pedro Sacatepéquez','El Progreso')
    and not exists (select 1 from public.lugares l where l.campo = 'municipio' and public.sin_tildes(l.valor) = public.sin_tildes(p.municipio))
  group by public.sin_tildes(p.municipio) having count(distinct p.departamento) = 1;

  foreach tabla in array array['diocesis','vicarias','decanatos','parroquias'] loop execute format('alter table public.%I enable trigger z_auditar', tabla); end loop;
  if nuevas > 0 then perform privado.anotar('CREATE', 'parroquias', null, null, null, jsonb_build_object('carga', 'Directorio de la Iglesia en Guatemala', 'parroquias_agregadas', nuevas)); end if;
end $carga$;

notify pgrst, 'reload schema';
commit;

-- Resumen: qué quedó en tu base. "Según el anuario" es cuántas parroquias reporta cada diócesis; si la lista tiene menos, faltan por agregar
select d.nombre as "Jurisdicción", count(p.id) as "En la lista", count(p.id) filter (where p.activo) as "Habilitadas", a.total as "Según el anuario",
  greatest(a.total - count(p.id), 0) as "Faltan"
from public.diocesis d left join public.parroquias p on p.diocesis_id = d.id
left join (values ('QUI',32), ('MAR',30), ('REU',25), ('ESC',19), ('JAL',21), ('JUT',16), ('ROS',24), ('VER',37), ('ZAC',24), ('ESQ',6), ('PET',18), ('IZA',19)) a(codigo, total) on a.codigo = d.codigo
group by d.id, d.nombre, a.total order by d.id;
