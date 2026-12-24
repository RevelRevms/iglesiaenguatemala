-- =====================================================================
-- 04. Vistas y funciones que usan las pantallas
-- Las vistas respetan las reglas de acceso de quien consulta (security_invoker)
-- =====================================================================
create function privado.fecha_larga(f date) returns text language sql immutable set search_path = '' as $$
  select extract(day from f)::int || ' de ' || (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from f)::int] || ' de ' || extract(year from f)::int
$$;
create function privado.edad(nac date, a date) returns int language sql immutable set search_path = '' as
$$ select extract(year from age(a, nac))::int $$;

create view public.v_clerigos with (security_invoker = true) as
select c.*, c.nombres || ' ' || c.apellidos as nombre_completo, d.nombre as diocesis_nombre, p.nombre as parroquia_nombre,
       public.sin_tildes(c.nombres || ' ' || c.apellidos) as busqueda
from public.clerigos c left join public.diocesis d on d.id = c.diocesis_id left join public.parroquias p on p.id = c.parroquia_actual_id;

create view public.v_parroquias with (security_invoker = true) as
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

create view public.v_diocesis with (security_invoker = true) as
select d.id, d.nombre, d.tipo, d.arquidiocesis_superior_id, d.pais, d.region, d.obispo_actual_id, d.direccion, d.telefono, d.email, d.sitio_web, d.fecha_ereccion,
       d.activo, d.observaciones, d.creado_en, d.actualizado_en, s.nombre as superior_nombre, c.nombres || ' ' || c.apellidos as obispo_nombre,
       (select count(*) from public.parroquias p where p.diocesis_id = d.id) as parroquias,
       (select count(*) from public.parroquias p where p.diocesis_id = d.id and p.activo) as habilitadas
from public.diocesis d left join public.diocesis s on s.id = d.arquidiocesis_superior_id left join public.clerigos c on c.id = d.obispo_actual_id;
create view public.v_vicarias with (security_invoker = true) as
select v.id, v.diocesis_id, v.nombre, v.vicario_id, v.activo, v.observaciones, v.creado_en, v.actualizado_en, d.nombre as diocesis_nombre, c.nombres || ' ' || c.apellidos as vicario_nombre,
       (select count(*) from public.parroquias p where p.vicaria_id = v.id) as parroquias,
       (select count(*) from public.parroquias p where p.vicaria_id = v.id and p.activo) as habilitadas
from public.vicarias v join public.diocesis d on d.id = v.diocesis_id left join public.clerigos c on c.id = v.vicario_id;
create view public.v_decanatos with (security_invoker = true) as
select k.id, k.diocesis_id, k.vicaria_id, k.nombre, k.decano_id, k.activo, k.observaciones, k.creado_en, k.actualizado_en, d.nombre as diocesis_nombre, v.nombre as vicaria_nombre, c.nombres || ' ' || c.apellidos as decano_nombre,
       (select count(*) from public.parroquias p where p.decanato_id = k.id) as parroquias,
       (select count(*) from public.parroquias p where p.decanato_id = k.id and p.activo) as habilitadas
from public.decanatos k join public.diocesis d on d.id = k.diocesis_id left join public.vicarias v on v.id = k.vicaria_id left join public.clerigos c on c.id = k.decano_id;

create view public.v_feligreses with (security_invoker = true) as
select f.*, f.nombres || ' ' || f.apellidos as nombre_completo,
       pa.nombres || ' ' || pa.apellidos as padre_nombre, pa.documento_identidad as padre_documento,
       ma.nombres || ' ' || ma.apellidos as madre_nombre, ma.documento_identidad as madre_documento,
       p.nombre as parroquia_nombre, nullif(concat_ws(', ', o.nombre, o.municipio), '') as parroquia_origen_nombre
from public.feligreses f
left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id
join public.parroquias p on p.id = f.parroquia_id left join public.parroquias o on o.id = f.parroquia_origen_id;

create view public.v_bautismos with (security_invoker = true) as
select b.*, b.fecha_bautismo as fecha, b.hora_bautismo as hora,
       f.nombres || ' ' || f.apellidos as feligres_nombre, f.sexo, f.fecha_nacimiento as feligres_fecha_nacimiento, f.documento_identidad as feligres_documento,
       pa.nombres || ' ' || pa.apellidos as padre_nombre, ma.nombres || ' ' || ma.apellidos as madre_nombre,
       c.nombres || ' ' || c.apellidos as celebrante_nombre, c.cargo as celebrante_cargo, k.nombres || ' ' || k.apellidos as parroco_nombre,
       p.nombre as parroquia_nombre, po.nombres || ' ' || po.apellidos as padrino_nombre, mo.nombres || ' ' || mo.apellidos as madrina_nombre,
       public.sin_tildes(f.nombres || ' ' || f.apellidos || ' ' || b.libro_numero || '/' || b.folio_numero || '/' || b.partida_numero) as busqueda
from public.bautismos b join public.feligreses f on f.id = b.feligres_id
left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id
join public.clerigos c on c.id = b.celebrante_id join public.clerigos k on k.id = b.parroco_cargo_id join public.parroquias p on p.id = b.parroquia_id
left join public.feligreses po on po.id = b.padrino_id left join public.feligreses mo on mo.id = b.madrina_id;

create view public.v_confirmaciones with (security_invoker = true) as
select b.*, b.fecha_confirmacion as fecha, b.hora_confirmacion as hora,
       f.nombres || ' ' || f.apellidos as feligres_nombre, f.sexo, f.fecha_nacimiento as feligres_fecha_nacimiento, f.documento_identidad as feligres_documento,
       pa.nombres || ' ' || pa.apellidos as padre_nombre, ma.nombres || ' ' || ma.apellidos as madre_nombre,
       c.nombres || ' ' || c.apellidos as celebrante_nombre, c.cargo as celebrante_cargo, k.nombres || ' ' || k.apellidos as parroco_nombre,
       p.nombre as parroquia_nombre, po.nombres || ' ' || po.apellidos as padrino_nombre, mo.nombres || ' ' || mo.apellidos as madrina_nombre,
       public.sin_tildes(f.nombres || ' ' || f.apellidos || ' ' || b.libro_numero || '/' || b.folio_numero || '/' || b.partida_numero) as busqueda
from public.confirmaciones b join public.feligreses f on f.id = b.feligres_id
left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id
join public.clerigos c on c.id = b.celebrante_id join public.clerigos k on k.id = b.parroco_cargo_id join public.parroquias p on p.id = b.parroquia_id
left join public.feligreses po on po.id = b.padrino_id left join public.feligreses mo on mo.id = b.madrina_id;

-- Nombre y documento juntos, como se muestran en Matrimonios
create function public.nombre_doc(f public.feligreses) returns text language sql immutable set search_path = '' as
$$ select f.nombres || ' ' || f.apellidos || coalesce(' - ' || f.documento_identidad, '') $$;

create view public.v_bodas with (security_invoker = true) as
select b.*, b.fecha_boda as fecha, b.hora_boda as hora,
       e.nombres || ' ' || e.apellidos as esposo_nombre, a.nombres || ' ' || a.apellidos as esposa_nombre,
       e.documento_identidad as esposo_documento, a.documento_identidad as esposa_documento,
       e.fecha_nacimiento as esposo_fecha_nacimiento, a.fecha_nacimiento as esposa_fecha_nacimiento,
       public.nombre_doc(pe) as padre_esposo_nombre, public.nombre_doc(me) as madre_esposo_nombre,
       public.nombre_doc(pa) as padre_esposa_nombre, public.nombre_doc(ma) as madre_esposa_nombre,
       public.nombre_doc(t1) as testigo1_nombre, public.nombre_doc(t2) as testigo2_nombre,
       c.nombres || ' ' || c.apellidos as celebrante_nombre, c.cargo as celebrante_cargo, k.nombres || ' ' || k.apellidos as parroco_nombre,
       p.nombre as parroquia_nombre,
       public.sin_tildes(e.nombres || ' ' || e.apellidos || ' ' || a.nombres || ' ' || a.apellidos || ' ' || b.libro_numero || '/' || b.folio_numero || '/' || b.partida_numero) as busqueda
from public.bodas b join public.feligreses e on e.id = b.esposo_id join public.feligreses a on a.id = b.esposa_id
left join public.feligreses pe on pe.id = b.padre_esposo_id left join public.feligreses me on me.id = b.madre_esposo_id
left join public.feligreses pa on pa.id = b.padre_esposa_id left join public.feligreses ma on ma.id = b.madre_esposa_id
join public.feligreses t1 on t1.id = b.testigo1_id join public.feligreses t2 on t2.id = b.testigo2_id
join public.clerigos c on c.id = b.celebrante_id join public.clerigos k on k.id = b.parroco_cargo_id join public.parroquias p on p.id = b.parroquia_id;

create view public.v_constancias with (security_invoker = true) as
select c.*, p.nombre as parroquia_nombre, public.sin_tildes(c.descripcion || ' ' || c.nombre_archivo) as busqueda
from public.constancias c join public.parroquias p on p.id = c.parroquia_id;

create view public.v_auditoria with (security_invoker = true) as
select a.*, p.nombre as parroquia_nombre from public.auditoria a left join public.parroquias p on p.id = a.parroquia_id;

create view public.v_usuarios with (security_invoker = true) as
select u.*, public.sin_tildes(u.nombre_completo || ' ' || u.username) as busqueda, privado.gestiona_usuario(u.id) as gestionable,
  coalesce((select jsonb_agg(jsonb_build_object('cargo', a.cargo, 'cargo_nombre', c.nombre, 'ambito', c.ambito,
      'lugar_id', coalesce(a.diocesis_id, a.vicaria_id, a.decanato_id, a.parroquia_id),
      'lugar', coalesce(d.nombre, v.nombre, k.nombre, p.nombre)) order by c.orden, a.id)
    from public.asignaciones a join public.cargos c on c.cargo = a.cargo
    left join public.diocesis d on d.id = a.diocesis_id left join public.vicarias v on v.id = a.vicaria_id
    left join public.decanatos k on k.id = a.decanato_id left join public.parroquias p on p.id = a.parroquia_id
    where a.usuario_id = u.id), '[]') as asignaciones
from public.usuarios u;

-- Los tres libros con las mismas columnas, para tablero y reportes
create view public.v_sacramentos with (security_invoker = true) as
select 'bautismo' as tipo, b.id, b.fecha_bautismo as fecha, b.libro_numero, b.folio_numero, b.partida_numero, f.nombres || ' ' || f.apellidos as nombre,
  f.sexo, f.municipio, privado.edad(f.fecha_nacimiento, b.fecha_bautismo) as edad, null::int as edad_esposa, f.fecha_nacimiento, b.parroquia_id, p.nombre as parroquia,
  b.celebrante_id, c.nombres || ' ' || c.apellidos as celebrante, nullif(concat_ws(' / ', po.nombres || ' ' || po.apellidos, mo.nombres || ' ' || mo.apellidos), '') as acompanantes,
  null::text as regimen, b.creado_en
from public.bautismos b join public.feligreses f on f.id = b.feligres_id join public.parroquias p on p.id = b.parroquia_id join public.clerigos c on c.id = b.celebrante_id
left join public.feligreses po on po.id = b.padrino_id left join public.feligreses mo on mo.id = b.madrina_id where b.anulado_en is null
union all
select 'confirmacion', b.id, b.fecha_confirmacion, b.libro_numero, b.folio_numero, b.partida_numero, f.nombres || ' ' || f.apellidos,
  f.sexo, f.municipio, privado.edad(f.fecha_nacimiento, b.fecha_confirmacion), null, f.fecha_nacimiento, b.parroquia_id, p.nombre,
  b.celebrante_id, c.nombres || ' ' || c.apellidos, nullif(concat_ws(' / ', po.nombres || ' ' || po.apellidos, mo.nombres || ' ' || mo.apellidos), ''), null, b.creado_en
from public.confirmaciones b join public.feligreses f on f.id = b.feligres_id join public.parroquias p on p.id = b.parroquia_id join public.clerigos c on c.id = b.celebrante_id
left join public.feligreses po on po.id = b.padrino_id left join public.feligreses mo on mo.id = b.madrina_id where b.anulado_en is null
union all
select 'boda', b.id, b.fecha_boda, b.libro_numero, b.folio_numero, b.partida_numero, e.nombres || ' ' || e.apellidos || ' y ' || a.nombres || ' ' || a.apellidos,
  null, e.municipio, privado.edad(e.fecha_nacimiento, b.fecha_boda), privado.edad(a.fecha_nacimiento, b.fecha_boda), null, b.parroquia_id, p.nombre,
  b.celebrante_id, c.nombres || ' ' || c.apellidos, t1.nombres || ' ' || t1.apellidos || ' / ' || t2.nombres || ' ' || t2.apellidos, b.regimen_matrimonial, b.creado_en
from public.bodas b join public.feligreses e on e.id = b.esposo_id join public.feligreses a on a.id = b.esposa_id join public.parroquias p on p.id = b.parroquia_id
join public.clerigos c on c.id = b.celebrante_id join public.feligreses t1 on t1.id = b.testigo1_id join public.feligreses t2 on t2.id = b.testigo2_id where b.anulado_en is null;

-- ---------------------------------------------------------------------
-- SESIÓN
-- ---------------------------------------------------------------------
create function public.mi_sesion() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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

create function public.registrar_acceso(p_accion text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if privado.usuario() is null then return; end if;
  if p_accion = 'LOGIN' then update public.usuarios set ultimo_acceso = now() where id = auth.uid();
  elsif p_accion <> 'LOGOUT' then raise exception 'Acción no válida'; end if;
  -- Si solo trabaja en una parroquia, su administrador también ve cuándo entró
  perform privado.anotar(p_accion, null, null, (select min(a.parroquia_id) from public.asignaciones a where a.usuario_id = auth.uid()
    having count(distinct a.parroquia_id) = 1 and count(*) = count(a.parroquia_id)), null, null);
end $$;

create function public.clave_cambiada() returns void language sql security definer set search_path = '' as
$$ update public.usuarios set debe_cambiar_clave = false where id = privado.usuario() $$;

-- ---------------------------------------------------------------------
-- BÚSQUEDAS
-- ---------------------------------------------------------------------
-- Encuentra las palabras en cualquier orden y sin importar tildes

create function public.buscar_feligreses(q text, p_limite int default 12)
returns table (id bigint, nombre_completo text, documento_identidad text, fecha_nacimiento date, sexo text, padre_nombre text, madre_nombre text, parroquia_nombre text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare t text := public.sin_tildes(trim(q)); palabras text[];
begin
  if length(t) < 2 then return; end if;
  -- Todas las palabras escritas deben estar, en cualquier orden y sin importar tildes
  select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%') into palabras from unnest(string_to_array(t, ' ')) w where w <> '';
  return query
  select f.id, f.nombres || ' ' || f.apellidos, f.documento_identidad, f.fecha_nacimiento, f.sexo,
         pa.nombres || ' ' || pa.apellidos, ma.nombres || ' ' || ma.apellidos, p.nombre
  from (select * from public.feligreses x where x.busqueda like all (palabras)
        order by strpos(x.busqueda, t) = 1 desc, x.apellidos, x.nombres limit least(greatest(p_limite, 1), 30)) f
  left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id
  join public.parroquias p on p.id = f.parroquia_id
  order by strpos(f.busqueda, t) = 1 desc, f.apellidos, f.nombres;
end $$;

-- Antes de crear a alguien, avisa si ya existe (para no duplicar fichas entre parroquias)
create function public.posibles_duplicados(p_nombres text, p_apellidos text, p_nacimiento date default null, p_excluir bigint default null)
returns table (id bigint, nombre_completo text, documento_identidad text, fecha_nacimiento date, sexo text, padre_nombre text, madre_nombre text, parroquia_nombre text)
language sql stable set search_path = '' as $$
  with b as (select public.sin_tildes(trim(p_nombres) || ' ' || trim(p_apellidos)) t)
  select f.id, f.nombres || ' ' || f.apellidos, f.documento_identidad, f.fecha_nacimiento, f.sexo, pa.nombres || ' ' || pa.apellidos, ma.nombres || ' ' || ma.apellidos, p.nombre
  from b, public.feligreses f left join public.feligreses pa on pa.id = f.padre_id left join public.feligreses ma on ma.id = f.madre_id join public.parroquias p on p.id = f.parroquia_id
  where f.busqueda operator(extensions.%) b.t and f.id is distinct from p_excluir
    and extensions.similarity(public.sin_tildes(f.nombres || ' ' || f.apellidos), b.t) >= case when f.fecha_nacimiento = p_nacimiento then 0.45 else 0.7 end
    and (p_nacimiento is null or f.fecha_nacimiento is null or abs(f.fecha_nacimiento - p_nacimiento) < 366)
  order by extensions.similarity(f.busqueda, b.t) desc limit 5
$$;

create function public.sugerencias(p_campo text, q text) returns setof text language plpgsql stable set search_path = '' as $$
begin
  if p_campo not in ('lugar_nacimiento','aldea','municipio','departamento') then raise exception 'Campo no permitido'; end if;
  return query execute format('select v from (select distinct on (public.sin_tildes(v)) v from (
      select %1$I v from public.feligreses where %1$I is not null %2$s) x where strpos(public.sin_tildes(v), public.sin_tildes($1)) > 0 order by public.sin_tildes(v), v) y
    order by strpos(public.sin_tildes(v), public.sin_tildes($1)) = 1 desc, v limit 12', p_campo,
    case when p_campo in ('municipio','departamento') then format('union all select valor from public.lugares where campo = %L union all select %I from public.parroquias where %I is not null', p_campo, p_campo, p_campo) else '' end)
  using trim(q);
end $$;
create function public.departamento_de(p_municipio text) returns text language sql stable set search_path = '' as $$
  select coalesce((select departamento from public.lugares where campo = 'municipio' and public.sin_tildes(valor) = public.sin_tildes(trim(p_municipio))),
    (select departamento from public.feligreses where public.sin_tildes(municipio) = public.sin_tildes(trim(p_municipio)) and departamento is not null group by 1 order by count(*) desc limit 1))
$$;

-- Sacramentos de una persona en cualquier parroquia (para no repetirlos y para las constancias)
create function public.ficha_sacramental(p_feligres bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.usuario() is null then return null; end if;
  return jsonb_build_object(
    'bautismo', (select jsonb_build_object('id', b.id, 'fecha', b.fecha_bautismo, 'libro', b.libro_numero, 'folio', b.folio_numero, 'partida', b.partida_numero, 'parroquia', p.nombre, 'parroquia_id', p.id)
      from public.bautismos b join public.parroquias p on p.id = b.parroquia_id where b.feligres_id = p_feligres and b.anulado_en is null),
    'confirmacion', (select jsonb_build_object('id', b.id, 'fecha', b.fecha_confirmacion, 'libro', b.libro_numero, 'folio', b.folio_numero, 'partida', b.partida_numero, 'parroquia', p.nombre, 'parroquia_id', p.id)
      from public.confirmaciones b join public.parroquias p on p.id = b.parroquia_id where b.feligres_id = p_feligres and b.anulado_en is null),
    'bodas', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'fecha', b.fecha_boda, 'libro', b.libro_numero, 'folio', b.folio_numero, 'partida', b.partida_numero, 'parroquia', p.nombre, 'parroquia_id', p.id,
        'conyuge', privado.nombre_feligres(case when b.esposo_id = p_feligres then b.esposa_id else b.esposo_id end), 'fin_vinculo', b.fin_vinculo, 'fin_vinculo_fecha', b.fin_vinculo_fecha) order by b.fecha_boda)
      from public.bodas b join public.parroquias p on p.id = b.parroquia_id where p_feligres in (b.esposo_id, b.esposa_id) and b.anulado_en is null), '[]'));
end $$;

-- Propone el asiento que sigue en el libro
create function public.siguiente_partida(p_tipo text, p_parroquia bigint) returns jsonb language plpgsql stable set search_path = '' as $$
declare t text := case p_tipo when 'bautismo' then 'bautismos' when 'confirmacion' then 'confirmaciones' when 'boda' then 'bodas' end; r jsonb;
begin
  if t is null then raise exception 'Tipo no válido'; end if;
  execute format('select jsonb_build_object(''libro'', libro_numero, ''folio'', folio_numero, ''partida'', partida_numero,
    ''siguiente'', case when partida_numero ~ ''^[0-9]{1,9}$'' then (partida_numero::int + 1)::text end) from public.%I where parroquia_id = $1 and anulado_en is null order by id desc limit 1', t)
    into r using p_parroquia;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- ANULAR EN VEZ DE BORRAR
-- ---------------------------------------------------------------------
create function privado.tabla_de(p_tipo text) returns text language sql immutable set search_path = '' as
$$ select case p_tipo when 'bautismo' then 'bautismos' when 'confirmacion' then 'confirmaciones' when 'boda' then 'bodas' end $$;

create function public.anular_sacramento(p_tipo text, p_id bigint, p_motivo text) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if privado.tabla_de(p_tipo) is null then raise exception 'Tipo no válido'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'Escribe el motivo de la anulación'; end if;
  execute format('update public.%I set anulado_en = now(), anulado_por = auth.uid(), anulado_motivo = $1
    where id = $2 and anulado_en is null and parroquia_id = any (privado.parroquias_con(''anular''))', privado.tabla_de(p_tipo)) using left(trim(p_motivo), 500), p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No puedes anular este registro: lo hace el párroco de su parroquia' using errcode = '42501'; end if;
end $$;
create function public.restaurar_sacramento(p_tipo text, p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if privado.tabla_de(p_tipo) is null then raise exception 'Tipo no válido'; end if;
  execute format('update public.%I set anulado_en = null, anulado_por = null, anulado_motivo = null
    where id = $1 and anulado_en is not null and parroquia_id = any (privado.parroquias_con(''anular''))', privado.tabla_de(p_tipo)) using p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No puedes restaurar este registro' using errcode = '42501'; end if;
end $$;
create function public.terminar_vinculo(p_boda bigint, p_causa text, p_fecha date, p_nota text) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_causa is not null and p_fecha is null then raise exception 'Escribe la fecha en que terminó el vínculo'; end if;
  update public.bodas set fin_vinculo = p_causa, fin_vinculo_fecha = case when p_causa is not null then p_fecha end, fin_vinculo_nota = case when p_causa is not null then left(trim(p_nota), 500) end
   where id = p_boda and anulado_en is null and parroquia_id = any (privado.parroquias_con('anular'));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Solo el párroco de la parroquia del matrimonio puede hacer esta anotación' using errcode = '42501'; end if;
end $$;

-- ---------------------------------------------------------------------
-- CONSTANCIAS
-- ---------------------------------------------------------------------
-- Notas marginales del bautismo (c. 535 §2): se arman solas con lo que registró cualquier parroquia
create function privado.notas_marginales(p_feligres bigint) returns text language sql stable security definer set search_path = '' as $$
  select string_agg(t, ' ' order by f) from (
    select b.fecha_confirmacion f, format('Confirmado(a) el %s en %s (libro %s, folio %s, acta %s).', privado.fecha_larga(b.fecha_confirmacion), p.nombre, b.libro_numero, b.folio_numero, b.partida_numero) t
      from public.confirmaciones b join public.parroquias p on p.id = b.parroquia_id where b.feligres_id = p_feligres and b.anulado_en is null
    union all
    select b.fecha_boda, format('Contrajo matrimonio con %s el %s en %s (libro %s, folio %s, acta %s).', privado.nombre_feligres(case when b.esposo_id = p_feligres then b.esposa_id else b.esposo_id end),
        privado.fecha_larga(b.fecha_boda), p.nombre, b.libro_numero, b.folio_numero, b.partida_numero)
        || case when b.fin_vinculo is not null then format(' Vínculo terminado por %s el %s.', case b.fin_vinculo when 'disolucion' then 'disolución' else b.fin_vinculo end, privado.fecha_larga(b.fin_vinculo_fecha)) else '' end
      from public.bodas b join public.parroquias p on p.id = b.parroquia_id where p_feligres in (b.esposo_id, b.esposa_id) and b.anulado_en is null) x
$$;

create function public.datos_constancia(p_tipo text, p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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

create function public.emitir_constancia(p_tipo text, p_id bigint, p_requisitos text, p_archivo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d jsonb := public.datos_constancia(p_tipo, p_id); parr bigint := (d->'parroquia'->>'id')::bigint; hoy date := (now() at time zone 'America/Guatemala')::date;
  n int; nuevo bigint; req text := nullif(left(trim(p_requisitos), 500), '');
begin
  perform pg_advisory_xact_lock(hashtextextended('constancia', parr));
  select coalesce(max(correlativo), 0) + 1 into n from public.constancias where parroquia_id = parr and anio = extract(year from hoy);
  d := d || jsonb_build_object('requisitos', req, 'emision', hoy, 'numero', n || '-' || extract(year from hoy)::int);
  insert into public.constancias (tipo, registro_id, parroquia_id, anio, correlativo, nombre_archivo, descripcion, requisitos, datos, generado_por)
  values (case p_tipo when 'boda' then 'matrimonio' else p_tipo end, p_id, parr, extract(year from hoy), n, left(regexp_replace(p_archivo, '[^A-Za-z0-9_.-]', '', 'g'), 200),
    case p_tipo when 'boda' then 'Matrimonio de ' || (d->>'esposo') || ' y ' || (d->>'esposa') when 'bautismo' then 'Bautismo de ' || (d->>'nombre') else 'Confirmación de ' || (d->>'nombre') end,
    req, d, auth.uid()) returning id into nuevo;
  perform privado.anotar('CONSTANCIA', privado.tabla_de(p_tipo), p_id::text, parr, null, jsonb_build_object('constancia', d->>'numero', 'requisitos', req));
  return d;
end $$;

-- ---------------------------------------------------------------------
-- TABLERO Y REPORTES (cada quien obtiene solo lo que puede ver)
-- ---------------------------------------------------------------------
create function public.tablero(p_parroquia bigint default null) returns jsonb language sql stable set search_path = '' as $$
  with s as materialized (select * from public.v_sacramentos where p_parroquia is null or parroquia_id = p_parroquia),
       hoy as (select (now() at time zone 'America/Guatemala')::date d),
       a as (select s.* from s, hoy where extract(year from fecha) = extract(year from hoy.d))
  select jsonb_build_object(
    'feligreses', (select count(*) from public.feligreses where p_parroquia is null or parroquia_id = p_parroquia),
    'clerigos', (select count(*) from public.clerigos where activo),
    'parroquias', (select count(*) from public.parroquias where activo and id = any ((select privado.parroquias_ver())::bigint[])),
    'mes', (select jsonb_build_object('bautismo', count(*) filter (where tipo = 'bautismo'), 'confirmacion', count(*) filter (where tipo = 'confirmacion'), 'boda', count(*) filter (where tipo = 'boda')) from a, hoy where extract(month from fecha) = extract(month from hoy.d)),
    'anio', (select jsonb_build_object('bautismo', count(*) filter (where tipo = 'bautismo'), 'confirmacion', count(*) filter (where tipo = 'confirmacion'), 'boda', count(*) filter (where tipo = 'boda')) from a),
    'total', (select jsonb_build_object('bautismo', count(*) filter (where tipo = 'bautismo'), 'confirmacion', count(*) filter (where tipo = 'confirmacion'), 'boda', count(*) filter (where tipo = 'boda')) from s),
    'meses', (select coalesce(jsonb_agg(jsonb_build_object('mes', m, 'bautismo', b, 'confirmacion', c, 'boda', w) order by m), '[]') from (
        select g.m, count(*) filter (where tipo = 'bautismo') b, count(*) filter (where tipo = 'confirmacion') c, count(*) filter (where tipo = 'boda') w
        from generate_series(1, 12) g(m) left join a on extract(month from a.fecha) = g.m group by g.m) x),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('nombre', parroquia, 'total', n) order by n desc, parroquia), '[]') from (select parroquia, count(*) n from a group by parroquia order by n desc limit 5) x),
    'recientes', (select coalesce(jsonb_agg(jsonb_build_object('tipo', tipo, 'id', id, 'fecha', fecha, 'nombre', nombre, 'parroquia', parroquia) order by creado_en desc), '[]') from (select * from s order by creado_en desc limit 10) x))
$$;

create function public.reporte(p_tipo text, p_desde date default null, p_hasta date default null, p_parroquia bigint default null, p_celebrante bigint default null,
  p_sexo text default null, p_municipio text default null, p_regimen text default null) returns jsonb language sql stable set search_path = '' as $$
  with f as materialized (select * from public.v_sacramentos where tipo = p_tipo
      and (p_desde is null or fecha >= p_desde) and (p_hasta is null or fecha <= p_hasta) and (p_parroquia is null or parroquia_id = p_parroquia)
      and (p_celebrante is null or celebrante_id = p_celebrante) and (p_sexo is null or sexo = p_sexo)
      and (p_municipio is null or public.sin_tildes(municipio) = public.sin_tildes(p_municipio)) and (p_regimen is null or regimen = p_regimen))
  select jsonb_build_object(
    'totales', (select jsonb_build_object('total', count(*), 'masculino', count(*) filter (where sexo = 'M'), 'femenino', count(*) filter (where sexo = 'F'),
        'edad', round(avg(coalesce(case when fecha_nacimiento is not null then (fecha - fecha_nacimiento) / 365.25 end, edad)), 2), 'edad_esposa', round(avg(edad_esposa), 1)) from f),
    'regimen', (select coalesce(jsonb_object_agg(regimen, n), '{}') from (select regimen, count(*) n from f where regimen is not null group by regimen) x),
    'meses', (select coalesce(jsonb_agg(jsonb_build_object('mes', m, 'total', n) order by m), '[]') from (select to_char(fecha, 'YYYY-MM') m, count(*) n from f group by 1) x),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('nombre', parroquia, 'total', n) order by n desc), '[]') from (select parroquia, count(*) n from f group by 1 order by 2 desc limit 5) x),
    'detalle', (select coalesce(jsonb_agg(to_jsonb(x) order by fecha desc, id desc), '[]') from (select id, fecha, libro_numero, folio_numero, partida_numero, nombre, sexo, municipio, edad, edad_esposa, fecha_nacimiento, parroquia, celebrante, acompanantes, regimen
        from f order by fecha desc, id desc limit 5000) x))
$$;

-- ---------------------------------------------------------------------
-- ADMINISTRACIÓN DE USUARIOS (la contraseña la maneja la función "usuarios")
-- ---------------------------------------------------------------------
-- Reglas para dar cargos. El superadministrador, cualquiera. El administrador de una parroquia,
-- solo los de su parroquia y nunca el de administrador ni los que supervisan.
create function privado.revisar_cargos(p_lista jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.es_superadmin() then return; end if;
  if cardinality(privado.parroquias_con('usuarios')) = 0 then raise exception 'No tienes permiso para gestionar usuarios' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_lista, '[]')) = 0 then raise exception 'Asigna al menos un cargo'; end if;
  if exists (select 1 from jsonb_array_elements(p_lista) x left join public.cargos c on c.cargo = x->>'cargo'
      where not coalesce(c.delegable and c.ambito = 'parroquia' and (x->>'lugar_id')::bigint = any (privado.parroquias_con('usuarios')), false)) then
    raise exception 'Solo puedes dar cargos de tu parroquia: párroco, vicario parroquial, secretario o consulta. Los demás los da el superadministrador.' using errcode = '42501';
  end if;
end $$;

create function privado.asignar(p_usuario uuid, p_lista jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Solo cambia lo que cambió, para que la auditoría sea clara
  create temp table if not exists _nuevas (cargo text, d bigint, v bigint, k bigint, p bigint) on commit drop;
  truncate _nuevas;
  insert into _nuevas select distinct x->>'cargo', case c.ambito when 'diocesis' then l end, case c.ambito when 'vicaria' then l end, case c.ambito when 'decanato' then l end, case c.ambito when 'parroquia' then l end
    from jsonb_array_elements(coalesce(p_lista, '[]')) x join public.cargos c on c.cargo = x->>'cargo' cross join lateral (select (x->>'lugar_id')::bigint l) z;
  delete from public.asignaciones a where a.usuario_id = p_usuario and not exists (select 1 from _nuevas n
    where n.cargo = a.cargo and (n.d, n.v, n.k, n.p) is not distinct from (a.diocesis_id, a.vicaria_id, a.decanato_id, a.parroquia_id));
  insert into public.asignaciones (usuario_id, cargo, diocesis_id, vicaria_id, decanato_id, parroquia_id) select p_usuario, cargo, d, v, k, p from _nuevas on conflict do nothing;
end $$;

create function public.puede_gestionar_usuario(p_id uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(privado.gestiona_usuario(p_id), false) $$;

create function public.guardar_asignaciones(p_usuario uuid, p_lista jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(privado.gestiona_usuario(p_usuario), false) then raise exception 'Esa cuenta la gestiona el superadministrador' using errcode = '42501'; end if;
  perform privado.revisar_cargos(p_lista);
  perform privado.asignar(p_usuario, p_lista);
end $$;

-- La llama la función "usuarios" justo después de crear la cuenta
create function public.crear_perfil(p_id uuid, p_username text, p_nombre text, p_email text, p_superadmin boolean, p_asignaciones jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_superadmin, false) then
    if not privado.es_superadmin() then raise exception 'Solo un superadministrador nombra a otro' using errcode = '42501'; end if;
  else
    perform privado.revisar_cargos(p_asignaciones);
    if jsonb_array_length(coalesce(p_asignaciones, '[]')) = 0 then raise exception 'Asigna al menos un cargo'; end if;
  end if;
  if not exists (select 1 from auth.users a where a.id = p_id and split_part(a.email, '@', 1) = lower(trim(p_username))) then raise exception 'La cuenta no corresponde a ese usuario'; end if;
  insert into public.usuarios (id, username, nombre_completo, email, es_superadmin) values (p_id, lower(trim(p_username)), p_nombre, p_email, coalesce(p_superadmin, false));
  perform privado.asignar(p_id, p_asignaciones);
end $$;

create function public.clave_restablecida(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(privado.gestiona_usuario(p_id), false) then raise exception 'Esa cuenta la gestiona el superadministrador' using errcode = '42501'; end if;
  update public.usuarios set debe_cambiar_clave = true, sesion_desde = date_trunc('second', now()) + interval '1 second' where id = p_id;
end $$;

-- Se ejecuta UNA vez desde el SQL Editor para el primer superadministrador (no está en la API)
create function public.hacer_superadmin(p_correo text, p_nombre text default 'Superadministrador') returns text language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where email = lower(trim(p_correo));
  if u is null then return 'No existe ese usuario en Authentication. Créalo primero con ese mismo correo.'; end if;
  insert into public.usuarios (id, username, nombre_completo, es_superadmin, debe_cambiar_clave) values (u, split_part(lower(trim(p_correo)), '@', 1), p_nombre, true, false)
  on conflict (id) do update set es_superadmin = true, activo = true;
  return 'Listo. Entra al sistema con el usuario: ' || split_part(lower(trim(p_correo)), '@', 1);
end $$;

-- ---------------------------------------------------------------------
-- PERMISOS FINALES: nada queda abierto por omisión
-- ---------------------------------------------------------------------
create policy ver on public.lugares for select to authenticated using ((select privado.usuario()) is not null);
revoke all on all functions in schema public  from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;
revoke all on public.v_clerigos, public.v_parroquias, public.v_diocesis, public.v_vicarias, public.v_decanatos, public.v_feligreses, public.v_bautismos, public.v_confirmaciones,
  public.v_bodas, public.v_constancias, public.v_auditoria, public.v_usuarios, public.v_sacramentos, public.lugares from anon, authenticated;
grant select on public.v_clerigos, public.v_parroquias, public.v_diocesis, public.v_vicarias, public.v_decanatos, public.v_feligreses, public.v_bautismos, public.v_confirmaciones,
  public.v_bodas, public.v_constancias, public.v_auditoria, public.v_usuarios, public.v_sacramentos, public.lugares to authenticated;
grant execute on function public.sin_tildes(text), public.nombre_doc(public.feligreses), public.mi_sesion(), public.registrar_acceso(text), public.clave_cambiada(),
  public.buscar_feligreses(text, int), public.posibles_duplicados(text, text, date, bigint), public.sugerencias(text, text), public.departamento_de(text),
  public.ficha_sacramental(bigint), public.siguiente_partida(text, bigint), public.anular_sacramento(text, bigint, text), public.restaurar_sacramento(text, bigint),
  public.terminar_vinculo(bigint, text, date, text), public.datos_constancia(text, bigint), public.emitir_constancia(text, bigint, text, text),
  public.tablero(bigint), public.reporte(text, date, date, bigint, bigint, text, text, text),
  public.guardar_asignaciones(uuid, jsonb), public.crear_perfil(uuid, text, text, text, boolean, jsonb), public.clave_restablecida(uuid),
  public.puede_gestionar_usuario(uuid) to authenticated;
grant execute on function privado.usuario(), privado.es_superadmin(), privado.parroquias_ver(), privado.parroquias_con(text), privado.diocesis_directorio(),
  privado.usuarios_ver(), privado.gestiona_usuario(uuid), privado.es_usuario_final(), privado.edad(date, date) to authenticated;
