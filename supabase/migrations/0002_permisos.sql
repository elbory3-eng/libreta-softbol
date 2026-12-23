-- Supabase concede todo por defecto en public: se quita y se da solo lo necesario.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

-- ---------- Preguntas de permiso ----------
create function public.es_miembro(p_liga uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros m where m.liga_id = p_liga and m.usuario_id = auth.uid()
  );
$$;

create function public.es_admin(p_liga uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros m
    where m.liga_id = p_liga and m.usuario_id = auth.uid() and m.rol = 'admin'
  );
$$;

create function public.dirige(p_equipo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.equipos e
    join public.miembros m on m.liga_id = e.liga_id and m.usuario_id = auth.uid()
    where e.id = p_equipo and (m.rol = 'admin' or m.equipo_id = e.id)
  );
$$;

create function public.puede_anotar(p_juego uuid, p_equipo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.juegos j
    join public.miembros m on m.liga_id = j.liga_id and m.usuario_id = auth.uid()
    where j.id = p_juego
      and p_equipo in (j.visitante_id, j.local_id)
      and (
        m.rol = 'admin'
        or m.equipo_id = p_equipo
        or exists (
          select 1 from public.anotadores a
          where a.juego_id = j.id and a.equipo_id = p_equipo and a.usuario_id = m.usuario_id
        )
      )
  );
$$;

create function public.comparte_liga(p_usuario uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros yo
    join public.miembros otro on otro.liga_id = yo.liga_id
    where yo.usuario_id = auth.uid() and otro.usuario_id = p_usuario
  )
  -- Quien ya no es miembro sigue teniendo nombre en las jugadas que anotó o corrigió.
  or exists (
    select 1 from public.miembros yo
    join public.jugadas g on g.liga_id = yo.liga_id
    where yo.usuario_id = auth.uid() and g.creada_por = p_usuario
  )
  or exists (
    select 1 from public.miembros yo
    join public.jugadas_historial h on h.liga_id = yo.liga_id
    where yo.usuario_id = auth.uid() and h.por = p_usuario
  );
$$;

-- Ruta de imagen: <liga_id>/<equipo_id>/<uuid>.<jpg|png>
create function public.ve_imagen(p_ruta text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros m
    where m.usuario_id = auth.uid() and m.liga_id::text = split_part(p_ruta, '/', 1)
  );
$$;

create function public.sube_imagen(p_ruta text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.equipos e
    where e.liga_id::text = split_part(p_ruta, '/', 1)
      and e.id::text = split_part(p_ruta, '/', 2)
      and public.dirige(e.id)
  );
$$;

-- ---------- Jugadores dentro de una jugada ----------
-- Todo se compara como texto: un id mal escrito da `jugador_ajeno`, nunca un error de conversión.
create function public.como_lista(p_valor jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when p_valor is null or jsonb_typeof(p_valor) = 'null' then '[]'::jsonb
    when jsonb_typeof(p_valor) = 'array' then p_valor
    else '["forma_invalida"]'::jsonb
  end;
$$;

-- p_rival = false: ids del equipo que escribe. p_rival = true: corredores del otro equipo (`sucias`).
create function public.ids_de_jugada(p_datos jsonb, p_rival boolean) returns setof text
language sql immutable set search_path = '' as $$
  select t.quien from (
    select p_datos ->> k.clave as quien, false as rival
    from unnest(array['bateador_id', 'jugador_id', 'sale', 'entra', 'error_de']) as k (clave)
    union all
    select case when jsonb_typeof(o.valor) = 'object' then o.valor ->> 'saca' else 'forma_invalida' end,
      false
    from jsonb_array_elements(public.como_lista(p_datos -> 'outs')) as o (valor)
    union all
    select a.quien, false
    from jsonb_array_elements(public.como_lista(p_datos -> 'outs')) as o (valor)
    cross join lateral
      jsonb_array_elements_text(public.como_lista(o.valor -> 'asisten')) as a (quien)
    union all
    select s.quien, true
    from jsonb_array_elements_text(public.como_lista(p_datos -> 'sucias')) as s (quien)
  ) t
  where t.quien is not null and t.rival = p_rival;
$$;

-- Es del equipo hoy, o estaba en su alineación de ese juego aunque después lo pasaran a otro.
create function public.juega_en(p_juego uuid, p_equipo uuid, p_jugador text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jugadores g where g.id::text = p_jugador and g.equipo_id = p_equipo
  ) or exists (
    select 1 from public.alineaciones a
    cross join lateral jsonb_array_elements(a.orden) as o (valor)
    where a.juego_id = p_juego and a.equipo_id = p_equipo
      and o.valor ->> 'jugador_id' = p_jugador
  );
$$;

-- ---------- Triggers ----------
create function public.jugadas_validar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.juegos%rowtype;
  batea uuid;
  lanza uuid;
  de_fuera boolean;
  antes jsonb := '{}'::jsonb;
begin
  -- Bloquea el juego: dos envíos a la vez pasan uno detrás del otro.
  select * into j from public.juegos where id = new.juego_id for update;
  if not found or not public.puede_anotar(new.juego_id, new.equipo_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if j.estado = 'programado' or (j.estado = 'final' and not public.es_admin(j.liga_id)) then
    raise exception 'juego_no_en_vivo';
  end if;
  if new.media % 2 = 0 then
    batea := j.visitante_id;
    lanza := j.local_id;
  else
    batea := j.local_id;
    lanza := j.visitante_id;
  end if;
  -- Rival de fuera: el equipo de la liga anota también la mitad del rival.
  de_fuera := j.local_id is null and new.media % 2 = 1;
  if de_fuera then
    batea := j.visitante_id;
  end if;
  if new.tipo in ('turno', 'corredor', 'fin_media') and new.equipo_id is distinct from batea then
    raise exception 'no_es_tu_mitad';
  end if;
  if new.tipo in ('lanzador', 'fildeo') and new.equipo_id is distinct from lanza then
    raise exception 'no_es_tu_mitad';
  end if;
  -- Solo se revisan los ids nuevos: anular o corregir una jugada vieja no depende de un traspaso.
  if tg_op = 'UPDATE' then
    antes := old.datos;
  end if;
  if new.datos is distinct from antes then
    if exists (
      select 1 from public.ids_de_jugada(new.datos, false) as x (quien)
      where x.quien not in (select public.ids_de_jugada(antes, false))
        and not (case
          when de_fuera and new.tipo in ('turno', 'corredor')
            then x.quien ~ '^externo:([1-9]|10)$'
          else public.juega_en(new.juego_id, new.equipo_id, x.quien)
        end)
    ) or exists (
      select 1 from public.ids_de_jugada(new.datos, true) as x (quien)
      where x.quien not in (select public.ids_de_jugada(antes, true))
        and not (case
          when de_fuera then x.quien ~ '^externo:([1-9]|10)$'
          else public.juega_en(new.juego_id, batea, x.quien)
        end)
    ) then
      raise exception 'jugador_ajeno';
    end if;
  end if;
  new.liga_id := j.liga_id;
  if tg_op = 'INSERT' then
    new.creada_por := auth.uid();
    new.creada := now();
    new.anulada := false;
  end if;
  return new;
end;
$$;
create trigger jugadas_validar before insert or update on public.jugadas
for each row execute function public.jugadas_validar();

create function public.jugadas_rastro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (old.datos, old.anulada) is distinct from (new.datos, new.anulada) then
    insert into public.jugadas_historial
      (jugada_id, liga_id, juego_id, datos_antes, anulada_antes, por)
    values (old.id, old.liga_id, old.juego_id, old.datos, old.anulada, auth.uid());
  end if;
  update public.juegos set actualizado = clock_timestamp() where id = new.juego_id;
  return null;
end;
$$;
create trigger jugadas_rastro after insert or update on public.jugadas
for each row execute function public.jugadas_rastro();

create function public.juegos_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.visitante_id, old.local_id) is distinct from (new.visitante_id, new.local_id) then
    if old.estado <> 'programado' then
      raise exception 'juego_no_programado';
    end if;
    -- Otros equipos: lo preparado para los de antes ya no sirve.
    delete from public.alineaciones where juego_id = old.id;
    delete from public.anotadores where juego_id = old.id;
  end if;
  new.actualizado := clock_timestamp();
  return new;
end;
$$;
create trigger juegos_antes before update on public.juegos
for each row execute function public.juegos_antes();

-- El manager cambia nombre y logo; archivar es del administrador. Sin sesión es el SQL Editor.
create function public.equipos_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archivado is distinct from old.archivado
    and auth.uid() is not null and not public.es_admin(old.liga_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger equipos_antes before update on public.equipos
for each row execute function public.equipos_antes();

create function public.alineaciones_validar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.juegos%rowtype;
begin
  select * into j from public.juegos where id = new.juego_id for update;
  if not found
    or new.equipo_id is distinct from (case new.lado when 0 then j.visitante_id else j.local_id end)
  then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if exists (select 1 from public.jugadas where juego_id = new.juego_id) then
    raise exception 'juego_con_jugadas';
  end if;
  if jsonb_typeof(new.orden) <> 'array' then
    raise exception 'jugador_ajeno';
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.orden) as o (valor)
    where not exists (
      select 1 from public.jugadores g
      where g.id::text = o.valor ->> 'jugador_id' and g.equipo_id = new.equipo_id
    )
  ) or not exists (
    select 1 from public.jugadores g
    where g.id = new.lanzador_inicial and g.equipo_id = new.equipo_id
  ) then
    raise exception 'jugador_ajeno';
  end if;
  new.liga_id := j.liga_id;
  return new;
end;
$$;
create trigger alineaciones_validar before insert or update on public.alineaciones
for each row execute function public.alineaciones_validar();

-- ---------- Acciones ----------
create function public.crear_liga(p_liga text, p_modalidad text, p_nombre text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  nueva uuid;
begin
  if auth.uid() is null then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(4711);
  if exists (select 1 from public.ligas) then
    raise exception 'ya_hay_liga';
  end if;
  insert into public.perfiles (id, nombre) values (auth.uid(), p_nombre)
    on conflict (id) do update set nombre = excluded.nombre;
  insert into public.ligas (nombre, modalidad) values (p_liga, p_modalidad) returning id into nueva;
  insert into public.miembros (liga_id, usuario_id, rol) values (nueva, auth.uid(), 'admin');
  insert into public.temporadas (liga_id, nombre, actual) values (nueva, 'Temporada 1', true);
  return nueva;
end;
$$;

create function public.crear_invitacion(p_liga uuid, p_rol text, p_equipo uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  codigo text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.es_admin(p_liga) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  insert into public.invitaciones (liga_id, codigo_hash, rol, equipo_id, creada_por)
  values (p_liga, encode(sha256(convert_to(codigo, 'UTF8')), 'hex'), p_rol, p_equipo, auth.uid());
  return codigo;
end;
$$;

create function public.canjear_invitacion(p_codigo text, p_nombre text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.invitaciones%rowtype;
begin
  if auth.uid() is null then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  select * into i from public.invitaciones
  where codigo_hash = encode(sha256(convert_to(p_codigo, 'UTF8')), 'hex')
    and usada is null and vence > now()
  for update;
  if not found then
    raise exception 'codigo_invalido';
  end if;
  if public.es_miembro(i.liga_id) then
    raise exception 'ya_es_miembro';
  end if;
  insert into public.perfiles (id, nombre) values (auth.uid(), p_nombre)
    on conflict (id) do update set nombre = excluded.nombre;
  insert into public.miembros (liga_id, usuario_id, rol, equipo_id)
  values (i.liga_id, auth.uid(), i.rol, i.equipo_id);
  update public.invitaciones set usada = now(), usada_por = auth.uid() where id = i.id;
  return i.liga_id;
end;
$$;

create function public.usar_temporada(p_temporada uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  liga uuid;
begin
  select liga_id into liga from public.temporadas where id = p_temporada;
  if liga is null or not public.es_admin(liga) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  update public.temporadas set actual = false where liga_id = liga and actual;
  update public.temporadas set actual = true where id = p_temporada;
end;
$$;

-- Bloquea los dos equipos, siempre en el mismo orden, y exige que ninguno tenga otro juego en vivo.
create function public.exigir_equipos_libres(p_juego uuid, p_visitante uuid, p_local uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.equipos where id in (p_visitante, p_local) order by id for no key update;
  if exists (
    select 1 from public.juegos o
    where o.estado = 'en_vivo' and o.id <> p_juego
      and (o.visitante_id in (p_visitante, p_local) or o.local_id in (p_visitante, p_local))
  ) then
    raise exception 'equipo_ocupado';
  end if;
end;
$$;

create function public.iniciar_juego(p_juego uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.juegos%rowtype;
begin
  select * into j from public.juegos where id = p_juego for update;
  if not found or not (
    public.puede_anotar(j.id, j.visitante_id) or public.puede_anotar(j.id, j.local_id)
  ) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if j.estado <> 'programado' then
    raise exception 'juego_no_programado';
  end if;
  if not exists (
    select 1 from public.alineaciones
    where juego_id = j.id and lado = 0 and equipo_id = j.visitante_id
  ) or (j.local_id is not null and not exists (
    select 1 from public.alineaciones
    where juego_id = j.id and lado = 1 and equipo_id = j.local_id
  )) then
    raise exception 'falta_alineacion';
  end if;
  perform public.exigir_equipos_libres(j.id, j.visitante_id, j.local_id);
  update public.juegos set estado = 'en_vivo', reglas = (
    select jsonb_build_object('modalidad', l.modalidad, 'permite_robos', l.permite_robos,
      'entradas', l.entradas, 'nocaut', l.nocaut)
    from public.ligas l where l.id = j.liga_id
  ) where id = j.id;
end;
$$;

create function public.cerrar_juego(p_juego uuid, p_ganador uuid default null, p_perdedor uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.juegos%rowtype;
begin
  select * into j from public.juegos where id = p_juego for update;
  if not found or not (
    public.puede_anotar(j.id, j.visitante_id) or public.puede_anotar(j.id, j.local_id)
  ) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if j.estado <> 'en_vivo' then
    raise exception 'juego_no_en_vivo';
  end if;
  if exists (
    select 1 from unnest(array[p_ganador, p_perdedor]) as x (quien)
    where x.quien is not null
      and not public.juega_en(j.id, j.visitante_id, x.quien::text)
      and not public.juega_en(j.id, j.local_id, x.quien::text)
  ) then
    raise exception 'jugador_ajeno';
  end if;
  update public.juegos
  set estado = 'final', lanzador_ganador = p_ganador, lanzador_perdedor = p_perdedor
  where id = j.id;
end;
$$;

create function public.reabrir_juego(p_juego uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.juegos%rowtype;
begin
  select * into j from public.juegos where id = p_juego for update;
  if not found or not public.es_admin(j.liga_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if j.estado <> 'final' then
    raise exception 'juego_no_final';
  end if;
  perform public.exigir_equipos_libres(j.id, j.visitante_id, j.local_id);
  update public.juegos set estado = 'en_vivo' where id = j.id;
end;
$$;

-- Borra solo juegos programados y sin ninguna jugada. p_juego limita el borrado a uno.
create function public.borrar_programados(p_temporada uuid, p_juego uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  liga uuid;
  borrados integer;
begin
  select liga_id into liga from public.temporadas where id = p_temporada;
  if liga is null or not public.es_admin(liga) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  delete from public.juegos j
  where j.temporada_id = p_temporada and j.estado = 'programado'
    and (p_juego is null or j.id = p_juego)
    and not exists (select 1 from public.jugadas x where x.juego_id = j.id);
  get diagnostics borrados = row_count;
  return borrados;
end;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.es_miembro(uuid), public.es_admin(uuid), public.dirige(uuid),
  public.puede_anotar(uuid, uuid), public.comparte_liga(uuid),
  public.ve_imagen(text), public.sube_imagen(text),
  public.crear_liga(text, text, text), public.crear_invitacion(uuid, text, uuid),
  public.canjear_invitacion(text, text), public.usar_temporada(uuid),
  public.iniciar_juego(uuid), public.cerrar_juego(uuid, uuid, uuid),
  public.reabrir_juego(uuid), public.borrar_programados(uuid, uuid)
to authenticated;

-- ---------- RLS ----------
alter table public.ligas enable row level security;
alter table public.perfiles enable row level security;
alter table public.equipos enable row level security;
alter table public.miembros enable row level security;
alter table public.invitaciones enable row level security;
alter table public.jugadores enable row level security;
alter table public.temporadas enable row level security;
alter table public.juegos enable row level security;
alter table public.alineaciones enable row level security;
alter table public.anotadores enable row level security;
alter table public.jugadas enable row level security;
alter table public.jugadas_historial enable row level security;

create policy leer on public.ligas for select to authenticated using (public.es_miembro(id));
create policy cambiar on public.ligas for update to authenticated
  using (public.es_admin(id)) with check (public.es_admin(id));

create policy leer on public.perfiles for select to authenticated
  using (id = auth.uid() or public.comparte_liga(id));
create policy cambiar on public.perfiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy leer on public.equipos for select to authenticated using (public.es_miembro(liga_id));
create policy crear on public.equipos for insert to authenticated
  with check (public.es_admin(liga_id));
create policy cambiar on public.equipos for update to authenticated
  using (public.dirige(id)) with check (public.dirige(id));

create policy leer on public.miembros for select to authenticated using (public.es_miembro(liga_id));
create policy cambiar on public.miembros for update to authenticated
  using (public.es_admin(liga_id) and usuario_id <> auth.uid())
  with check (public.es_admin(liga_id));
create policy quitar on public.miembros for delete to authenticated
  using (public.es_admin(liga_id) and usuario_id <> auth.uid());

create policy leer on public.invitaciones for select to authenticated
  using (public.es_admin(liga_id));
create policy quitar on public.invitaciones for delete to authenticated
  using (public.es_admin(liga_id) and usada is null);

create policy leer on public.jugadores for select to authenticated
  using (public.es_miembro(liga_id));
create policy crear on public.jugadores for insert to authenticated
  with check (public.dirige(equipo_id));
create policy cambiar on public.jugadores for update to authenticated
  using (public.dirige(equipo_id)) with check (public.dirige(equipo_id));

create policy leer on public.temporadas for select to authenticated
  using (public.es_miembro(liga_id));
create policy crear on public.temporadas for insert to authenticated
  with check (public.es_admin(liga_id));
create policy cambiar on public.temporadas for update to authenticated
  using (public.es_admin(liga_id)) with check (public.es_admin(liga_id));

create policy leer on public.juegos for select to authenticated using (public.es_miembro(liga_id));
create policy crear on public.juegos for insert to authenticated
  with check (public.es_admin(liga_id));
create policy cambiar on public.juegos for update to authenticated
  using (public.es_admin(liga_id)) with check (public.es_admin(liga_id));

create policy leer on public.alineaciones for select to authenticated
  using (public.es_miembro(liga_id));
create policy crear on public.alineaciones for insert to authenticated
  with check (public.puede_anotar(juego_id, equipo_id));
create policy cambiar on public.alineaciones for update to authenticated
  using (public.puede_anotar(juego_id, equipo_id))
  with check (public.puede_anotar(juego_id, equipo_id));

create policy leer on public.anotadores for select to authenticated
  using (exists (select 1 from public.juegos j where j.id = juego_id and public.es_miembro(j.liga_id)));
create policy crear on public.anotadores for insert to authenticated
  with check (exists (
    select 1 from public.juegos j
    where j.id = juego_id and public.es_admin(j.liga_id) and equipo_id in (j.visitante_id, j.local_id)
  ));
create policy quitar on public.anotadores for delete to authenticated
  using (exists (select 1 from public.juegos j where j.id = juego_id and public.es_admin(j.liga_id)));

create policy leer on public.jugadas for select to authenticated using (public.es_miembro(liga_id));
create policy crear on public.jugadas for insert to authenticated
  with check (public.puede_anotar(juego_id, equipo_id));
create policy cambiar on public.jugadas for update to authenticated
  using (public.puede_anotar(juego_id, equipo_id))
  with check (public.puede_anotar(juego_id, equipo_id));

create policy leer on public.jugadas_historial for select to authenticated
  using (public.es_miembro(liga_id));

-- ---------- GRANT por columna ----------
grant select on public.ligas, public.perfiles, public.equipos, public.miembros, public.jugadores,
  public.temporadas, public.juegos, public.alineaciones, public.anotadores, public.jugadas,
  public.jugadas_historial to authenticated;
grant select (id, liga_id, rol, equipo_id, vence, usada_por, usada, creada)
  on public.invitaciones to authenticated;
grant update (nombre, modalidad, permite_robos, entradas, nocaut) on public.ligas to authenticated;
grant update (nombre) on public.perfiles to authenticated;
grant insert (id, liga_id, nombre, logo_ruta) on public.equipos to authenticated;
grant update (nombre, logo_ruta, archivado) on public.equipos to authenticated;
grant update (rol, equipo_id) on public.miembros to authenticated;
grant delete on public.miembros, public.invitaciones, public.anotadores to authenticated;
grant insert (id, liga_id, equipo_id, nombre, numero, foto_ruta, posicion)
  on public.jugadores to authenticated;
grant update (equipo_id, nombre, numero, foto_ruta, posicion, activo)
  on public.jugadores to authenticated;
grant insert (id, liga_id, nombre) on public.temporadas to authenticated;
grant update (nombre) on public.temporadas to authenticated;
grant insert (id, liga_id, temporada_id, jornada, fecha, hora, cancha, visitante_id, local_id,
  rival_externo) on public.juegos to authenticated;
grant update (jornada, fecha, hora, cancha, visitante_id, local_id, rival_externo,
  oficial_visitante, oficial_local, motivo_oficial) on public.juegos to authenticated;
grant insert (id, juego_id, equipo_id, lado, orden, lanzador_inicial)
  on public.alineaciones to authenticated;
grant update (orden, lanzador_inicial) on public.alineaciones to authenticated;
grant insert (id, juego_id, equipo_id, usuario_id) on public.anotadores to authenticated;
grant insert (id, juego_id, equipo_id, media, pos, tipo, datos) on public.jugadas to authenticated;
grant update (datos, anulada) on public.jugadas to authenticated;

-- ---------- Fotos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imagenes', 'imagenes', false, 307200, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
create policy libreta_ver on storage.objects for select to authenticated
  using (bucket_id = 'imagenes' and public.ve_imagen(name));
create policy libreta_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'imagenes' and public.sube_imagen(name));

-- ---------- Tiempo real ----------
alter publication supabase_realtime add table public.jugadas, public.juegos;
