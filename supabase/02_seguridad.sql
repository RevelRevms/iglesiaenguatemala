-- =====================================================================
-- 02. Seguridad: cargos, alcance por jerarquía y reglas de acceso (RLS)
-- =====================================================================

insert into public.cargos (cargo, nombre, ambito, orden, delegable, descripcion, permisos) values
 -- Los que supervisan o administran los da solo el superadministrador
 ('obispo',            'Obispo / Arzobispo',                      'diocesis', 1, false, 'Ve los registros de todas las parroquias de su diócesis. No edita.', '{}'),
 ('vicario_general',   'Vicario general',                         'diocesis', 2, false, 'Ve toda la diócesis, como el obispo. No edita.', '{}'),
 ('canciller',         'Canciller de la curia',                   'diocesis', 3, false, 'Ve toda la diócesis y mantiene al día los clérigos, los párrocos y los datos de sus parroquias. No habilita parroquias ni edita los libros.', '{directorio}'),
 ('vicario_episcopal', 'Vicario episcopal',                       'vicaria',  4, false, 'Ve las parroquias de su vicaría. No edita.', '{}'),
 ('decano',            'Decano (arcipreste)',                     'decanato', 5, false, 'Ve las parroquias de su decanato. No edita, salvo en la suya si además es su párroco.', '{}'),
 ('admin_parroquia',   'Admin de la parroquia',                   'parroquia',6, false, 'Crea y gestiona los usuarios de su parroquia. También registra, corrige, anula y extiende constancias.', '{usuarios,registrar,constancia,eliminar_feligres,anular,editar_parroquia,clerigos,auditoria}'),
 -- Los de la parroquia los da también su administrador
 ('parroco',           'Párroco / Administrador parroquial',      'parroquia',7, true, 'Responsable de los libros de su parroquia: registra, corrige, anula y extiende constancias.', '{registrar,constancia,eliminar_feligres,anular,editar_parroquia,clerigos,auditoria}'),
 ('vicario_parroquial','Vicario parroquial',                      'parroquia',8, true, 'Ayuda al párroco: registra, corrige y extiende constancias. No anula asientos.', '{registrar,constancia,eliminar_feligres}'),
 ('secretario',        'Secretario(a) parroquial',                'parroquia',9, true, 'Registra, corrige y extiende constancias en su parroquia. No anula asientos.', '{registrar,constancia,eliminar_feligres}'),
 ('consulta',          'Solo consulta',                           'parroquia',10,true, 'Ve los registros de su parroquia. No modifica nada.', '{}');

-- ---------------------------------------------------------------------
-- ¿Quién llama? ¿Su sesión sigue siendo válida?
-- ---------------------------------------------------------------------
-- Momento en que la persona escribió su contraseña (no cambia al renovarse la sesión)
create function privado.inicio_sesion() returns timestamptz
language sql stable set search_path = '' as $$
  select to_timestamp(coalesce(
    (select max((e->>'timestamp')::bigint) from jsonb_array_elements(
       case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) e
     where jsonb_typeof(e) = 'object' and e->>'timestamp' is not null),
    (auth.jwt()->>'iat')::bigint, 0))
$$;

create function privado.usuario() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.usuarios u
  where u.id = auth.uid() and u.activo
    and (u.sesion_desde is null or privado.inicio_sesion() >= u.sesion_desde)
$$;

create function privado.es_superadmin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.es_superadmin from public.usuarios u where u.id = privado.usuario()), false)
$$;

-- Parroquias cuyos libros puede VER, según su lugar en la jerarquía
create function privado.parroquias_ver() returns bigint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id), '{}') from public.parroquias p
  where (select privado.es_superadmin()) or exists (
    select 1 from public.asignaciones a
    where a.usuario_id = (select privado.usuario()) and (
         a.parroquia_id = p.id
      or a.decanato_id  = p.decanato_id
      or a.vicaria_id   = p.vicaria_id
      or a.diocesis_id  = p.diocesis_id))
$$;

-- Parroquias donde puede HACER algo: solo cuentan los cargos dentro de esa parroquia.
-- Un decano o un obispo no edita por serlo; necesita además un cargo en la parroquia.
-- En una parroquia inhabilitada solo se consulta.
create function privado.parroquias_con(p_permiso text) returns bigint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id), '{}') from public.parroquias p
  where (select privado.es_superadmin()) or exists (
    select 1 from public.asignaciones a join public.cargos c on c.cargo = a.cargo
    where a.usuario_id = (select privado.usuario()) and a.parroquia_id = p.id and p.activo
      and p_permiso = any (c.permisos))
$$;

-- Cuentas que el administrador de una parroquia ve en su lista: las que tienen algún cargo en ella
create function privado.usuarios_ver() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.usuario_id), '{}') from public.asignaciones a
  where a.parroquia_id = any (privado.parroquias_con('usuarios'))
$$;

-- ¿Puede quien llama gestionar esa cuenta (editarla, desactivarla, cambiar su contraseña)?
-- El superadministrador, todas. El administrador de una parroquia, solo las que tienen TODOS sus cargos
-- dentro de su parroquia y son cargos que él puede dar. Así no entra con la cuenta de un decano,
-- de otro administrador o de alguien que también trabaja en otra parroquia.
create function privado.gestiona_usuario(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select privado.es_superadmin()) or (
    p_id <> privado.usuario()
    and exists (select 1 from public.usuarios u where u.id = p_id and not u.es_superadmin)
    and exists (select 1 from public.asignaciones a where a.usuario_id = p_id)
    and not exists (select 1 from public.asignaciones a join public.cargos c on c.cargo = a.cargo
      where a.usuario_id = p_id and not (c.delegable and coalesce(a.parroquia_id = any (privado.parroquias_con('usuarios')), false))))
$$;

-- Diócesis cuyo directorio mantiene (canciller)
create function privado.diocesis_directorio() returns bigint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(d.id), '{}') from public.diocesis d
  where (select privado.es_superadmin()) or exists (
    select 1 from public.asignaciones a join public.cargos c on c.cargo = a.cargo
    where a.usuario_id = (select privado.usuario()) and a.diocesis_id = d.id and 'directorio' = any (c.permisos))
$$;

-- ---------------------------------------------------------------------
-- PERMISOS BASE: nada para visitantes; lo justo para usuarios con sesión
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
alter default privileges in schema privado revoke all on functions from public;
revoke all on all functions in schema privado from public;
grant usage on schema privado to authenticated;
grant execute on all functions in schema privado to authenticated;
grant execute on function public.sin_tildes(text) to authenticated;

grant select on public.diocesis, public.vicarias, public.decanatos, public.parroquias, public.clerigos, public.cargos,
  public.usuarios, public.asignaciones, public.feligreses, public.bautismos, public.confirmaciones, public.bodas,
  public.constancias, public.auditoria to authenticated;
grant insert, update, delete on public.diocesis, public.vicarias, public.decanatos, public.parroquias, public.clerigos to authenticated;
grant insert, update, delete on public.feligreses to authenticated;
-- Los libros no tienen permiso de borrado para nadie: se anulan con anular_sacramento()
grant insert, update on public.bautismos, public.confirmaciones, public.bodas to authenticated;
-- Los cargos se dan y se quitan solo con guardar_asignaciones()
grant update (nombre_completo, email, es_superadmin, activo) on public.usuarios to authenticated;
grant delete on public.constancias to authenticated;

alter table public.diocesis       enable row level security;
alter table public.vicarias       enable row level security;
alter table public.decanatos      enable row level security;
alter table public.parroquias     enable row level security;
alter table public.clerigos       enable row level security;
alter table public.cargos         enable row level security;
alter table public.usuarios       enable row level security;
alter table public.asignaciones   enable row level security;
alter table public.feligreses     enable row level security;
alter table public.bautismos      enable row level security;
alter table public.confirmaciones enable row level security;
alter table public.bodas          enable row level security;
alter table public.constancias    enable row level security;
alter table public.auditoria      enable row level security;
alter table public.lugares        enable row level security;

-- ---------------------------------------------------------------------
-- REGLAS (RLS)
-- ---------------------------------------------------------------------
-- Directorio: lo lee cualquier usuario activo (se necesita en los formularios)
create policy ver on public.cargos    for select to authenticated using ((select privado.usuario()) is not null);
create policy ver on public.diocesis  for select to authenticated using ((select privado.usuario()) is not null);
create policy ver on public.vicarias  for select to authenticated using ((select privado.usuario()) is not null);
create policy ver on public.decanatos for select to authenticated using ((select privado.usuario()) is not null);
create policy ver on public.parroquias for select to authenticated using ((select privado.usuario()) is not null);
create policy ver on public.clerigos  for select to authenticated using ((select privado.usuario()) is not null);

-- La estructura (diócesis, vicarías, decanatos y qué parroquias existen) la define solo el superadministrador,
-- porque de ella depende quién ve cada parroquia
create policy crear    on public.diocesis for insert to authenticated with check ((select privado.es_superadmin()));
create policy cambiar  on public.diocesis for update to authenticated
  using (id = any ((select privado.diocesis_directorio())::bigint[])) with check (id = any ((select privado.diocesis_directorio())::bigint[]));
create policy eliminar on public.diocesis for delete to authenticated using ((select privado.es_superadmin()));

create policy crear    on public.vicarias for insert to authenticated with check ((select privado.es_superadmin()));
create policy cambiar  on public.vicarias for update to authenticated using ((select privado.es_superadmin())) with check ((select privado.es_superadmin()));
create policy eliminar on public.vicarias for delete to authenticated using ((select privado.es_superadmin()));

create policy crear    on public.decanatos for insert to authenticated with check ((select privado.es_superadmin()));
create policy cambiar  on public.decanatos for update to authenticated using ((select privado.es_superadmin())) with check ((select privado.es_superadmin()));
create policy eliminar on public.decanatos for delete to authenticated using ((select privado.es_superadmin()));

create policy crear    on public.parroquias for insert to authenticated with check ((select privado.es_superadmin()));
create policy cambiar  on public.parroquias for update to authenticated
  using (diocesis_id = any ((select privado.diocesis_directorio())::bigint[]) or id = any ((select privado.parroquias_con('editar_parroquia'))::bigint[]))
  with check (diocesis_id = any ((select privado.diocesis_directorio())::bigint[]) or id = any ((select privado.parroquias_con('editar_parroquia'))::bigint[]));
create policy eliminar on public.parroquias for delete to authenticated using ((select privado.es_superadmin()));

-- Clérigos: el canciller mantiene los de su diócesis; el párroco agrega celebrantes y edita los de su parroquia
create policy crear    on public.clerigos for insert to authenticated with check (
  (select privado.es_superadmin()) or cardinality((select privado.diocesis_directorio())::bigint[]) > 0 or cardinality((select privado.parroquias_con('clerigos'))::bigint[]) > 0);
create policy cambiar  on public.clerigos for update to authenticated
  using ((select privado.es_superadmin()) or diocesis_id = any ((select privado.diocesis_directorio())::bigint[]) or parroquia_actual_id = any ((select privado.parroquias_con('clerigos'))::bigint[]))
  with check ((select privado.es_superadmin()) or cardinality((select privado.diocesis_directorio())::bigint[]) > 0 or cardinality((select privado.parroquias_con('clerigos'))::bigint[]) > 0);
create policy eliminar on public.clerigos for delete to authenticated using (
  (select privado.es_superadmin()) or diocesis_id = any ((select privado.diocesis_directorio())::bigint[]) or parroquia_actual_id = any ((select privado.parroquias_con('clerigos'))::bigint[]));

-- Usuarios: el superadministrador, todos; el de una parroquia, los suyos; cada quien, su propio perfil
create policy ver     on public.usuarios for select to authenticated using (
  id = (select privado.usuario()) or (select privado.es_superadmin()) or id = any ((select privado.usuarios_ver())::uuid[]));
create policy cambiar on public.usuarios for update to authenticated using (privado.gestiona_usuario(id)) with check (privado.gestiona_usuario(id));
create policy ver     on public.asignaciones for select to authenticated using (
  usuario_id = (select privado.usuario()) or (select privado.es_superadmin()) or usuario_id = any ((select privado.usuarios_ver())::uuid[]));

-- Feligreses: todas las parroquias ven la ficha completa; solo la edita la parroquia responsable
create policy ver      on public.feligreses for select to authenticated using ((select privado.usuario()) is not null);
create policy crear    on public.feligreses for insert to authenticated with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]));
create policy cambiar  on public.feligreses for update to authenticated
  using (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[])) with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]));
create policy eliminar on public.feligreses for delete to authenticated using (parroquia_id = any ((select privado.parroquias_con('eliminar_feligres'))::bigint[]));

-- Libros: ver según jerarquía; registrar y corregir solo en la propia parroquia; lo anulado no se toca
create policy ver     on public.bautismos for select to authenticated using (parroquia_id = any ((select privado.parroquias_ver())::bigint[]));
create policy crear   on public.bautismos for insert to authenticated with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null);
create policy cambiar on public.bautismos for update to authenticated
  using (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null) with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]));
create policy ver     on public.confirmaciones for select to authenticated using (parroquia_id = any ((select privado.parroquias_ver())::bigint[]));
create policy crear   on public.confirmaciones for insert to authenticated with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null);
create policy cambiar on public.confirmaciones for update to authenticated
  using (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null) with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]));
create policy ver     on public.bodas for select to authenticated using (parroquia_id = any ((select privado.parroquias_ver())::bigint[]));
create policy crear   on public.bodas for insert to authenticated with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null);
create policy cambiar on public.bodas for update to authenticated
  using (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]) and anulado_en is null) with check (parroquia_id = any ((select privado.parroquias_con('registrar'))::bigint[]));

-- Constancias: se crean con emitir_constancia(); del historial solo borra el administrador, como antes
create policy ver      on public.constancias for select to authenticated using (parroquia_id = any ((select privado.parroquias_ver())::bigint[]));
create policy eliminar on public.constancias for delete to authenticated using (parroquia_id = any ((select privado.parroquias_con('usuarios'))::bigint[]));

-- Auditoría: el superadministrador ve todo; el párroco y el administrador de la parroquia, lo de la suya. Nadie la modifica.
create policy ver on public.auditoria for select to authenticated using (
  (select privado.es_superadmin()) or parroquia_id = any ((select privado.parroquias_con('auditoria'))::bigint[]));
