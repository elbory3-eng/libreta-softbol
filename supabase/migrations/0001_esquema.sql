create table public.ligas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  modalidad text not null default 'lento' check (modalidad in ('lento', 'rapido')),
  permite_robos boolean not null default true,
  entradas smallint not null default 7 check (entradas between 3 and 9),
  nocaut jsonb not null
    default '[{"carreras":15,"entrada":3},{"carreras":10,"entrada":5}]'::jsonb
    check (jsonb_typeof(nocaut) = 'array'),
  creada timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users (id),
  nombre text not null check (length(trim(nombre)) between 1 and 80)
);

create table public.equipos (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  logo_ruta text,
  archivado boolean not null default false,
  unique (id, liga_id)
);

create table public.miembros (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  usuario_id uuid not null references public.perfiles (id),
  rol text not null check (rol in ('admin', 'manager', 'lector')),
  equipo_id uuid,
  foreign key (equipo_id, liga_id) references public.equipos (id, liga_id),
  constraint miembros_equipo_segun_rol check ((rol = 'manager') = (equipo_id is not null)),
  constraint miembros_uno_por_liga unique (liga_id, usuario_id)
);

create table public.invitaciones (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  codigo_hash text not null unique,
  rol text not null check (rol in ('admin', 'manager', 'lector')),
  equipo_id uuid,
  vence timestamptz not null default now() + interval '14 days',
  usada_por uuid references public.perfiles (id),
  usada timestamptz,
  creada_por uuid references public.perfiles (id),
  creada timestamptz not null default now(),
  foreign key (equipo_id, liga_id) references public.equipos (id, liga_id),
  check ((rol = 'manager') = (equipo_id is not null))
);

create table public.jugadores (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  equipo_id uuid not null,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  numero text not null default '' check (length(numero) <= 3),
  foto_ruta text,
  posicion text not null default 'BD',
  activo boolean not null default true,
  foreign key (equipo_id, liga_id) references public.equipos (id, liga_id),
  unique (id, liga_id)
);
create index jugadores_por_equipo on public.jugadores (equipo_id);

create table public.temporadas (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  actual boolean not null default false,
  unique (id, liga_id)
);
create unique index temporadas_una_actual on public.temporadas (liga_id) where actual;

create table public.juegos (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  temporada_id uuid not null,
  jornada smallint,
  fecha date not null,
  hora time,
  cancha text not null default '',
  visitante_id uuid not null,
  local_id uuid,
  rival_externo text not null default '',
  estado text not null default 'programado' check (estado in ('programado', 'en_vivo', 'final')),
  reglas jsonb,
  oficial_visitante smallint check (oficial_visitante between 0 and 99),
  oficial_local smallint check (oficial_local between 0 and 99),
  motivo_oficial text,
  lanzador_ganador uuid,
  lanzador_perdedor uuid,
  actualizado timestamptz not null default now(),
  foreign key (temporada_id, liga_id) references public.temporadas (id, liga_id),
  foreign key (visitante_id, liga_id) references public.equipos (id, liga_id),
  foreign key (local_id, liga_id) references public.equipos (id, liga_id),
  foreign key (lanzador_ganador, liga_id) references public.jugadores (id, liga_id),
  foreign key (lanzador_perdedor, liga_id) references public.jugadores (id, liga_id),
  constraint juegos_equipos_distintos check (local_id is null or local_id <> visitante_id),
  constraint juegos_rival check ((local_id is null) = (length(trim(rival_externo)) > 0)),
  constraint juegos_oficial check (
    (oficial_visitante is null) = (oficial_local is null)
    and (oficial_visitante is null or length(trim(coalesce(motivo_oficial, ''))) > 0)
  )
);
create index juegos_por_temporada on public.juegos (temporada_id, fecha);

create table public.alineaciones (
  id uuid primary key default gen_random_uuid(),
  liga_id uuid not null references public.ligas (id),
  juego_id uuid not null references public.juegos (id) on delete cascade,
  equipo_id uuid not null,
  lado smallint not null check (lado in (0, 1)),
  orden jsonb not null check (jsonb_typeof(orden) = 'array' and jsonb_array_length(orden) > 0),
  lanzador_inicial uuid not null,
  foreign key (equipo_id, liga_id) references public.equipos (id, liga_id),
  foreign key (lanzador_inicial, liga_id) references public.jugadores (id, liga_id),
  constraint alineaciones_una_por_lado unique (juego_id, lado)
);

create table public.anotadores (
  id uuid primary key default gen_random_uuid(),
  juego_id uuid not null references public.juegos (id) on delete cascade,
  equipo_id uuid not null references public.equipos (id),
  usuario_id uuid not null references public.perfiles (id),
  constraint anotadores_unico unique (juego_id, equipo_id, usuario_id)
);

create table public.jugadas (
  id uuid not null,
  liga_id uuid not null references public.ligas (id),
  juego_id uuid not null references public.juegos (id),
  equipo_id uuid not null,
  media smallint not null check (media between 0 and 59),
  pos numeric not null check (pos > 0),
  tipo text not null
    check (tipo in ('turno', 'corredor', 'cambio', 'lanzador', 'fildeo', 'fin_media')),
  datos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(datos) = 'object' and length(datos::text) <= 4000),
  anulada boolean not null default false,
  creada_por uuid references public.perfiles (id),
  creada timestamptz not null default now(),
  foreign key (equipo_id, liga_id) references public.equipos (id, liga_id),
  constraint jugadas_pkey primary key (id),
  constraint jugadas_pos_unica unique (juego_id, equipo_id, media, pos)
);

create table public.jugadas_historial (
  id bigint generated always as identity primary key,
  jugada_id uuid not null references public.jugadas (id),
  liga_id uuid not null,
  juego_id uuid not null,
  datos_antes jsonb not null,
  anulada_antes boolean not null,
  por uuid,
  cuando timestamptz not null default clock_timestamp()
);
create index historial_por_jugada on public.jugadas_historial (jugada_id);
create index historial_por_autor on public.jugadas_historial (por, liga_id);
create index jugadas_por_autor on public.jugadas (creada_por, liga_id);
