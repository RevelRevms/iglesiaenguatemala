-- =====================================================================
-- 05. Datos iniciales: jerarquía real de la parroquia y lugares
-- =====================================================================
insert into public.diocesis (nombre, tipo, region) values ('Arquidiócesis de Santiago de Guatemala', 'archidiocesis', 'Guatemala y Sacatepéquez');
insert into public.vicarias (diocesis_id, nombre)
select id, v from public.diocesis, unnest(array['Vicaría del Centro "Nuestra Señora de la Asunción"','Vicaría Nor-Oriente "La Santa Cruz"','Vicaría Nor-Occidente "Nuestra Señora del Rosario"',
  'Vicaría Sur "La Inmaculada Concepción"','Vicaría de Sacatepéquez "Santo Hermano Pedro"']) v;
insert into public.decanatos (diocesis_id, vicaria_id, nombre) select diocesis_id, id, 'Decanato 19' from public.vicarias where nombre like '%Santo Hermano Pedro%';
insert into public.parroquias (nombre, tipo, diocesis_id, decanato_id, municipio, departamento, santo_patrono, festividad_patrono, imagen, redes)
select 'Parroquia San Antonio de Padua', 'parroquia', diocesis_id, id, 'San Antonio Aguas Calientes', 'Sacatepéquez', 'San Antonio de Padua', date '2000-06-13', 'images/sadp.webp',
  '{"facebook":"https://www.facebook.com/Oficialsanantoniodepadua","instagram":"https://www.instagram.com/parro.sanantoniodepadua","x":"https://x.com/san_saac","youtube":"https://youtube.com/@sanantoniodepaduasaac","tiktok":"https://www.tiktok.com/@sanantoniodepaduasaac"}'
from public.decanatos;

insert into public.lugares (campo, valor) select 'departamento', unnest(array['Alta Verapaz','Baja Verapaz','Chimaltenango','Chiquimula','El Progreso','Escuintla','Guatemala','Huehuetenango','Izabal','Jalapa','Jutiapa',
  'Petén','Quetzaltenango','Quiché','Retalhuleu','Sacatepéquez','San Marcos','Santa Rosa','Sololá','Suchitepéquez','Totonicapán','Zacapa']);
insert into public.lugares (campo, valor, departamento) select 'municipio', m, 'Sacatepéquez' from unnest(array['Alotenango','Antigua Guatemala','Ciudad Vieja','Jocotenango','Magdalena Milpas Altas','Pastores',
  'San Antonio Aguas Calientes','San Bartolomé Milpas Altas','San Lucas Sacatepéquez','San Miguel Dueñas','Santa Catarina Barahona','Santa Lucía Milpas Altas','Santa María de Jesús','Santiago Sacatepéquez','Santo Domingo Xenacoj','Sumpango']) m;
delete from public.auditoria;
