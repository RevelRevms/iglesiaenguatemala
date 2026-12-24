-- =====================================================================
-- 03. Validaciones y auditoría automáticas (no dependen de la pantalla)
-- =====================================================================
create function privado.es_usuario_final() returns boolean language sql stable set search_path = '' as
$$ select current_user in ('authenticated', 'anon') $$;

create function privado.nombre_feligres(p_id bigint) returns text
language sql stable security definer set search_path = '' as
$$ select nombres || ' ' || apellidos from public.feligreses where id = p_id $$;

-- Limpieza común: espacios sobrantes, textos vacíos a nulo, fecha de actualización
create function privado.tg_limpiar() returns trigger language plpgsql set search_path = '' as $$
declare k text; v text; j jsonb := to_jsonb(new); r jsonb := '{}';
begin
  for k, v in select key, value #>> '{}' from jsonb_each(j) where jsonb_typeof(value) = 'string' loop
    if k in ('imagen') then continue; end if;
    if v is distinct from nullif(regexp_replace(trim(v), '[ \t]+', ' ', 'g'), '') then
      r := r || jsonb_build_object(k, nullif(regexp_replace(trim(v), '[ \t]+', ' ', 'g'), ''));
    end if;
  end loop;
  -- La columna generada "busqueda" no se puede asignar
  if r - 'busqueda' <> '{}' then new := jsonb_populate_record(new, r - 'busqueda'); end if;
  if tg_op = 'UPDATE' and j ? 'actualizado_en' then new.actualizado_en := now(); end if;
  return new;
end $$;

-- La jerarquía siempre es coherente: el decanato define la vicaría y la vicaría, la diócesis
create function privado.tg_decanato() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.vicaria_id is not null and not exists (select 1 from public.vicarias v where v.id = new.vicaria_id and v.diocesis_id = new.diocesis_id) then
    raise exception 'La vicaría no pertenece a esa diócesis';
  end if;
  return new;
end $$;
create function privado.tg_decanato_propagar() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.vicaria_id, new.diocesis_id) is distinct from (old.vicaria_id, old.diocesis_id) then
    update public.parroquias set vicaria_id = new.vicaria_id, diocesis_id = new.diocesis_id where decanato_id = new.id;
  end if;
  return null;
end $$;
create function privado.tg_parroquia() returns trigger language plpgsql security definer set search_path = '' as $$
declare d record;
begin
  if new.decanato_id is not null then
    select * into d from public.decanatos where id = new.decanato_id;
    if d.diocesis_id <> new.diocesis_id then raise exception 'El decanato no pertenece a esa diócesis'; end if;
    new.vicaria_id := coalesce(d.vicaria_id, new.vicaria_id);
  end if;
  if new.vicaria_id is not null and not exists (select 1 from public.vicarias v where v.id = new.vicaria_id and v.diocesis_id = new.diocesis_id) then
    raise exception 'La vicaría no pertenece a esa diócesis';
  end if;
  return new;
end $$;
-- El párroco actualiza los datos de su parroquia, pero no la cambia de lugar en la jerarquía ni la desactiva
create function privado.tg_parroquia_proteger() returns trigger language plpgsql set search_path = '' as $$
begin
  if not privado.es_usuario_final() or privado.es_superadmin() then return new; end if;
  if (new.diocesis_id, new.vicaria_id, new.decanato_id, new.activo) is distinct from (old.diocesis_id, old.vicaria_id, old.decanato_id, old.activo) then
    raise exception 'Solo el superadministrador habilita parroquias y define su jerarquía' using errcode = '42501';
  end if;
  if (new.nombre, new.tipo) is distinct from (old.nombre, old.tipo) and not (old.diocesis_id = any (privado.diocesis_directorio())) then
    raise exception 'El nombre y el tipo de la parroquia los cambia el canciller o el superadministrador' using errcode = '42501';
  end if;
  if new.parroco_actual_id is distinct from old.parroco_actual_id and not (old.diocesis_id = any (privado.diocesis_directorio()) or old.id = any (privado.parroquias_con('usuarios'))) then
    raise exception 'El párroco actual lo cambia el administrador de la parroquia, el canciller o el superadministrador' using errcode = '42501';
  end if;
  return new;
end $$;
-- El párroco agrega celebrantes, pero no asigna clérigos a parroquias ni diócesis ajenas
create function privado.tg_clerigo_proteger() returns trigger language plpgsql set search_path = '' as $$
begin
  if privado.es_usuario_final() and not privado.es_superadmin() then
    if new.parroquia_actual_id is not null and (tg_op = 'INSERT' or new.parroquia_actual_id is distinct from old.parroquia_actual_id)
       and not (new.parroquia_actual_id = any (privado.parroquias_con('clerigos')))
       and not exists (select 1 from public.parroquias p where p.id = new.parroquia_actual_id and p.diocesis_id = any (privado.diocesis_directorio())) then
      raise exception 'Solo puedes asignar clérigos a tu parroquia' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create function privado.tg_asignacion() returns trigger language plpgsql security definer set search_path = '' as $$
declare a text;
begin
  select ambito into a from public.cargos where cargo = new.cargo;
  if (a = 'diocesis' and new.diocesis_id is null) or (a = 'vicaria' and new.vicaria_id is null)
     or (a = 'decanato' and new.decanato_id is null) or (a = 'parroquia' and new.parroquia_id is null) then
    raise exception 'Ese cargo se asigna a una %', case a when 'diocesis' then 'diócesis' when 'vicaria' then 'vicaría' else a end;
  end if;
  return new;
end $$;

-- Nadie se quita a sí mismo el acceso y siempre queda un administrador
create function privado.tg_usuario_proteger() returns trigger language plpgsql set search_path = '' as $$
begin
  if privado.es_usuario_final() and old.id = auth.uid() and (new.activo, new.es_superadmin) is distinct from (old.activo, old.es_superadmin) then
    raise exception 'No puedes desactivarte ni quitarte el cargo de administrador a ti mismo' using errcode = '42501';
  end if;
  if privado.es_usuario_final() and new.es_superadmin is distinct from old.es_superadmin and not privado.es_superadmin() then
    raise exception 'Solo un superadministrador nombra a otro' using errcode = '42501';
  end if;
  if old.activo and not new.activo then new.sesion_desde := date_trunc('second', now()) + interval '1 second'; end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- FELIGRESES
-- ---------------------------------------------------------------------
create function privado.tg_feligres() returns trigger language plpgsql security definer set search_path = '' as $$
declare s text; f date;
begin
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    new.parroquia_registro_id := new.parroquia_id;
  else
    new.creado_por := old.creado_por; new.creado_en := old.creado_en; new.parroquia_registro_id := old.parroquia_registro_id;
    if new.parroquia_id is distinct from old.parroquia_id and coalesce(current_setting('privado.mover_ficha', true), '') <> 'si' then
      raise exception 'La parroquia responsable de la ficha es donde fue bautizado; no se cambia a mano' using errcode = '42501';
    end if;
  end if;
  if new.fecha_nacimiento > current_date + 1 then raise exception 'La fecha de nacimiento no puede ser futura'; end if;
  if new.padre_id is not null and (tg_op = 'INSERT' or new.padre_id is distinct from old.padre_id) then
    select sexo, fecha_nacimiento into s, f from public.feligreses where id = new.padre_id;
    if s <> 'M' then raise exception 'El padre debe ser un hombre'; end if;
    if f >= new.fecha_nacimiento then raise exception 'El padre no puede haber nacido después que su hijo(a)'; end if;
  end if;
  if new.madre_id is not null and (tg_op = 'INSERT' or new.madre_id is distinct from old.madre_id) then
    select sexo, fecha_nacimiento into s, f from public.feligreses where id = new.madre_id;
    if s <> 'F' then raise exception 'La madre debe ser una mujer'; end if;
    if f >= new.fecha_nacimiento then raise exception 'La madre no puede haber nacido después que su hijo(a)'; end if;
  end if;
  -- No se cambia el sexo de quien ya figura como padrino, madrina, padre, madre o contrayente
  if tg_op = 'UPDATE' and new.sexo <> old.sexo and (
       exists (select 1 from public.feligreses x where x.padre_id = new.id or x.madre_id = new.id)
    or exists (select 1 from public.bautismos x where x.padrino_id = new.id or x.madrina_id = new.id)
    or exists (select 1 from public.confirmaciones x where x.padrino_id = new.id or x.madrina_id = new.id)
    or exists (select 1 from public.bodas x where x.esposo_id = new.id or x.esposa_id = new.id)) then
    raise exception 'No se puede cambiar el sexo: esta persona ya figura como padre, madre, padrino, madrina o contrayente';
  end if;
  return new;
end $$;

-- La ficha pasa a la parroquia donde fue bautizado; si el bautismo se anula, vuelve a la que lo registró
create function privado.tg_bautismo_ficha() returns trigger language plpgsql security definer set search_path = '' as $$
declare p bigint;
begin
  select b.parroquia_id into p from public.bautismos b where b.feligres_id = new.feligres_id and b.anulado_en is null;
  perform set_config('privado.mover_ficha', 'si', true);
  update public.feligreses f set parroquia_id = coalesce(p, f.parroquia_registro_id), parroquia_origen_id = coalesce(p, f.parroquia_origen_id)
   where f.id = new.feligres_id and (f.parroquia_id <> coalesce(p, f.parroquia_registro_id) or (p is not null and f.parroquia_origen_id is distinct from p));
  perform set_config('privado.mover_ficha', '', true);
  return null;
end $$;

-- ---------------------------------------------------------------------
-- LIBROS SACRAMENTALES
-- ---------------------------------------------------------------------
create function privado.revisar_clerigo(p_id bigint, p_que text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clerigos where id = p_id and activo) then
    raise exception 'El % no existe o no está activo', p_que;
  end if;
end $$;

create function privado.revisar_sexo(p_id bigint, p_sexo text, p_mensaje text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id is not null and not exists (select 1 from public.feligreses where id = p_id and sexo = p_sexo) then
    raise exception '%', p_mensaje;
  end if;
end $$;

-- Lo que no cambia una vez asentado, y lo que solo cambian las funciones de anulación
create function privado.tg_libro_comun() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.registrado_por := auth.uid();
    if privado.es_usuario_final() then new.anulado_en := null; new.anulado_por := null; new.anulado_motivo := null; end if;
  else
    new.registrado_por := old.registrado_por; new.creado_en := old.creado_en;
    if privado.es_usuario_final() then
      new.anulado_en := old.anulado_en; new.anulado_por := old.anulado_por; new.anulado_motivo := old.anulado_motivo;
    end if;
  end if;
  new.libro_numero := upper(trim(new.libro_numero)); new.folio_numero := upper(trim(new.folio_numero)); new.partida_numero := upper(trim(new.partida_numero));
  return new;
end $$;

create function privado.tg_iniciacion() returns trigger language plpgsql security definer set search_path = '' as $$
declare fecha date; nac date; previo record; que text; una text;
begin
  if new.anulado_en is not null then return new; end if;
  if tg_table_name = 'bautismos' then fecha := (to_jsonb(new)->>'fecha_bautismo')::date; que := 'bautismo'; una := 'un bautismo';
  else fecha := (to_jsonb(new)->>'fecha_confirmacion')::date; que := 'confirmación'; una := 'una confirmación'; end if;

  if tg_op = 'UPDATE' and new.feligres_id <> old.feligres_id then
    raise exception 'La persona del asiento no se puede cambiar. Si es un error, anula el asiento y regístralo de nuevo';
  end if;
  if fecha > current_date + 1 then raise exception 'La fecha de % no puede ser futura', que; end if;
  select fecha_nacimiento into nac from public.feligreses where id = new.feligres_id;
  if nac > fecha then raise exception 'La fecha de % es anterior al nacimiento', que; end if;

  if tg_op = 'INSERT' or old.anulado_en is not null then
    execute format('select s.libro_numero l, s.folio_numero f, s.partida_numero p, q.nombre from public.%I s join public.parroquias q on q.id = s.parroquia_id
                    where s.feligres_id = $1 and s.anulado_en is null and s.id <> $2', tg_table_name)
      into previo using new.feligres_id, new.id;
    if previo.nombre is not null then
      raise exception '% ya tiene % en % (libro %, folio %, partida %)', privado.nombre_feligres(new.feligres_id), una, previo.nombre, previo.l, previo.f, previo.p;
    end if;
  end if;
  if tg_op = 'INSERT' or new.celebrante_id <> old.celebrante_id then perform privado.revisar_clerigo(new.celebrante_id, 'celebrante'); end if;
  if tg_op = 'INSERT' or new.parroco_cargo_id <> old.parroco_cargo_id then perform privado.revisar_clerigo(new.parroco_cargo_id, 'párroco que firma'); end if;
  perform privado.revisar_sexo(new.padrino_id, 'M', 'El padrino debe ser un hombre');
  perform privado.revisar_sexo(new.madrina_id, 'F', 'La madrina debe ser una mujer');
  if new.feligres_id in (new.padrino_id, new.madrina_id) then raise exception 'Nadie puede ser su propio padrino o madrina'; end if;
  return new;
end $$;

create function privado.tg_boda() returns trigger language plpgsql security definer set search_path = '' as $$
declare previo record; q bigint; nac date;
begin
  if new.anulado_en is not null then return new; end if;
  if new.fecha_boda > current_date + 1 then raise exception 'La fecha de matrimonio no puede ser futura'; end if;
  if new.esposo_id = new.esposa_id then raise exception 'El esposo y la esposa deben ser personas diferentes'; end if;
  perform privado.revisar_sexo(new.esposo_id, 'M', 'El esposo debe ser un hombre');
  perform privado.revisar_sexo(new.esposa_id, 'F', 'La esposa debe ser una mujer');
  if new.testigo1_id = new.testigo2_id then raise exception 'Los dos testigos deben ser personas diferentes'; end if;
  if new.testigo1_id in (new.esposo_id, new.esposa_id) or new.testigo2_id in (new.esposo_id, new.esposa_id) then
    raise exception 'Los contrayentes no pueden ser sus propios testigos';
  end if;
  foreach q in array array[new.esposo_id, new.esposa_id] loop
    perform pg_advisory_xact_lock(hashtextextended('boda', q));  -- dos registros a la vez no se cuelan
    select fecha_nacimiento into nac from public.feligreses where id = q;
    if nac > new.fecha_boda then raise exception 'La fecha de matrimonio es anterior al nacimiento de %', privado.nombre_feligres(q); end if;
    if new.fin_vinculo is null then
      select b.fecha_boda, p.nombre into previo from public.bodas b join public.parroquias p on p.id = b.parroquia_id
       where q in (b.esposo_id, b.esposa_id) and b.anulado_en is null and b.fin_vinculo is null and b.id <> new.id limit 1;
      if previo.nombre is not null then
        raise exception '% ya tiene un matrimonio registrado en % el %. No puede volver a casarse mientras ese vínculo siga vigente',
          privado.nombre_feligres(q), previo.nombre, to_char(previo.fecha_boda, 'DD/MM/YYYY');
      end if;
    end if;
  end loop;
  if new.fin_vinculo_fecha < new.fecha_boda then raise exception 'El vínculo no pudo terminar antes del matrimonio'; end if;
  if tg_op = 'INSERT' or new.celebrante_id <> old.celebrante_id then perform privado.revisar_clerigo(new.celebrante_id, 'celebrante'); end if;
  if tg_op = 'INSERT' or new.parroco_cargo_id <> old.parroco_cargo_id then perform privado.revisar_clerigo(new.parroco_cargo_id, 'párroco que firma'); end if;
  -- Los padres salen de la ficha de cada contrayente (en pantalla son de solo lectura)
  if tg_op = 'INSERT' or new.esposo_id <> old.esposo_id then
    select padre_id, madre_id into new.padre_esposo_id, new.madre_esposo_id from public.feligreses where id = new.esposo_id;
  end if;
  if tg_op = 'INSERT' or new.esposa_id <> old.esposa_id then
    select padre_id, madre_id into new.padre_esposa_id, new.madre_esposa_id from public.feligreses where id = new.esposa_id;
  end if;
  return new;
end $$;
-- El fin del vínculo solo se anota con terminar_vinculo()
create function privado.tg_boda_vinculo() returns trigger language plpgsql set search_path = '' as $$
begin
  if privado.es_usuario_final() then
    if tg_op = 'INSERT' then new.fin_vinculo := null; new.fin_vinculo_fecha := null; new.fin_vinculo_nota := null;
    else new.fin_vinculo := old.fin_vinculo; new.fin_vinculo_fecha := old.fin_vinculo_fecha; new.fin_vinculo_nota := old.fin_vinculo_nota; end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- AUDITORÍA: quién, qué, cuándo, desde dónde y qué cambió
-- ---------------------------------------------------------------------
create function privado.anotar(p_accion text, p_tabla text, p_id text, p_parroquia bigint, p_antes jsonb, p_despues jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
begin
  insert into public.auditoria (usuario_id, usuario_nombre, accion, tabla_afectada, registro_id, parroquia_id, datos_anteriores, datos_nuevos, ip_address, user_agent)
  values (auth.uid(), coalesce((select nombre_completo from public.usuarios where id = auth.uid()), 'Sistema'), p_accion, p_tabla, p_id, p_parroquia,
          p_antes, p_despues, left(trim(split_part(h->>'x-forwarded-for', ',', 1)), 45), left(h->>'user-agent', 300));
end $$;
revoke execute on function privado.anotar(text,text,text,bigint,jsonb,jsonb) from public, authenticated;

create function privado.tg_auditar() returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb; d jsonb; accion text := case tg_op when 'INSERT' then 'CREATE' else tg_op end; fila jsonb; parr bigint;
  omitir text[] := array['busqueda','actualizado_en','ultimo_acceso','imagen'];
begin
  if tg_op <> 'INSERT' then a := to_jsonb(old) - omitir; end if;
  if tg_op <> 'DELETE' then d := to_jsonb(new) - omitir; end if;
  -- De la imagen se anota que cambió, sin guardar otra copia
  if tg_table_name = 'parroquias' and tg_op = 'UPDATE' then
    a := a || jsonb_build_object('imagen', case when to_jsonb(old)->>'imagen' is null then 'sin imagen' else 'imagen ' || left(md5(to_jsonb(old)->>'imagen'), 6) end);
    d := d || jsonb_build_object('imagen', case when to_jsonb(new)->>'imagen' is null then 'sin imagen' else 'imagen ' || left(md5(to_jsonb(new)->>'imagen'), 6) end);
  end if;
  fila := coalesce(d, a);
  parr := case when tg_table_name = 'parroquias' then (fila->>'id')::bigint else (fila->>'parroquia_id')::bigint end;
  -- Los cambios en una cuenta los ve también el administrador de su parroquia
  if tg_table_name = 'usuarios' then
    select min(x.parroquia_id) into parr from public.asignaciones x where x.usuario_id = (fila->>'id')::uuid having count(distinct x.parroquia_id) = 1 and count(*) = count(x.parroquia_id);
  end if;
  if tg_op = 'UPDATE' then
    if a->>'anulado_en' is null and d->>'anulado_en' is not null then accion := 'ANULAR';
    elsif a->>'anulado_en' is not null and d->>'anulado_en' is null then accion := 'RESTAURAR'; end if;
    -- Solo lo que cambió
    select jsonb_object_agg(key, value) into d from jsonb_each(d) where a->key is distinct from value;
    if d is null then return null; end if;
    select jsonb_object_agg(key, value) into a from jsonb_each(a) where d ? key;
  end if;
  perform privado.anotar(accion, tg_table_name, fila->>'id', parr, a, d);
  return null;
end $$;

-- ---------------------------------------------------------------------
-- ENGANCHE (los "before" corren en orden alfabético)
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['diocesis','vicarias','decanatos','parroquias','clerigos','usuarios','feligreses','bautismos','confirmaciones','bodas'] loop
    execute format('create trigger a_limpiar before insert or update on public.%I for each row execute function privado.tg_limpiar()', t);
  end loop;
  foreach t in array array['diocesis','vicarias','decanatos','parroquias','clerigos','usuarios','asignaciones','feligreses','bautismos','confirmaciones','bodas'] loop
    execute format('create trigger z_auditar after insert or update or delete on public.%I for each row execute function privado.tg_auditar()', t);
  end loop;
  foreach t in array array['bautismos','confirmaciones','bodas'] loop
    execute format('create trigger b_comun before insert or update on public.%I for each row execute function privado.tg_libro_comun()', t);
  end loop;
end $$;
create trigger b_jerarquia  before insert or update on public.decanatos  for each row execute function privado.tg_decanato();
create trigger c_propagar   after update on public.decanatos             for each row execute function privado.tg_decanato_propagar();
create trigger b_proteger   before update on public.parroquias           for each row execute function privado.tg_parroquia_proteger();
create trigger c_jerarquia  before insert or update on public.parroquias for each row execute function privado.tg_parroquia();
create trigger b_proteger   before insert or update on public.clerigos   for each row execute function privado.tg_clerigo_proteger();
create trigger b_ambito     before insert or update on public.asignaciones for each row execute function privado.tg_asignacion();
create trigger b_proteger   before update on public.usuarios             for each row execute function privado.tg_usuario_proteger();
create trigger b_validar    before insert or update on public.feligreses for each row execute function privado.tg_feligres();
create trigger c_validar    before insert or update on public.bautismos      for each row execute function privado.tg_iniciacion();
create trigger c_validar    before insert or update on public.confirmaciones for each row execute function privado.tg_iniciacion();
create trigger c_vinculo    before insert or update on public.bodas for each row execute function privado.tg_boda_vinculo();
create trigger d_validar    before insert or update on public.bodas for each row execute function privado.tg_boda();
create trigger e_ficha      after insert or update of parroquia_id, anulado_en on public.bautismos for each row execute function privado.tg_bautismo_ficha();
