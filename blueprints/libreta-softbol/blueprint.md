# Libreta de Softbol — Blueprint

| Campo | Valor |
|---|---|
| Generado | 2026-12-23 |
| Shape | `saas-webapp` (varios usuarios y roles; sin cobros ni página de mercadeo) |
| Runtime track | `ts-node`, con JavaScript puro en vez de TypeScript y npm en vez de pnpm (§20.3) |
| Modo de emisión | bundle: este archivo, `tasks.json`, `epics/`, `workspace/` |
| Versión | 1 |

**Cómo usarlo.** Se construye en `D:/proyectos/libreta-softbol/` (la «raíz»). Corre el Bootstrap de §10
y sigue §9 en orden. `referencia/` ya existe y es de solo lectura. Este documento está completo: si algo
parece faltar, busca primero en la sección que se cita.

---

## 1. Project Overview & Non-Goals

### Vision

Una app web instalable para una liga dominicana de softbol. El manager de cada equipo anota desde su
celular lo que hace **su** equipo; el rival lo ve en vivo, jugada por jugada y con quién anotó cada
carrera, pero no puede cambiarlo. Así no hay discusión por el marcador, y la liga saca sola sus
posiciones, ranking, calendario y estadísticas.

### Current state

| Pieza | Qué hace hoy | Qué se conserva |
|---|---|---|
| `referencia/libreta-de-softbol.html` | app de la liga: equipos, temporadas, calendario, ranking, líderes, posiciones, exportación. Suma totales a mano | interfaz, colores y lógica de liga |
| `referencia/anotador-de-softball.html` | anotador de un solo aparato con un motor que reproduce jugadas | el motor |
| `referencia/prueba-fallos-libreta.py` | guion que demostró los fallos | la lista de fallos |

La base de la app vieja está vacía: no hay datos que mover.

### Target state

App propia en GitHub Pages con Supabase como único servidor. Marcador y estadísticas se calculan
reproduciendo jugadas que nunca se borran.

### Users

| Quién | Qué necesita | Cómo se mide |
|---|---|---|
| Administrador de la liga (1) | crear equipos, invitar, programar, corregir | arma una temporada sin ayuda técnica |
| Manager (uno por equipo, 4 a 12 equipos) | anotar rápido con una mano y mala señal | un sencillo con bases vacías: un toque |
| Jugadores y fanáticos (solo lectura) | ver juegos, posiciones y promedios | todo a dos toques desde Liga |

### Goals — v1 scope

- Anotar un juego entero por los dos equipos, cada uno su bateo, con vista en vivo del rival.
- Seguir anotando sin señal y enviar al volver.
- Modalidad lento o rápido, robos, entradas y nocaut configurables por liga.
- Deshacer y corregir cualquier jugada, con rastro de quién lo hizo.
- Posiciones, ranking, líderes y estadísticas automáticos; calendario con exportación PNG y PDF.

### Non-Goals — explicitly out of scope for v1

| No se construye | Por qué | Se reconsidera cuando |
|---|---|---|
| Pagos o cuotas | nadie lo pidió | la liga quiera cobrar por la app |
| Conteo de bolas y strikes, lanzamientos malos, passed balls | hace lenta la anotación | un manager lo pida tras 5 juegos |
| Video | peso y privacidad de menores | haya presupuesto de almacenamiento |
| Tiendas de apps | la PWA se instala desde el navegador | más de 3 personas no logren instalarla |
| Páginas públicas sin cuenta | hay fotos y nombres de posibles menores | la liga apruebe qué se publica |
| Notificaciones push | más infraestructura | los managers no se enteren de los juegos |
| Botón de confirmar o disputar | la regla acordada: el rival solo ve | haya una disputa que el historial no aclare |
| Decidir solo ganador, perdedor y salvado | reglas con excepciones | se pida tras una temporada |
| Cambiar entre varias ligas | el esquema lo soporta; la interfaz usa una | entre una segunda liga |
| Recuperar clave por correo | el correo de Supabase solo llega a miembros del proyecto | se contrate un proveedor de correo |
| Mantener despierto Supabase automáticamente | v1 documenta cómo reactivarlo | se pause más de una vez en temporada |

### Success metrics

| Métrica | Meta | Cómo se mide |
|---|---|---|
| Jugadas perdidas en el juego piloto | 0 | comparar la lista «No se pudo guardar» y el relato de ambos teléfonos |
| Marcador igual en los dos teléfonos | siempre, tras enviar | juego piloto |
| Tiempo hasta que el rival ve la jugada | 10 s o menos con señal | juego piloto; el sondeo garantiza el tope |

---

## 2. Tech Stack

Las versiones están solo en §11.

| Capa | Elección | Por qué |
|---|---|---|
| Lenguaje | JavaScript, módulos ES, JSDoc | reutiliza el código de `referencia/` y es lo que ya usa el administrador |
| Interfaz | DOM directo con `el()` | cabe en pocas pantallas y evita HTML armado con texto |
| Construcción | Vite | parte el código por pantalla y pone huella en los nombres |
| Datos, cuentas, tiempo real, fotos | Supabase | un solo servicio; los permisos viven en Postgres |
| Sin señal | IndexedDB con `idb` y service worker propio | la jugada se guarda antes de tocar la red |
| Publicación | GitHub Pages con Actions | archivos estáticos, sin servidor que cuidar |
| Pruebas | Vitest, PGlite, fast-check, Playwright | Postgres real sin Docker; navegador real sin descargarlo |
| Orden del código | ESLint y Prettier | reglas propias contra `innerHTML` y fechas UTC |

### Compatibility check

Ninguna combinación prohibida aplica: Supabase Auth es el único proveedor de identidad, las
migraciones SQL son el único camino del esquema y Vitest acepta el Vite elegido. El tablero de Supabase
se usa para leer y para correr esas migraciones, nunca para editar tablas a mano.

---

## 3. Directory Structure

```
libreta-softbol/
├── index.html                      paso 1
├── src/
│   ├── main.js                     paso 1, tabla PANTALLAS y navegación
│   ├── estilos.css                 workspace
│   ├── nucleo/                     dom.js (1) · imagenes.js (10) · calendario.js, exportar.js (11)
│   ├── motor/                      resultados.js, movimientos.js (2) · fusion.js, juego.js,
│   │                               construir.js, narracion.js (3) · promedios.js (4) · temporada.js (14)
│   ├── datos/                      contrato.js, memoria.js, supabase.js (7)
│   ├── sinc/                       cola.js, copias.js, sincronizador.js, en-vivo.js (8)
│   ├── juego/                      alineacion.js, al-bat.js, diamante.js (12) ·
│   │                               defensa.js, corregir.js, cerrar.js (13)
│   └── pantallas/                  liga.js (1, 14) · piezas.js, entrar.js, ajustes.js (9) ·
│                                   equipos.js (10) · calendario.js (11) · juego.js (12) · stats.js (14)
├── public/                         workspace: sw.js, manifest.webmanifest, icono.svg
├── supabase/migrations/            0001_esquema.sql (5) · 0002_permisos.sql (6)
├── tests/
│   ├── apoyo/liga-demo.js          workspace
│   ├── unit/  bd/  paridad/  e2e/  (e2e/apoyo.js viene del workspace)
├── docs/puesta-en-marcha.md        paso 15
├── .github/workflows/publicar.yml  paso 15
├── referencia/                     ya existe; solo lectura
└── blueprints/libreta-softbol/     este bundle; solo lectura, salvo el campo `status` de `tasks.json`
```

### Delta

Todo es nuevo. `referencia/` y `blueprints/` no se tocan, salvo el campo `status` de `tasks.json`.

### Reglas de frontera

| Carpeta | Puede importar | Nunca |
|---|---|---|
| `src/motor` | solo `src/motor` | DOM, red, reloj |
| `src/datos` | `contrato.js` y supabase-js | pantallas, motor |
| `src/sinc` | `datos/contrato.js`, `motor/construir.js`, `idb` | DOM, pantallas |
| `src/nucleo` | solo `src/nucleo` | red, motor |
| `src/juego` | `juego`, `motor`, `sinc`, `nucleo`, `pantallas/piezas.js`, `datos/contrato.js` | supabase-js |
| `src/pantallas` | `pantallas/piezas.js`, `juego`, `motor`, `sinc`, `nucleo`, `datos/contrato.js` | supabase-js |
| `src/main.js` | `backend-elegido`, `sinc`, `nucleo`, `pantallas`, `datos/contrato.js` | supabase-js |

De `datos/contrato.js` las pantallas toman solo `ErrorDatos` y `CODIGOS`, para enseñar los textos.

`backend-elegido` solo lo importa `src/main.js`; las pantallas reciben `ctx.datos`.

---

## 4. Data Model

### Entities

| Tabla | Para qué | Notas |
|---|---|---|
| `ligas` | reglas de la liga | modalidad, robos, entradas, nocaut |
| `perfiles` | nombre de cada persona | mismo id que `auth.users` |
| `miembros` | rol de una persona en la liga | `admin`, `manager` (con equipo) o `lector` |
| `invitaciones` | códigos de un solo uso | solo se guarda la huella; vencen a los 14 días |
| `equipos`, `jugadores` | plantel | se archivan, nunca se borran |
| `temporadas` | una sola `actual` por liga | |
| `juegos` | programación y estado | `reglas` se copia de la liga al iniciar, para que un ajuste no cambie juegos viejos |
| `alineaciones` | orden inicial por lado | se cierra con la primera jugada |
| `anotadores` | suplente autorizado para un juego y equipo | |
| `jugadas` | la única verdad del juego | id creado en el teléfono; se anula, no se borra |
| `jugadas_historial` | versión anterior de cada corrección | solo la escribe un trigger |

### Relationships

Todo cuelga de `ligas`. Un juego tiene visitante y local; si `local_id` es nulo, el local es un rival de
fuera con su nombre en `rival_externo`. Las llaves compuestas `(id, liga_id)` impiden mezclar ligas.

### Indexes

Las llaves únicas cubren las búsquedas por juego. Se agregan índices para juegos por temporada, jugadores
por equipo, historial por jugada y jugadas e historial por autor.

### Schema — `supabase/migrations/0001_esquema.sql` (paso 5, copiar literal)

```sql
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
```

### Permisos — `supabase/migrations/0002_permisos.sql` (paso 6, copiar literal)

```sql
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
```

### Preludio de pruebas — `tests/bd/preludio.sql` (paso 5, copiar literal)

Imita lo que Supabase ya trae. Nunca se corre en Supabase.

```sql
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid;
$$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id),
  name text not null, unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;

create publication supabase_realtime;
```

### Ayudante de pruebas — `tests/bd/apoyo-bd.js` (paso 5, copiar literal)

```js
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const MIGRACIONES = new URL('../../supabase/migrations/', import.meta.url);

/** Base nueva en memoria. `hasta` limita las migraciones, por ejemplo '0001'. */
export async function abrirBase({ hasta = '9999' } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(new URL('./preludio.sql', import.meta.url), 'utf8'));
  const archivos = readdirSync(MIGRACIONES)
    .filter((nombre) => nombre.endsWith('.sql') && nombre.slice(0, 4) <= hasta)
    .sort();
  for (const nombre of archivos) {
    await db.exec(readFileSync(new URL(nombre, MIGRACIONES), 'utf8'));
  }
  return db;
}

/** Carga la liga de prueba saltándose los permisos. */
export async function cargarDemo(db, demo) {
  for (const { id, correo } of demo.usuarios) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, correo]);
  }
  for (const [tabla, filas] of Object.entries(demo.tablas)) {
    if (!filas.length) continue;
    const columnas = Object.keys(filas[0]).join(', ');
    await db.query(
      `insert into public.${tabla} (${columnas}) select ${columnas}
       from jsonb_populate_recordset(null::public.${tabla}, $1::text::jsonb)`,
      [JSON.stringify(filas)],
    );
  }
}

/** Corre una consulta como esa persona (rol authenticated) o, con null, como anon. */
export async function como(db, usuarioId, sql, parametros = []) {
  return db.transaction(async (tx) => {
    const claims = usuarioId ? JSON.stringify({ sub: usuarioId, role: 'authenticated' }) : '';
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.exec(`set local role ${usuarioId ? 'authenticated' : 'anon'}`);
    return tx.query(sql, parametros);
  });
}
```

`pos` es `numeric`: PGlite la devuelve como texto y PostgREST como número.

### Migrations

A mano, numeradas, solo hacia adelante. En producción las corre el administrador en el SQL Editor, en
orden de nombre. Una migración ya aplicada no se edita.

### Seed data

Producción empieza vacía. Las pruebas usan `tests/apoyo/liga-demo.js`.

### Delta

Base nueva; nada que transformar.

---

## 5. API Design

### Conventions

No hay API propia: el navegador habla con Supabase a través de **una sola interfaz**,
`src/datos/contrato.js`, con dos implementaciones, `supabase.js` y `memoria.js`. Cada una exporta
`crearDatos(opciones)`. Todo método asíncrono falla con `ErrorDatos`, cuyo `codigo` es una palabra fija.

| Código | Cuándo | Texto para la gente |
|---|---|---|
| `sin_senal` | no hay red o no respondió | Sin señal. Se enviará cuando vuelva. |
| `sin_permiso` | SQLSTATE 42501, o un cambio que afectó cero filas | No tienes permiso para esto. |
| `pos_ocupada` | SQLSTATE 23505 en `jugadas_pos_unica` | Otro teléfono anotó una jugada en ese mismo lugar. |
| `juego_no_en_vivo` | el juego no está abierto | El juego no está en vivo. |
| `no_es_tu_mitad` | anotas la mitad del otro equipo | Esa mitad le toca al otro equipo. |
| `juego_no_programado`, `juego_no_final`, `juego_con_jugadas` | estado equivocado | El juego ya cambió de estado. Vuelve a abrirlo. |
| `falta_alineacion` | iniciar sin alineación | Falta la alineación de un equipo. |
| `equipo_ocupado` | otro juego en vivo | Ese equipo ya tiene un juego en vivo. Ciérralo primero. |
| `jugador_ajeno` | una jugada, alineación o cierre nombra a alguien que no es del equipo | Ese jugador no es de este equipo. |
| `codigo_invalido` | código usado, vencido o falso | Ese código no sirve. Pide otro al administrador. |
| `ya_es_miembro` / `ya_hay_liga` | repetido | Ya estás en la liga. / La liga ya existe; pide una invitación. |
| `credenciales` / `correo_usado` | Auth | Correo o clave incorrectos. / Ese correo ya tiene cuenta. |
| `desconocido` | cualquier otro | Algo falló. Intenta otra vez. |

### Routes — métodos de `Datos`

| Método | Devuelve | Notas |
|---|---|---|
| `estaConfigurado()` | booleano, sin red | falso si falta la URL o la clave |
| `sesion()` · `alCambiarSesion(fn)` | `{usuario_id, correo}` o null · función para soltar | `sesion()` lee lo guardado en el teléfono y nunca toca la red |
| `registrar(correo, clave)` · `entrar(correo, clave)` · `salir()` | — | registrar deja la sesión abierta |
| `miPerfil()` | `{usuario_id, nombre, miembro, liga}` | `miembro` y `liga` son null sin invitación |
| `listar(tabla, filtros, orden)` | filas | `filtros` por igualdad; páginas de 1000 ordenadas por `orden` y `id` hasta agotar. En `invitaciones` pide la lista exacta `id, liga_id, rol, equipo_id, vence, usada_por, usada, creada`: con `*` la base responde 42501 |
| `insertar(tabla, fila)` · `actualizar(tabla, id, cambios)` · `quitar(tabla, id)` | — | cero filas afectadas es `sin_permiso` |
| `rpc(nombre, argumentos)` | valor | solo las funciones con GRANT de §4 |
| `enviarJugada(fila)` | — | repetir el mismo `id` no falla ni duplica |
| `cambiarJugada(id, {datos?, anulada?})` | — | |
| `jugada(id)` · `jugadasDeJuego(juegoId)` | fila o null · filas | |
| `escuchar(juegoId, alCambio, alEstado)` | función para soltar | `alEstado` recibe `'conectado'` o `'caido'` |
| `subirImagen(ruta, blob)` · `urlImagen(ruta)` | — · URL firmada de 1 hora | |

**La sesión sin señal.** El permiso de Supabase dura una hora; vencido y sin red, `getSession()` responde sin
sesión. Por eso `supabase.js` guarda aparte `{usuario_id, correo}` en `localStorage`, clave `libreta:identidad`: la
escribe al entrar o renovarse, la borra con el evento `SIGNED_OUT`, y es lo que devuelve `sesion()`. Antes de
cada llamada, menos `registrar`, `entrar` y `salir`, mira `getSession()`: si falla por la red
(`AuthRetryableFetchError`), la llamada falla con `sin_senal` y no manda nada. Si responde que no hay sesión y no fue
por la red, borra la identidad y avisa por `alCambiarSesion`: la app pide entrar otra vez y la cola se conserva. Si mandara
la llamada sin sesión, saldría como `anon` y la jugada caería por error en «No se pudo guardar».

**Leer con copia (`src/sinc/copias.js`).** Las pantallas no usan `Datos` a secas, sino
`conCopias({datos, copias, usuarioId, alSenal})`, que tiene los mismos métodos. Va primero a la red; solo con
`sin_senal` usa la copia. Cualquier otro error pasa igual. `alSenal(hay)` avisa si la última lectura llegó, y la
pantalla enseña «Sin señal».

| Lectura | Qué guarda al llegar | Qué da sin señal |
|---|---|---|
| `miPerfil()` | perfil, miembro y liga | lo mismo |
| `listar(tabla, filtros, orden)` en `equipos`, `jugadores`, `temporadas`, `juegos`, `alineaciones`, `anotadores` y `perfiles` | cambia en la copia de esa tabla las filas que cumplen `filtros` por las recibidas | las filas de la copia que cumplen `filtros`, por `orden` y luego `id` |
| `jugadasDeJuego(juegoId)` | las jugadas y el `actualizado` que tenía la fila del juego en la copia **antes** de pedirlas | las jugadas |

Lo que nunca se copió falla con `sin_senal`. `precargar()` lee, tras entrar, la liga, los equipos, los jugadores, las
temporadas y los juegos de la temporada actual; `abrirJuego` deja completo cada juego abierto: su fila, las dos
alineaciones, los suplentes y las jugadas. Todo se guarda por persona. `copias.borrar(usuarioId)` corre al salir; la
cola no se borra.

`insertar` nunca usa upsert, porque los GRANT son por columna. La alineación se guarda con `insertar` la
primera vez y con `actualizar` después.

### Critical endpoints — full detail

**`enviarJugada(fila)`** manda solo `{id, juego_id, equipo_id, media, pos, tipo, datos}`. En Supabase es
`from('jugadas').upsert(fila, { onConflict: 'id', ignoreDuplicates: true })`. Los triggers corren aunque
el id ya exista; por eso, tras cualquier rechazo, el sincronizador pregunta `jugada(id)` antes de darla
por no guardada.

**Forma de `datos` por tipo**

| `tipo` | Lo escribe | `datos` |
|---|---|---|
| `turno` | equipo al bate | `{resultado, bateador_id, movs: [[desde, hasta]], impulsadas}` · desde 0 (bateador) a 3; hasta 0 (out) a 4 (anota) |
| `corredor` | equipo al bate | `{accion: 'SB'\|'ADV'\|'CS'\|'PO', jugador_id, desde}` |
| `cambio` | cualquiera, en su propia alineación | `{puesto, sale, entra, posicion, tras_pos}` · `puesto` desde 0 |
| `lanzador` | equipo a la defensa | `{jugador_id, tras_pos}` |
| `fildeo` | equipo a la defensa | `{jugada_id, tras_pos, outs: [{asisten: [id], saca: id}], error_de, sucias: [jugador_id]}` |
| `fin_media` | equipo al bate | `{}` · cierra la mitad con menos de 3 outs |

`media = (entrada - 1) * 2 + mitad`, con mitad 0 para la alta (batea el visitante) y 1 para la baja.
`tras_pos` es la `pos` de la última jugada ofensiva que se veía al anotar; 0 si no había. Un `fildeo` lleva la misma
`media` que la jugada a la que se refiere.

La base revisa todo id de jugador nuevo en `datos`: `sucias` son corredores del equipo al bate; los demás, del equipo
que escribe. En la mitad de un rival de fuera, `bateador_id`, `jugador_id` de `corredor` y `sucias` son `externo:1` a
`externo:10`.

**Motor — `reproducir({juego, alineaciones, jugadas, reglas})`** (`src/motor/juego.js`). `reglas` es
`juego.reglas` o, si es null, las de la liga.

```
estado = {
  media, entrada, mitad, outs,
  bases: [null, Corredor|null, Corredor|null, Corredor|null],   // {jugador_id, responsable, sucia}
  turno: [n, n],                     // puesto del próximo bateador por lado
  alineacion: [[{jugador_id, posicion}], …], lanzador: [id, id],
  linea: [[carreras por entrada], […]], carreras: [n, n], hits: [n, n], errores: [n, n], dejados: [n, n],
  bateo: {id: {G,PA,AB,R,H,1B,2B,3B,HR,RBI,BB,HBP,K,SB,CS,SF,SH,ROE,GDP}},
  pitcheo: {id: {G,BF,O,H,R,ER,BB,HBP,K,HR}}, fildeo: {id: {PO,A,E}},
  relato: [{jugada_id, media, texto}],
  anuladas: [{jugada_id, media, texto}],   // solo para mostrarlas; texto corto sacado de `datos`
  incompletas: [media], ignoradas: [{jugada_id, motivo}], avisos: [{jugada_id, codigo}],
  terminado, motivo: null | 'regular' | 'nocaut' | 'dejado_en_terreno' | 'cerrado'
}
```

**Orden (`src/motor/fusion.js`, `ordenar(jugadas, juego)`).** Determinista: no depende del orden de
llegada.

1. Deja una sola fila por id. Las de la cola traen `local: true`: gana la del servidor. Entre dos del mismo origen gana la
   de mayor JSON canónico: `JSON.stringify` de `{anulada, datos, equipo_id, media, pos, tipo}`, con `pos` como número y
   las claves de todo objeto ordenadas con `sort()`, comparado con `>`. Después aparta las anuladas en `anuladas`,
   ordenadas con estas mismas reglas; no tocan nada más del estado.
2. Agrupa por `media`, ascendente.
3. En cada media, la **ofensiva** son `turno`, `corredor`, `fin_media` y el `cambio` cuyo equipo batea;
   se ordena por `pos` y luego por `id`. La **defensiva** es el resto. Con rival de fuera, en las medias
   impares todo `cambio` es defensivo.
4. Cada jugada defensiva entra justo después de la última ofensiva con `pos <= tras_pos`; entre varias en
   el mismo punto, por `pos` y luego por `id`.
5. Los `fildeo` no ocupan lugar: se indexan por `jugada_id` antes de reproducir. Si hay varios para la
   misma jugada, vale el de mayor `pos` y luego el de mayor `id`. Va a `ignoradas` si su jugada no existe o está anulada
   (`fildeo_sin_jugada`), si su `media` es otra (`fildeo_de_otra_media`) o si su jugada fue ignorada
   (`fildeo_de_ignorada`).

**Reproducción.** Igual que `replay()` de `referencia/anotador-de-softball.html`, con estas reglas:

| Caso | Regla |
|---|---|
| Bateador | es `bateador_id`. El próximo es el puesto siguiente. Si no era el esperado, aviso `fuera_de_orden` |
| Bateador fuera de la alineación | aviso `fuera_de_alineacion`; el turno cuenta para él y su equipo, y el próximo es el puesto que sigue al que se esperaba |
| Movimientos | primero el corredor más adelantado (3ª, 2ª, 1ª) y al final el bateador. Uno cuyo `desde` está vacío no se aplica; si `desde` se repite, vale el primero; quien no aparece en `movs` se queda en su base |
| Base ocupada | el que ya está ahí no se mueve. El que llega se queda en la base libre más adelantada antes de su destino, sin quedar detrás de donde salió: un corredor siempre tiene al menos su propia base. Si el bateador no tiene ninguna, no queda en base, aunque su turno cuenta. Aviso `base_ocupada`. Un destino hacia atrás deja al corredor donde estaba, con el mismo aviso |
| Nadie desaparece | todo corredor que estaba en base antes de una jugada termina en base, anotado o out |
| Corredor | se busca `jugador_id` en `desde`; si no está ahí, en las demás bases; si no aparece, ignorada `corredor_no_esta`. Si la base siguiente está ocupada, se queda, no suma `SB` y avisa `base_ocupada` |
| Carrera | se le carga al lanzador responsable del corredor. Es limpia salvo que el corredor se embasara por error o esté en `sucias` |
| Error de equipo | cada turno `E`, más cada `error_de` puesto en una jugada que no es `E`. El `error_de` da la E al fildeador |
| Fin de media | 3 outs o `fin_media`. Después, en esa media, `turno` y `corredor` van a `ignoradas` con `media_cerrada`, y su `fildeo` con ellos; `lanzador` y `cambio` se aplican siempre; otro `fin_media` no hace nada |
| Media incompleta | sea M la mayor media con ofensiva. Entra en `incompletas` toda media de 0 a M-1 sin 3 outs ni `fin_media`, también las que no tienen ninguna jugada. M no entra: es la que se está jugando. Si el juego terminó en la media F, no entran F ni las posteriores |
| Media actual | la mayor con ofensiva; si está completa y el juego sigue, la siguiente; sin jugadas, 0 |
| Mitad de trabajo | `mediaDeTrabajo(estado, lado)`: la menor de `incompletas` de ese lado; si no hay, la media actual si es suya; si no, null. Así, quien se quedó sin señal termina su mitad aunque el otro ya empezó la siguiente |
| Ver hasta un punto | `reproducir({…, hasta: media})` ignora las medias posteriores. El panel de quien anota usa ese estado en su mitad de trabajo |
| Final automático | mismas reglas de terreno, nocaut y regulares del motor viejo, solo si no hay incompletas anteriores. Lo posterior: ignorada `juego_terminado` |
| Juego `final` en la base | `terminado` siempre verdadero; motivo `cerrado` si no hubo final automático |
| Marcador oficial | no entra al motor. `marcador(juego, estado)` devuelve el oficial si existe y si no `carreras` |

**Rival de fuera.** Siempre es el local. Su alineación es virtual: ids `externo:1` a `externo:10` en lento
o `externo:9` en rápido, nombre «Rival n», lanzador `externo:P`. El manager de la liga anota las dos
mitades. Las estadísticas de temporada saltan todo id que empiece con `externo:`.

**Fórmulas (`src/motor/promedios.js`).** AVG = H/AB · OBP = (H+BB+HBP)/(AB+BB+HBP+SF) ·
SLG = (1B+2·2B+3·3B+4·HR)/AB · OPS = OBP+SLG · ERA = ER·entradas·3/O · WHIP = (BB+H)·3/O (sin HBP) ·
FPCT = (PO+A)/(PO+A+E). Sin denominador, null, que se muestra como «—».

### Interfaces held constant

Los códigos y etiquetas de `RES`, los movimientos sugeridos, los mensajes de validación, las claves de
estadística y las reglas de final del motor viejo. §9.1 los comprueba.

### Delta

La app vieja guardaba totales; la nueva guarda jugadas. No hay clientes externos que avisar.

---

## 6. Frontend Architecture

### Routes

| Ruta | Módulo | En el menú | Pantalla |
|---|---|---|---|
| `#/liga` | `liga` | sí | en vivo, próximos, posiciones, líderes |
| `#/ranking` | `stats` | sí | ranking por categoría, con mínimos |
| `#/equipos` · `#/equipos/<id>` | `equipos` | sí | lista y plantel |
| `#/calendario` | `calendario` | sí | programar, generar, exportar |
| `#/stats` | `stats` | sí | tabla de bateo, pitcheo y fildeo por equipo |
| `#/ajustes` | `ajustes` | sí | reglas, invitaciones, miembros, salir |
| `#/juego/<id>` | `juego` | no | el juego |
| `#/entrar` · `#/invitacion/<codigo>` | `entrar` | no | públicas |

### Rendering strategy

Todo en el navegador. `src/main.js` carga cada pantalla al abrirla con `import.meta.glob`, así que una
pantalla nueva aparece sola cuando existe su archivo. Rutas con `#` porque Pages no reescribe direcciones.

### Component hierarchy

```
index.html (título, menú, <main>)
└── main.js → pantalla.pintar(raiz, ctx) → función de limpieza opcional
    └── juego.js → alineacion | marcador + diamante + (al-bat | defensa | solo lectura) + relato
```

`ctx` es `{ruta, partes, datos, perfil, sinc, ir(ruta)}`, donde `datos` ya es el que lee con copia (§5). En el paso 1
solo trae `ruta` y `partes`.

### State management

Cada pantalla guarda lo suyo. El estado del juego sale de `reproducir()` sobre filas del servidor más las
de la cola. Nada más se guarda en memoria global.

### Loading, empty, and error states

| Lugar | Cargando | Vacío | Error |
|---|---|---|---|
| Listas | «Cargando…» | frase con el próximo paso, p. ej. «Todavía no hay equipos. Agrega el primero.» | texto de §5 y botón «Reintentar» |
| Juego | «Cargando el juego…» | «Todavía no hay jugadas.» | lo último guardado en el teléfono, con «Sin señal» |
| Cola | — | «Todo guardado» | «No se pudo guardar» con la lista, «Reintentar» y «Descartar» (dos toques) |

---

## 7. Design System

Es el de la Libreta actual. Los valores literales están en `workspace/src/estilos.css`; no se escribe
ningún color fuera de ese archivo.

### Colors

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#f3f5f0` | `#111a14` | fondo |
| `--surface` | `#ffffff` | `#18241c` | tarjetas y campos |
| `--fg` / `--muted` | `#1b2a1f` / `#5d6b61` | `#e8efe8` / `#97a69b` | texto / texto suave y borde de campos |
| `--line` / `--soft` | `#d9dfd5` / `#e4ede4` | `#2b3b30` / `#1f3226` | divisiones / avisos |
| `--accent` / `--accent-fg` | `#1f6b3a` / `#ffffff` | `#5fbf82` / `#0d1a11` | acción principal |
| `--clay` / `--clay-fg` | `#b4532a` / `#ffffff` | `#e08a5f` / `#0d1a11` | en vivo, base ocupada, outs |

| Par riesgoso | Contraste aproximado | Mínimo |
|---|---|---|
| `--muted` sobre `--bg`, claro | 5.1:1 | 4.5:1 |
| `--clay-fg` sobre `--clay`, claro | 5.0:1 | 4.5:1 |
| `--clay-fg` sobre `--clay`, oscuro | 6.8:1 | 4.5:1 |

### Typography

Títulos Space Grotesk, cuerpo Inter, con letra del sistema si no cargan. Cuerpo 15px/1.45; h1 26; h2 17;
h3 15; encabezado de tabla 11 en mayúscula. Números con `tabular-nums`. Campos a 16 px para que iOS no
acerque la pantalla.

### Spacing, radius, elevation

Pasos de 4, 8, 12, 16 y 22 px. Radio 6 en botones y 8 en tarjetas. Sin sombras: se separa con líneas.

### Motion

Ninguna animación decorativa. Se respeta `prefers-reduced-motion`.

### Component style

Una sola acción llena por área; el resto con borde. En la pantalla de anotar, todo lo tocable mide 48 px o
más. Las hojas salen de abajo con `<dialog class="hoja">`.

---

## 8. Authentication & Authorization

### Provider and rationale

Supabase Auth con correo y clave: ya viene con la base y su identidad es la que leen las políticas.

### Flows

1. **Primer administrador:** se registra, ve el campo del código y toca «Crear la liga».
   `crear_liga` solo acepta mientras no exista ninguna.
2. **Invitado:** abre `#/invitacion/<codigo>` recibido por WhatsApp, se registra o entra, escribe su
   nombre y canjea.
3. **Sin invitación:** entra pero no ve nada; la pantalla le pide un código.
4. **Clave olvidada:** el administrador la cambia en el tablero de Supabase. La app no manda correos.

### Route protection

`main.js` manda a `#/entrar` cuando no hay sesión. Eso es comodidad: la protección real es RLS.

### Roles and permissions

| Acción | admin | manager | suplente | lector |
|---|---|---|---|---|
| Ver toda la liga | sí | sí | sí | sí |
| Reglas, invitaciones, miembros, calendario, temporadas | sí | no | no | no |
| Plantel, fotos, logo | todos | su equipo | no | no |
| Alineación y jugadas | ambos lados | su lado | el lado autorizado | no |
| Iniciar y cerrar un juego | sí | si juega su equipo | sí, en ese juego | no |
| Reabrir, marcador oficial, corregir un juego final | sí | no | no | no |

### Sessions

Las maneja supabase-js y se renuevan solas. La cola se guarda por persona: al cambiar de usuario en el
mismo teléfono, cada quien ve solo sus pendientes. «Salir» avisa si quedan jugadas por enviar. Las copias para leer sin
señal también son por persona y se borran al salir; la cola se queda hasta que esa persona vuelva a entrar.

### Multi-tenancy / row-level isolation

Toda fila lleva su liga y RLS está encendido en todas las tablas. `anon` no tiene ningún permiso.

---

## 9. BUILD ORDER

### Reglas

1. En orden y un paso a la vez. Un paso está hecho cuando su Verify termina en 0 y los Verify anteriores
   también.
2. Cada paso toca solo los archivos de su lista. Única excepción: si su compuerta destapa un fallo en un archivo de
   `src/` de un paso anterior, se arregla ahí y se nombra ese archivo en el commit. Al terminar de escribir,
   `npm run format`.
3. Los archivos que vienen del `workspace/` ya existen tras el Bootstrap; ningún paso los crea.
4. Si algo falla, se arregla el código, nunca la prueba ni el criterio.
5. Volver atrás es `git reset --hard <tag del paso anterior>`, y lo hace una persona: borra trabajo sin guardar. El
   agente se detiene, dice qué falló y lo pide.

### Step map

| # | Step | Depends on | Touches | Gate |
|---|---|---|---|---|
| 1 | Cascarón de la app | Bootstrap | `index.html`, `src/main.js`, `src/nucleo/dom.js`, `src/pantallas/liga.js`, `tests/e2e/humo.spec.js` | humo.spec |
| 2 | Resultados y movimientos | 1 | `src/motor/resultados.js`, `src/motor/movimientos.js`, `tests/unit/resultados.test.js`, `tests/unit/movimientos.test.js` | unit |
| 3 | Reproducir el juego | 2 | `src/motor/fusion.js`, `src/motor/juego.js`, `src/motor/construir.js`, `src/motor/narracion.js`, `tests/unit/juego.test.js` | unit |
| 4 | Paridad y regresiones | 3 | `src/motor/promedios.js`, `tests/paridad/motor-viejo.js`, `tests/paridad/paridad.test.js`, `tests/paridad/propiedades.test.js`, `tests/unit/regresiones.test.js` | paridad |
| 5 | Esquema de la base | 1 | `supabase/migrations/0001_esquema.sql`, `tests/bd/preludio.sql`, `tests/bd/apoyo-bd.js`, `tests/bd/esquema.test.js` | bd |
| 6 | Permisos y funciones | 5 | `supabase/migrations/0002_permisos.sql`, `tests/bd/permisos.test.js`, `tests/bd/funciones.test.js` | bd |
| 7 | Capa de datos | 6 | `src/datos/contrato.js`, `src/datos/memoria.js`, `src/datos/supabase.js`, `tests/unit/contrato.test.js`, `tests/unit/memoria.test.js` | unit |
| 8 | Cola sin señal y envío | 3, 7 | `src/sinc/cola.js`, `src/sinc/copias.js`, `src/sinc/sincronizador.js`, `src/sinc/en-vivo.js`, `tests/unit/sincronizador.test.js` | unit |
| 9 | Entrar, invitar y ajustar | 8 | `src/main.js`, `src/pantallas/piezas.js`, `src/pantallas/entrar.js`, `src/pantallas/ajustes.js`, `tests/e2e/entrar.spec.js` | e2e |
| 10 | Equipos y fotos | 9 | `src/pantallas/equipos.js`, `src/nucleo/imagenes.js`, `tests/e2e/equipos.spec.js` | e2e |
| 11 | Calendario y temporadas | 10 | `src/nucleo/calendario.js`, `src/nucleo/exportar.js`, `src/pantallas/calendario.js`, `tests/unit/calendario.test.js`, `tests/e2e/calendario.spec.js` | unit y e2e |
| 12 | Anotar al bate | 4, 11 | `src/pantallas/juego.js`, `src/juego/alineacion.js`, `src/juego/al-bat.js`, `src/juego/diamante.js`, `tests/e2e/anotar.spec.js` | e2e |
| 13 | Defensa, rival y correcciones | 12 | `src/pantallas/juego.js`, `src/juego/defensa.js`, `src/juego/corregir.js`, `src/juego/cerrar.js`, `tests/e2e/rival.spec.js` | e2e |
| 14 | Posiciones y estadísticas | 13 | `src/motor/temporada.js`, `src/pantallas/liga.js`, `src/pantallas/stats.js`, `tests/unit/temporada.test.js`, `tests/e2e/estadisticas.spec.js` | unit y e2e |
| 15 | Sin señal, accesibilidad y publicación | 14 | `tests/e2e/sin-senal.spec.js`, `tests/e2e/accesibilidad.spec.js`, `.github/workflows/publicar.yml`, `docs/puesta-en-marcha.md` | todo |

### Los 10 fallos viejos y dónde quedan imposibles

| # | Fallo | Lo impide | Prueba en |
|---|---|---|---|
| 1 | La impulsada caía al próximo bateador | va dentro del `turno` | paso 4 |
| 2 | El robo se le daba al bateador | `corredor.jugador_id` | paso 4 |
| 3 | El lanzador perdía el tercer out | el pitcheo se deriva del bateo | paso 4 |
| 4 | El jonrón no sumaba carrera | movimiento 0 a 4 | paso 4 |
| 5 | Toques rápidos se pisaban | jugadas con id propio; sin totales | paso 8 |
| 6 | El marcador final a mano se perdía | columnas `oficial_*` | pasos 6 y 13 |
| 7 | «Borrar sin jugar» borraba juegos con jugadas | `borrar_programados` | paso 6 |
| 8 | Después de las 8 p. m. salía la fecha de mañana | `hoyLocal()` | paso 11 |
| 9 | Quitar un jugador borraba sus números | `activo = false` | paso 10 |
| 10 | Se deshacía un solo nivel | `anulada` en cualquier jugada | pasos 12 y 13 |

#### Step 1 — Cascarón de la app

**Do**

Crea estos cinco archivos tal cual. `src/estilos.css`, `public/` y las configuraciones ya vienen del
workspace.

`index.html`

```html
<!doctype html>
<html lang="es-DO">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#1f6b3a" />
    <meta name="description" content="Anotación en vivo y estadísticas de la liga de softbol." />
    <title>Libreta de Softbol</title>
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/svg+xml" href="/icono.svg" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@500;700&display=swap"
    />
    <link rel="stylesheet" href="/src/estilos.css" />
  </head>
  <body>
    <a class="saltar" href="#principal" id="saltar">Saltar al contenido</a>
    <div class="wrap">
      <header>
        <h1>Libreta de Softbol</h1>
        <p class="sub" id="subtitulo">Anotación en vivo y estadísticas de la liga</p>
      </header>
      <nav id="menu" aria-label="Secciones"></nav>
      <main id="principal" tabindex="-1"></main>
    </div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

`src/nucleo/dom.js`

```js
/**
 * Crea un elemento. `text` va por textContent; `onclick` y parecidos agregan el evento.
 * Los aria con valor falso se pasan como texto: { 'aria-pressed': 'false' }.
 * @param {string} etiqueta
 * @param {Record<string, unknown>} [atributos]
 * @param {(Node|string|null|undefined)[]} [hijos]
 */
export function el(etiqueta, atributos = {}, hijos = []) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor == null || valor === false) continue;
    if (nombre === 'text') nodo.textContent = String(valor);
    else if (nombre.startsWith('on')) nodo.addEventListener(nombre.slice(2), valor);
    else nodo.setAttribute(nombre, valor === true ? '' : String(valor));
  }
  nodo.append(...hijos.filter((hijo) => hijo != null));
  return nodo;
}
```

`src/pantallas/liga.js`

```js
import { el } from '../nucleo/dom.js';

/** @param {HTMLElement} raiz */
export function pintar(raiz) {
  raiz.append(
    el('h2', { text: 'Liga' }),
    el('p', { class: 'empty', text: 'Aquí saldrán los juegos y las posiciones.' }),
  );
}
```

`src/main.js`

```js
import { el } from './nucleo/dom.js';

const MODULOS = import.meta.glob('./pantallas/*.js');

export const PANTALLAS = [
  { ruta: 'liga', modulo: 'liga', titulo: 'Liga', menu: true },
  { ruta: 'ranking', modulo: 'stats', titulo: 'Ranking', menu: true },
  { ruta: 'equipos', modulo: 'equipos', titulo: 'Equipos', menu: true },
  { ruta: 'calendario', modulo: 'calendario', titulo: 'Calendario', menu: true },
  { ruta: 'stats', modulo: 'stats', titulo: 'Stats', menu: true },
  { ruta: 'ajustes', modulo: 'ajustes', titulo: 'Ajustes', menu: true },
  { ruta: 'juego', modulo: 'juego', titulo: 'Juego', menu: false },
  { ruta: 'entrar', modulo: 'entrar', titulo: 'Entrar', menu: false },
  { ruta: 'invitacion', modulo: 'entrar', titulo: 'Invitación', menu: false },
];

const menu = document.getElementById('menu');
const principal = document.getElementById('principal');
let limpiar = null;
let vuelta = 0;

const cargador = (pantalla) => MODULOS[`./pantallas/${pantalla.modulo}.js`];

function leerRuta() {
  const [ruta, ...partes] = location.hash.replace(/^#\/?/, '').split('/');
  return { ruta: ruta || 'liga', partes };
}

function pintarMenu(ruta) {
  menu.replaceChildren(
    ...PANTALLAS.filter((p) => p.menu && cargador(p)).map((p) =>
      el('a', {
        href: `#/${p.ruta}`,
        text: p.titulo,
        'aria-current': p.ruta === ruta ? 'page' : null,
      }),
    ),
  );
}

async function mostrar() {
  const turno = ++vuelta;
  limpiar?.();
  limpiar = null;
  const { ruta, partes } = leerRuta();
  const pantalla = PANTALLAS.find((p) => p.ruta === ruta);
  const cargar = pantalla && cargador(pantalla);
  pintarMenu(ruta);
  if (!cargar) {
    principal.replaceChildren(
      el('p', { class: 'empty', text: 'Esa página no existe.' }),
      el('a', { href: '#/liga', text: 'Volver a la liga' }),
    );
    return;
  }
  const raiz = el('div');
  try {
    const modulo = await cargar();
    if (turno !== vuelta) return;
    principal.replaceChildren(raiz);
    const fin = await modulo.pintar(raiz, { ruta, partes });
    if (typeof fin !== 'function') return;
    if (turno === vuelta) limpiar = fin;
    else fin();
  } catch (error) {
    console.error(error);
    if (turno !== vuelta) return;
    principal.replaceChildren(
      el('p', { class: 'err', role: 'alert', text: 'No se pudo abrir esta pantalla.' }),
      el('button', { class: 'btn', type: 'button', text: 'Reintentar', onclick: mostrar }),
    );
  }
}

document.getElementById('saltar').addEventListener('click', (evento) => {
  evento.preventDefault();
  principal.focus();
});
addEventListener('hashchange', mostrar);
mostrar();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.error(error));
}
```

`tests/e2e/humo.spec.js`

```js
import { expect, test } from '@playwright/test';

const SERVIDORES = {
  producción: 'http://127.0.0.1:4173',
  prueba: 'http://127.0.0.1:4174',
};

for (const [nombre, base] of Object.entries(SERVIDORES)) {
  test(`la versión de ${nombre} abre y se puede instalar`, async ({ page }) => {
    const errores = [];
    page.on('pageerror', (error) => errores.push(error.message));
    await page.goto(base);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Libreta de Softbol');
    const activo = await page.evaluate(async () => {
      const registro = await navigator.serviceWorker.ready;
      return Boolean(registro.active);
    });
    expect(activo).toBe(true);
    const manifiesto = await page.evaluate(async () => {
      const enlace = document.querySelector('link[rel="manifest"]');
      return (await fetch(enlace.href)).json();
    });
    expect(manifiesto.short_name).toBe('Libreta');
    expect(errores).toEqual([]);
  });
}

test('una dirección que no existe lo dice', async ({ page }) => {
  await page.goto('/#/no-existe');
  await expect(page.getByText('Esa página no existe.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volver a la liga' })).toBeVisible();
});

test('cabe en 320 px de ancho', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});
```

**Done when**
- [ ] WHEN se abre la raíz en `http://127.0.0.1:4173` y en `http://127.0.0.1:4174` THE SYSTEM SHALL mostrar un título de nivel 1 con el texto `Libreta de Softbol` y ningún error de página
- [ ] WHEN carga la versión construida THE SYSTEM SHALL dejar un service worker activo y servir un manifiesto con `short_name` igual a `Libreta`
- [ ] WHEN la dirección es `#/no-existe` THE SYSTEM SHALL mostrar `Esa página no existe.` y un enlace `Volver a la liga`
- [ ] WHEN la pantalla mide 320 px de ancho THE SYSTEM SHALL no tener desplazamiento horizontal

**Verify**
```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/humo.spec.js   # construye, sirve y abre las dos versiones
test -f dist/manifiesto-archivos.json
```

**Checkpoint**
```bash
git add -A && git commit -m "E1-T1: cascaron de la app"
git tag step-01-cascaron
```

#### Step 2 — Resultados y movimientos

**Do**

Porta de `referencia/anotador-de-softball.html` (`RES`, `BASE_LAB`, `defaultMoves`, `defaultRbi`,
`validateMoves`), con los mismos códigos, etiquetas y mensajes.

- `src/motor/resultados.js`: `RESULTADOS`, `BASES`, `resultadosPara(modalidad, bases, outs)` →
  `[{codigo, etiqueta, disponible}]`. En lento no aparecen `SH` ni `HBP`. `DP` y `FC` no están disponibles
  sin corredores; `DP`, `SF` y `SH`, con 2 outs; `SF`, sin corredor en tercera.
- `src/motor/movimientos.js`: `movimientosDe(codigo, bases)` → `[[desde, hasta]]` ordenado por `desde`;
  `impulsadasDe(codigo, movs)`; `validarMovimientos(movs, outs)` → mensaje o null; `esSimple(codigo, bases)`
  → verdadero con bases vacías, salvo `E`, `DP` y `FC`.
- Las dos pruebas.

**Done when**
- [ ] WHEN se pide `HR` con corredores en primera y tercera THE SYSTEM SHALL proponer que anoten los dos y el bateador, con 3 impulsadas
- [ ] WHEN se pide `BB` con corredores en segunda y tercera THE SYSTEM SHALL dejar a los dos en su base y poner al bateador en primera
- [ ] WHEN dos corredores terminan en la misma base THE SYSTEM SHALL devolver `Dos corredores no pueden quedar en la misma base.`
- [ ] WHEN una jugada sumaría más de 3 outs THE SYSTEM SHALL devolver `Esa jugada daría más de 3 outs.`
- [ ] WHEN la modalidad es `lento` THE SYSTEM SHALL no ofrecer `SH` ni `HBP`

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/resultados.test.js tests/unit/movimientos.test.js   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E1-T2: resultados y movimientos"
git tag step-02-movimientos
```

#### Step 3 — Reproducir el juego

**Do**

Escribe el motor de §5 completo: orden, reproducción, tabla de casos y forma del estado.

- `src/motor/fusion.js`: `ordenar(jugadas, juego)`.
- `src/motor/juego.js`: `reproducir(entrada)` y `marcador(juego, estado)`.
- `src/motor/construir.js`: `nuevaJugada({juego_id, equipo_id, media, tipo, datos}, jugadas, id)`, que
  calcula `pos`; `siguientePos(jugadas, equipo_id, media)` = mayor `pos` redondeada hacia abajo más 1,
  contando también las anuladas; `posEntre(antes, despues)` = punto medio; `turnoDe(estado, codigo, cambios)`;
  `mediaDeTrabajo(estado, lado)`.
  `id` por defecto es `crypto.randomUUID()`.
- `src/motor/narracion.js`: el texto del relato, con las frases del motor viejo. Recibe `nombreDe(id)`; el
  motor lo usa con el id como nombre y la pantalla con los nombres reales.
- `tests/unit/juego.test.js`. Además de los criterios, una prueba por cada fila de la tabla de casos: `corredor_no_esta`,
  `fuera_de_orden`, `fuera_de_alineacion`, bateador sin base libre, los tres motivos de `fildeo` y dos copias locales
  distintas del mismo id.

**Done when**
- [ ] WHEN las mismas jugadas llegan en otro orden o repetidas THE SYSTEM SHALL producir el mismo estado, y entre la copia del servidor y la de la cola usar la del servidor
- [ ] WHEN la defensa anota un lanzador nuevo THE SYSTEM SHALL cargarle solo los bateadores con `pos` mayor que su `tras_pos`, y aplicarlo aunque se anote después del tercer out
- [ ] WHEN a una mitad anterior le faltan outs, aunque no tenga ninguna jugada THE SYSTEM SHALL incluirla en `incompletas` y no declarar el final automático
- [ ] WHEN el local pasa al frente en la baja de la última entrada THE SYSTEM SHALL terminar el juego con motivo `dejado_en_terreno`
- [ ] WHEN una corrección manda a un corredor a una base ocupada THE SYSTEM SHALL dejar quieto al que ya estaba, parar al otro en la base libre más adelantada antes de esa y avisar `base_ocupada`
- [ ] WHEN se anula una jugada THE SYSTEM SHALL producir el mismo estado que sin ella, salvo la lista `anuladas`

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/juego.test.js   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E1-T3: reproducir el juego"
git tag step-03-motor
```

#### Step 4 — Paridad y regresiones

**Do**

- `src/motor/promedios.js`: las fórmulas de §5 (`bateo(b)`, `pitcheo(p, entradas)`, `fildeo(f)`).
- `tests/paridad/motor-viejo.js`: lee `referencia/anotador-de-softball.html`, corta desde `(function(){`
  hasta el comentario `Estado de la interfaz`, le agrega al final la entrega de `replay`, `defaultMoves`,
  `defaultRbi`, `validateMoves`, `derive`, `seed` y `RES`, cierra la función y la corre con `node:vm` y un
  `localStorage` de mentira. No se modifica `referencia/`.
- `tests/paridad/paridad.test.js`: el arnés de §9.1.
  El generador solo produce jugadas válidas: nunca una base ocupada, ni un destino hacia atrás, ni un turno tras el tercer out.
- `tests/paridad/propiedades.test.js`: con fast-check, las propiedades de los criterios. Aparte, a un juego generado se le
  quitan, anulan o cambian jugadas al azar y se comprueba que no hay excepción ni `NaN`, que nunca hay dos corredores en una base y
  que todo el que estaba en base termina en base, anotado o out. Esos juegos rotos no se comparan con el motor viejo.
- `tests/unit/regresiones.test.js`: una prueba por cada fallo 1, 2, 3 y 4 de la tabla de arriba, y una de WHIP con
  un golpeado.

**Done when**
- [ ] WHEN se corre la secuencia de `seed()` en los dos motores THE SYSTEM SHALL dar iguales marcador, línea, hits, errores, dejados, bateo y pitcheo
- [ ] WHEN fast-check genera juegos válidos al azar con turnos, corredores y cambios THE SYSTEM SHALL dar el mismo resultado en los dos motores, salvo WHIP y los textos del relato
- [ ] WHEN se reproduce cualquier juego generado THE SYSTEM SHALL cumplir que las carreras de cada equipo son la suma de su línea, de las anotadas por sus jugadores y de las permitidas por los lanzadores rivales
- [ ] WHEN un sencillo impulsa a un corredor THE SYSTEM SHALL darle la impulsada al bateador de ese turno y no al siguiente
- [ ] WHEN un corredor roba con otro jugador al bate THE SYSTEM SHALL sumar `SB` solo al corredor
- [ ] WHEN el tercer out cierra la mitad THE SYSTEM SHALL contárselo al lanzador que estaba en la lomita

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/paridad tests/unit   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E1-T4: paridad y regresiones"
git tag step-04-paridad
```

#### Step 5 — Esquema de la base

**Do**

Copia de §4, literal, `supabase/migrations/0001_esquema.sql`, `tests/bd/preludio.sql` y
`tests/bd/apoyo-bd.js`. Escribe `tests/bd/esquema.test.js`, que siempre abre con `abrirBase({ hasta: '0001' })`
para que siga pasando cuando exista la segunda migración.

**Done when**
- [ ] WHEN se aplican el preludio y la primera migración a una base vacía THE SYSTEM SHALL crear sin error todas las tablas que declara `0001_esquema.sql`
- [ ] WHEN se guardan dos jugadas con el mismo juego, equipo, media y `pos` THE SYSTEM SHALL rechazar la segunda por `jugadas_pos_unica`
- [ ] WHEN un juego usa un equipo de otra liga THE SYSTEM SHALL rechazarlo por llave foránea
- [ ] WHEN se marca una segunda temporada `actual` en la misma liga THE SYSTEM SHALL rechazarla
- [ ] WHEN se pone marcador oficial sin motivo THE SYSTEM SHALL rechazarlo por `juegos_oficial`

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/bd/esquema.test.js   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E1-T5: esquema de la base"
git tag step-05-esquema
```

#### Step 6 — Permisos y funciones

**Do**

Copia de §4, literal, `supabase/migrations/0002_permisos.sql`. Escribe `tests/bd/permisos.test.js` (tablas,
RLS y triggers) y `tests/bd/funciones.test.js` (funciones), con `abrirBase()`, `cargarDemo()` y `como()`.
Incluye el juego contra un rival de fuera, el suplente autorizado, una persona sin membresía y `anon`; y que el
admin lea `invitaciones` con la lista de columnas de §5. Prueba también:

- `jugador_ajeno` por cada clave con ids: `bateador_id`, `jugador_id`, `sale`, `entra`, `error_de`, `saca`, `asisten` y
  `sucias`; un id que no es uuid; `outs` que no es lista; `externo:3` válido solo en la mitad del rival de fuera.
- `jugador_ajeno` en `orden`, en `lanzador_inicial` y en los lanzadores de `cerrar_juego`.
- Un jugador pasado a otro equipo: su jugada vieja se anula y se corrige sin error.
- El nombre de quien ya no es miembro se lee si anotó o corrigió jugadas de mi liga.

**Done when**
- [ ] WHEN el manager visitante inserta un `turno` en una media impar o con un jugador de otro equipo THE SYSTEM SHALL rechazarlo con `no_es_tu_mitad` o con `jugador_ajeno`
- [ ] WHEN un lector, el rival, una persona sin membresía o `anon` intenta insertar, cambiar o borrar una jugada ajena THE SYSTEM SHALL dejar la tabla igual, y a los dos últimos no devolverles ninguna fila de la liga
- [ ] WHEN se corrige o anula una jugada vieja, aunque su jugador ya esté en otro equipo THE SYSTEM SHALL aceptarlo y guardar en `jugadas_historial` los datos anteriores y quién lo hizo
- [ ] WHEN cambian los equipos de un juego programado THE SYSTEM SHALL borrar sus alineaciones y suplentes, e `iniciar_juego` responder `falta_alineacion` hasta que cada equipo guarde la suya
- [ ] WHEN se repite un código de invitación, un manager archiva su equipo o se reabre un juego de un equipo con otro en vivo THE SYSTEM SHALL rechazarlo con `codigo_invalido`, `sin_permiso` y `equipo_ocupado`, en ese orden
- [ ] WHEN se llama `borrar_programados` y hay un juego con jugadas THE SYSTEM SHALL conservar ese juego, y conservar el marcador oficial al cerrar y reabrir

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/bd   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E2-T1: permisos y funciones"
git tag step-06-permisos
```

#### Step 7 — Capa de datos

**Do**

- `src/datos/contrato.js`: `ErrorDatos`, `CODIGOS` con los textos de §5 y `METODOS` con los nombres de §5.
- `src/datos/memoria.js`: `crearDatos({almacen, sesion, canal, enLinea})`, por defecto `localStorage`,
  `sessionStorage`, `BroadcastChannel` y `navigator.onLine`. Exporta
  `MARCA = 'BACKEND_DE_PRUEBA_EN_MEMORIA'`. La base es
  `{version: 1, usuarios, tablas, imagenes}` en la clave `MARCA`; la sesión, el id del usuario en
  `` `${MARCA}:sesion` ``; los milisegundos de atraso de cada escritura en `` `${MARCA}:demora` ``. Aplica las
  mismas reglas de §4 y los mismos códigos. Relee el almacén justo antes de cada escritura. Con
  `enLinea()` falso, todo falla con `sin_senal`, menos `sesion()`, `estaConfigurado()`, `alCambiarSesion()` y `escuchar()`, que avisa `'caido'`.
- `src/datos/supabase.js`: `crearDatos({url, clave, almacen})`. `almacen` es donde vive `libreta:identidad` (§5, *La
  sesión sin señal*), por defecto `localStorage`. Los otros dos, por defecto `import.meta.env.VITE_SUPABASE_URL` y
  `import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY`. Crea el cliente solo al primer uso, para que importarlo
  sin variables no falle. En los `update` pide `select('id')` y trata cero filas como `sin_permiso`.
  `escuchar` usa `postgres_changes` sobre `jugadas` (filtro `juego_id=eq.<id>`) y `juegos` (filtro `id=eq.<id>`).
- `tests/unit/contrato.test.js` y `tests/unit/memoria.test.js`.

Las marcas de tiempo del backend de prueba salen de `new Date().toJSON()`.

**Done when**
- [ ] WHEN se comparan los dos backends THE SYSTEM SHALL encontrar en ambos todos los nombres de `METODOS` como funciones
- [ ] WHEN se crea el backend de Supabase sin variables THE SYSTEM SHALL devolver `estaConfigurado()` falso sin lanzar error
- [ ] WHEN se envía dos veces la misma jugada al backend de prueba THE SYSTEM SHALL guardar una sola fila y no fallar
- [ ] WHEN el rival envía una jugada de la mitad ajena al backend de prueba THE SYSTEM SHALL fallar con `no_es_tu_mitad`
- [ ] WHEN `enLinea()` es falso THE SYSTEM SHALL fallar con `sin_senal` en todo método de red y no escribir nada
- [ ] WHEN no hay red y la persona ya había entrado THE SYSTEM SHALL devolver su `sesion()` en los dos backends sin hacer ninguna petición

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/contrato.test.js tests/unit/memoria.test.js   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E2-T2: capa de datos"
git tag step-07-datos
```

#### Step 8 — Cola sin señal y envío

**Do**

- `src/sinc/cola.js`: IndexedDB `libreta` con `idb`; almacenes `cola` (en orden de llegada), `enviadas`
  (ids que salieron de este teléfono) y `copias` (llave `[usuario_id, clave]`). Toda entrada lleva
  `usuario_id`. Operaciones: `{op: 'insertar', fila}` o `{op: 'cambiar', id, juego_id, cambios}`. Exporta
  `abrirLibreta()`, que crea los tres, y `conPendientes(filas, cola)`, pura: agrega las filas por insertar con
  `local: true` y aplica los cambios pendientes sobre la fila que haya.
- `src/sinc/copias.js`: `crearCopias()` → `{leer, guardar, borrar}`, `conCopias({datos, copias, usuarioId, alSenal})` y
  `precargar(datos, perfil)`, como en §5, *Leer con copia*. De un juego `final` cuya `actualizado` no cambió,
  `jugadasDeJuego` sale de la copia sin pedirlo otra vez.
- `src/sinc/sincronizador.js`: `crearSincronizador({datos, cola, usuarioId, esperar, alCambiar})` con
  `agregar(op)`, `vaciar()`, `iniciar()`, `detener()`, `reintentar(clave)`, `descartar(clave)`, `estado()`.
  `reintentar` devuelve una rechazada a la cola en su lugar y vacía; si fue por `pos_ocupada`, le da la siguiente `pos`
  libre de esa mitad, porque la persona ya vio el choque. `agregar` termina
  cuando ya está en IndexedDB. Un solo vaciado a la vez, en orden. Con `sin_senal` o `desconocido` se detiene y
  reintenta a 1, 2, 4, 8, 16 y luego cada 30 s, y también con `online` y `visibilitychange`.
  `estado()` da `{situacion, pendientes, rechazadas}`, con `rechazadas` como `[{clave, op, codigo}]` y situación `guardado`, `pendiente`, `sin-senal` o
  `rechazadas`. Recibe los `datos` sin copias: un rechazo se decide con lo que hay en el servidor.
- **Rechazo:** primero pregunta `jugada(id)`; si existe, cuenta como enviada. Con `pos_ocupada`, relee el
  juego: si en ese equipo y media hay una fila ajena a este teléfono (su id no está en `enviadas`), con `pos`
  igual o mayor y tipo `turno`, `corredor` o `fin_media`, y la mía también es de esos tipos, queda en
  «No se pudo guardar». Si no, toma la siguiente `pos` libre, corre detrás las pendientes de ese equipo y media,
  y reintenta. Los demás códigos la dejan en «No se pudo guardar». La cola sigue con la próxima.
- `src/sinc/en-vivo.js`: `abrirJuego({datos, sinc, juegoId, alCambiar})` → `{refrescar, cerrar}`. Relee todo
  al conectar, al recibir un aviso (agrupados cada 250 ms) y al volver a la pantalla; sondea cada 10 s mientras el canal no
  esté `conectado`. Lee primero la fila del juego y después sus jugadas. Recibe los `datos` con copia: por eso el juego abierto queda guardado y se abre sin señal.
- `tests/unit/sincronizador.test.js`: cola, copias y envío, con `fake-indexeddb/auto` importado al inicio.

**Done when**
- [ ] WHEN se agregan 20 jugadas seguidas con el servidor lento THE SYSTEM SHALL guardarlas todas, en orden y sin repetir
- [ ] WHEN el servidor guardó la jugada pero la respuesta se perdió THE SYSTEM SHALL contarla como enviada al reintentar
- [ ] WHEN no hay señal THE SYSTEM SHALL conservar la cola en IndexedDB, y enviarla al volver sin que nadie toque nada
- [ ] WHEN otro teléfono ya anotó un turno en esa `pos` THE SYSTEM SHALL poner la jugada en `rechazadas` con `pos_ocupada`
- [ ] WHEN el servidor rechaza una jugada porque el juego se cerró THE SYSTEM SHALL dejarla en `rechazadas`, seguir con la próxima y, reabierto el juego, guardarla con `reintentar`
- [ ] WHEN una lectura falla con `sin_senal` THE SYSTEM SHALL dar la última copia de esa persona, nunca la de otra, y ninguna después de `borrar`

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/sincronizador.test.js   # 0 fallidas, 0 saltadas
```

**Checkpoint**
```bash
git add -A && git commit -m "E2-T3: cola sin senal y envio"
git tag step-08-cola
```

#### Step 9 — Entrar, invitar y ajustar

**Do**

- `src/main.js`: importa `crearDatos` de `backend-elegido`; lee `sesion()`, envuelve los datos con `conCopias`, pide
  `miPerfil()`, llama `precargar` sin esperar y arma `ctx` (§6). Así abre también sin señal. Sin sesión manda a `#/entrar` y
  esconde el menú; con `estaConfigurado()` falso muestra «Falta configurar la conexión con la base.»
  La comprobación de ruta inexistente va **antes** que la de sesión, para que el paso 1 siga pasando.
  Bajo el menú, el estado del envío: `<p class="estado-sinc" role="status" data-estado="…">` con
  «Todo guardado», «N jugadas por enviar», «Sin señal · N jugadas por enviar» o «No se pudo guardar».
  Sin nada pendiente y sin red dice solo «Sin señal». Si hay rechazadas, debajo va `listaRechazadas`.
- `src/pantallas/piezas.js`: `listaRechazadas({sinc})`, con cada jugada, su motivo en palabras de §5, «Reintentar» y
  «Descartar» (dos toques); `campo`, `boton`, `botonSeguro` (segundo toque en 4 s), `hoja` (`<dialog>`, devuelve
  el foco al cerrar), `aviso`, `lista` (cargando, vacía, error), `avatar`, `etiquetaVivo`.
- `src/pantallas/entrar.js`: entrar o registrarse. Sin membresía enseña primero el campo del código y,
  como acción secundaria, «Crear la liga», que llama `crear_liga`. Si responde `ya_hay_liga`, muestra el texto de §5:
  el navegador no puede saber antes si la liga existe, porque RLS se lo oculta.
- `src/pantallas/ajustes.js`: reglas de la liga; invitar (rol y equipo) y compartir
  `…#/invitacion/<codigo>` con `navigator.share` o copiar; miembros; tema claro u oscuro; salir. Lo de
  administrador solo lo ve el administrador. «Salir», si hay pendientes o rechazadas, primero dice cuántas y pide un segundo
  toque; al salir borra las copias de esa persona y conserva su cola. Salir pide señal.
- `tests/e2e/entrar.spec.js`, con `sembrar` y `abrirComo` de `tests/e2e/apoyo.js`. La jugada rechazada se siembra escribiéndola
  en el almacén `cola` de IndexedDB y recargando.

**Done when**
- [ ] WHEN una persona nueva abre un enlace de invitación, se registra y lo canjea THE SYSTEM SHALL dejarla en la liga con el rol del código
- [ ] WHEN alguien entra sin invitación THE SYSTEM SHALL pedirle un código y no mostrar ningún equipo ni juego
- [ ] WHEN la clave es incorrecta THE SYSTEM SHALL mostrar `Correo o clave incorrectos.` en una región `role="alert"`
- [ ] WHEN un manager abre Ajustes THE SYSTEM SHALL no mostrarle reglas, invitaciones ni miembros
- [ ] WHEN hay una jugada rechazada THE SYSTEM SHALL mostrar la lista `No se pudo guardar` con `Reintentar` y `Descartar`, y avisar antes de `Salir`
- [ ] WHEN se construye la versión de producción THE SYSTEM SHALL no contener el texto `BACKEND_DE_PRUEBA_EN_MEMORIA` en `dist`

**Verify**
```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/humo.spec.js tests/e2e/entrar.spec.js   # 0 fallidas
grep -rq BACKEND_DE_PRUEBA_EN_MEMORIA dist-e2e
status=0; grep -rq BACKEND_DE_PRUEBA_EN_MEMORIA dist || status=$?; test "$status" -eq 1   # 1 = no aparece
```

**Checkpoint**
```bash
git add -A && git commit -m "E2-T4: entrar, invitar y ajustar"
git tag step-09-entrar
```

#### Step 10 — Equipos y fotos

**Do**

- `src/pantallas/equipos.js`: tarjetas de equipos y, en `#/equipos/<id>`, el plantel. Crear equipo (admin);
  logo, jugadores, número, posición y foto (admin o su manager). Archivar un equipo es solo del admin. «Archivar» un jugador pone `activo` en falso;
  los archivados salen aparte con «Reactivar». No existe la acción de borrar.
- `src/nucleo/imagenes.js`: `prepararFoto(archivo)` (JPEG cuadrado de 160 px, calidad 0.8, fondo blanco),
  `prepararLogo(archivo)` (PNG de 128 px máximo) como en la referencia, y `rutaNueva(ligaId, equipoId, ext)`.
  Un archivo que no es imagen da «Ese archivo no es una foto.»
- `tests/e2e/equipos.spec.js`; genera la imagen de prueba en memoria con un `<canvas>`.

**Done when**
- [ ] WHEN un manager agrega un jugador a su equipo THE SYSTEM SHALL mostrarlo en el plantel, también después de recargar
- [ ] WHEN se archiva un jugador THE SYSTEM SHALL conservar su fila y sus jugadas, y ofrecer `Reactivar`
- [ ] WHEN un manager abre otro equipo THE SYSTEM SHALL no mostrar ningún botón de edición
- [ ] WHEN se sube una foto grande THE SYSTEM SHALL guardar un JPEG de 160 por 160 px
- [ ] WHEN el archivo elegido no es una imagen THE SYSTEM SHALL mostrar `Ese archivo no es una foto.` y no guardar nada

**Verify**
```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/equipos.spec.js   # 0 fallidas
```

**Checkpoint**
```bash
git add -A && git commit -m "E2-T5: equipos y fotos"
git tag step-10-equipos
```

#### Step 11 — Calendario y temporadas

**Do**

- `src/nucleo/calendario.js`: `hoyLocal(ahora)` → `AAAA-MM-DD` con la fecha del aparato, `fechaBonita`,
  `todosContraTodos(ids, dobleVuelta)`, `armarFechas(rondas, {inicio, dias, hora, minutos, cancha})`,
  `porFecha`. Porta `roundRobin` y `buildSchedule` de la referencia.
- `src/nucleo/exportar.js`: PNG de 1080 px de ancho y PDF hecho a mano, portados de la referencia, y
  `compartirArchivo`.
- `src/pantallas/calendario.js`: juegos por fecha; el admin crea, edita y borra uno sin jugar, genera la
  temporada con vista previa, borra los que no se han jugado, crea y cambia la temporada `actual`, y elige
  «Rival fuera de la liga». Cambiar los equipos avisa que se borran las alineaciones y suplentes de ese juego. Cada
  juego abre `#/juego/<id>`.
- `tests/unit/calendario.test.js` y `tests/e2e/calendario.spec.js`.

**Done when**
- [ ] WHEN son las 8:30 p. m. del 23 de diciembre de 2026 en Santo Domingo THE SYSTEM SHALL proponer la fecha `2026-12-23`
- [ ] WHEN se genera una vuelta entre equipos THE SYSTEM SHALL enfrentar cada par una sola vez y no repetir un equipo en la misma jornada
- [ ] WHEN el admin borra los juegos sin jugar THE SYSTEM SHALL conservar todo juego que tenga jugadas
- [ ] WHEN se exporta el calendario THE SYSTEM SHALL entregar un archivo que empieza con `%PDF-` y otro con la firma PNG
- [ ] WHEN un manager abre el calendario THE SYSTEM SHALL mostrar los juegos sin botones para crear, generar o borrar

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/calendario.test.js   # 0 fallidas, 0 saltadas
npm run test:e2e -- tests/e2e/calendario.spec.js   # 0 fallidas
```

**Checkpoint**
```bash
git add -A && git commit -m "E3-T1: calendario y temporadas"
git tag step-11-calendario
```

#### Step 12 — Anotar al bate

**Do**

- `src/pantallas/juego.js`: su contenedor lleva la clase `juego`, que da los 48 px. Quien anota lo hace en
  `mediaDeTrabajo(estado, lado)`. Abre con `abrirJuego`, reproduce y repinta. Muestra marcador por entradas,
  diamante, outs, al bate, lanzando, relato y, aparte y tachadas, las de `anuladas`. Según la persona, monta alineación, al bate o solo lectura. Un
  repintado no cierra una hoja abierta ni borra lo escrito.
- `src/juego/alineacion.js`: orden al bate, posición y lanzador inicial; propone los activos (10 en
  lento con `JC`, 9 en rápido). Cada manager guarda la suya. «Empezar juego» llama `iniciar_juego`.
- `src/juego/al-bat.js`: botones de `resultadosPara`. Si `esSimple`, un toque guarda. Si no, una hoja con
  los movimientos y las impulsadas ya puestos y editables, y «Guardar» apagado mientras
  `validarMovimientos` dé un mensaje, que se muestra. «Deshacer» anula mi última jugada no anulada, tantas veces
  como haga falta. También «Terminar mitad», cambio de bateador y «La baja del rival» contra un rival de fuera.
- `src/juego/diamante.js`: bases como botones con el nombre en `aria-label`. Tocar un corredor abre avanza,
  robo, atrapado robando y out en base; los dos de robo solo si la liga los permite.
- `tests/e2e/anotar.spec.js`. La recarga sin señal espera antes a que el service worker esté activo y usa
  `context.setOffline(true)`.

**Done when**
- [ ] WHEN el manager al bate toca `Sencillo` con las bases vacías THE SYSTEM SHALL guardar la jugada con ese único toque y poner al bateador en primera
- [ ] WHEN se guarda un jonrón con un corredor en base THE SYSTEM SHALL sumar 2 carreras, 2 impulsadas y mostrar en el relato quién anotó
- [ ] WHEN se tocan 5 resultados seguidos con 500 ms de atraso en el servidor y luego `Deshacer` 3 veces THE SYSTEM SHALL terminar en `Todo guardado` con las 5 jugadas en la base, las 3 últimas anuladas y a la vista tachadas
- [ ] WHEN se recarga la página sin señal con un juego en vivo abierto THE SYSTEM SHALL volver a mostrar ese juego con su marcador y `Sin señal`, y dejar seguir anotando
- [ ] WHEN dos corredores quedan en la misma base en la hoja THE SYSTEM SHALL mostrar el mensaje y dejar `Guardar` apagado
- [ ] WHEN la liga no permite robos THE SYSTEM SHALL no ofrecer robo ni atrapado robando

**Verify**
```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/anotar.spec.js   # 0 fallidas
```

**Checkpoint**
```bash
git add -A && git commit -m "E3-T2: anotar al bate"
git tag step-12-anotar
```

#### Step 13 — Defensa, rival y correcciones

**Do**

- `src/juego/defensa.js`: para quien está a la defensa. Cambiar lanzador y jugador, y, opcional por jugada, quién
  hizo el out, de quién fue el error y qué carreras fueron sucias. No hay botón de out: los outs salen
  del bateo.
- `src/juego/corregir.js`: tocar una jugada propia, del relato o de las anuladas, permite cambiarla, anularla, restaurarla o
  «Agregar una que faltó» antes de ella, con `posEntre`. Muestra el historial con nombre y hora.
- `src/juego/cerrar.js`: cerrar (dos toques, lanzador ganador y perdedor opcionales). Si hay `incompletas`, o jugadas
  por enviar o rechazadas en este teléfono, lo dice antes del segundo toque: con el juego cerrado ya no entran. El admin puede reabrir,
  poner o quitar marcador oficial con motivo y autorizar a un suplente.
- `src/pantallas/juego.js`: monta lo anterior; al rival le muestra el turno del otro en solo lectura; enseña
  «Faltan jugadas de <equipo> por llegar» si hay incompletas, y los avisos.
  - **El rival se quedó sin señal:** si la media actual es del otro y no ha terminado, la persona ve además el
    botón secundario «Empezar nuestra mitad», con segundo toque. Abre su panel en la media siguiente, y su
    primera jugada ya se guarda con esa `media`. Cuando lleguen las del rival, todo se recalcula solo.
- `tests/e2e/rival.spec.js`: dos páginas en un mismo contexto, una por manager.

**Done when**
- [ ] WHEN un manager guarda una jugada THE SYSTEM SHALL mostrarla en la página del rival, con quién anotó, sin recargar
- [ ] WHEN el rival mira la mitad ajena THE SYSTEM SHALL no ofrecerle botones de resultado, `Deshacer` ni corregir
- [ ] WHEN se corrige una jugada de una entrada anterior THE SYSTEM SHALL recalcular el marcador en las dos páginas y mostrar quién la cambió
- [ ] WHEN faltan jugadas del rival y se toca `Empezar nuestra mitad` dos veces THE SYSTEM SHALL dejar anotar en la mitad siguiente y mostrar `Faltan jugadas de` con el nombre del rival
- [ ] WHEN el admin pone un marcador oficial con motivo y se recarga la página THE SYSTEM SHALL mostrar ese marcador, el motivo y la palabra `Oficial`
- [ ] WHEN se va a cerrar un juego con jugadas por llegar o por enviar THE SYSTEM SHALL avisarlo antes, y una vez cerrado ofrecer `Reabrir` solo al administrador

**Verify**
```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/anotar.spec.js tests/e2e/rival.spec.js   # 0 fallidas
```

**Checkpoint**
```bash
git add -A && git commit -m "E3-T3: defensa, rival y correcciones"
git tag step-13-rival
```

#### Step 14 — Posiciones y estadísticas

**Do**

- `src/motor/temporada.js`: `acumular(juegos, jugadasPorJuego, alineacionesPorJuego, liga)`,
  `posiciones(juegos, estadosPorJuego)`, `ranking(acumulado, categoria)`, `lideres(acumulado)`. Cuentan los juegos `final` y
  `en_vivo`; en posiciones, solo `final`. Se saltan los ids `externo:`.
  - Orden: PCT (el empate vale medio), entre sí, diferencia de carreras, nombre. Usa `marcador()`, así que el
    oficial manda. Entre sí se aplica solo cuando los empatados jugaron entre ellos.
  - Mínimos para promedios: 1.5 AB y 1 entrada lanzada por juego del equipo, hacia arriba.
  - Categorías: las de la referencia más FPCT. Los empates comparten puesto.
- `src/pantallas/liga.js`: en vivo, próximos, posiciones y líderes.
- `src/pantallas/stats.js`: sirve `#/ranking` y `#/stats`; dice el mínimo aplicado; tabla ordenable con `aria-sort`.
- Los juegos `final` cuyo `actualizado` no cambió salen de la copia; ya lo hace `copias.js` (paso 8).
- `tests/unit/temporada.test.js` y `tests/e2e/estadisticas.spec.js`.

**Done when**
- [ ] WHEN dos equipos empatan en PCT y uno ganó el juego entre ellos THE SYSTEM SHALL poner primero al que ganó
- [ ] WHEN un juego tiene marcador oficial THE SYSTEM SHALL usarlo en las posiciones y no cambiar los promedios de los jugadores
- [ ] WHEN un bateador no llega al mínimo de turnos THE SYSTEM SHALL dejarlo fuera del ranking de AVG y mostrarlo en Stats
- [ ] WHEN se cierra un juego anotado en la app THE SYSTEM SHALL reflejarlo en posiciones y líderes sin ningún paso manual
- [ ] WHEN la temporada no tiene juegos THE SYSTEM SHALL mostrar un texto de lista vacía y ningún `NaN`

**Verify**
```bash
npm run format:check
npm run lint
npm test -- tests/unit/temporada.test.js   # 0 fallidas, 0 saltadas
npm run test:e2e -- tests/e2e/humo.spec.js tests/e2e/estadisticas.spec.js   # 0 fallidas
```

**Checkpoint**
```bash
git add -A && git commit -m "E3-T4: posiciones y estadisticas"
git tag step-14-estadisticas
```

#### Step 15 — Sin señal, accesibilidad y publicación

**Do**

- `tests/e2e/sin-senal.spec.js`: el recorrido completo que el paso 12 ya probó en parte. Con el service worker activo,
  `context.setOffline(true)`, anotar, recargar, abrir Liga y Equipos, volver la señal.
- `tests/e2e/accesibilidad.spec.js`: comprobaciones propias sobre Entrar, Liga, Equipos, Calendario, Juego y
  Stats, en claro y oscuro.
- `docs/puesta-en-marcha.md`: para una persona no técnica, los pasos de la lista de lanzamiento de §20.1, en
  ese orden y con los nombres de los botones. Títulos obligatorios: `## 1. GitHub`, `## 2. Supabase`,
  `## 3. Conectar`, `## 4. Primer administrador`, `## 5. Juego piloto`, `## Si algo falla`.
- `.github/workflows/publicar.yml`, literal:

```yaml
name: Publicar
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  construir:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1
      - uses: actions/setup-node@v7.2.0
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run verificar
      - name: Construir para publicar
        run: |
          test -n "$VITE_SUPABASE_URL"
          test -n "$VITE_SUPABASE_PUBLISHABLE_KEY"
          npm run build
        env:
          VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}
          VITE_SUPABASE_PUBLISHABLE_KEY: ${{ vars.VITE_SUPABASE_PUBLISHABLE_KEY }}
      - uses: actions/configure-pages@v6.0.0
      - uses: actions/upload-pages-artifact@v5.0.1
        with:
          path: dist
  publicar:
    needs: construir
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.pagina.outputs.page_url }}
    steps:
      - id: pagina
        uses: actions/deploy-pages@v5.0.1
```

**Done when**
- [ ] WHEN se anotan jugadas sin señal y se recarga la página THE SYSTEM SHALL abrir la app, conservar las jugadas y mostrar `Sin señal`
- [ ] WHEN vuelve la señal THE SYSTEM SHALL enviar todo sin que nadie toque nada y mostrar `Todo guardado`
- [ ] WHEN se revisa cada pantalla principal THE SYSTEM SHALL tener nombre accesible en todo botón, enlace y campo, y un solo título de nivel 1
- [ ] WHEN se revisa la pantalla de anotar a 390 px THE SYSTEM SHALL dar 48 px o más de alto y ancho a cada botón de resultado y de base
- [ ] WHEN se calcula el contraste del texto en claro y oscuro THE SYSTEM SHALL dar 4.5 a 1 o más
- [ ] WHEN una hoja se abre y se cierra con el teclado THE SYSTEM SHALL devolver el foco al botón que la abrió

**Verify**
```bash
npm run verificar   # formato, lint, vitest y Playwright: 0 fallidas
grep -q 'path: dist' .github/workflows/publicar.yml
grep -q '^## 5. Juego piloto' docs/puesta-en-marcha.md
status=0; grep -rqF -e '.skip(' -e '.only(' tests || status=$?; test "$status" -eq 1   # 1 = no aparece
```

**Checkpoint**
```bash
git add -A && git commit -m "E3-T5: sin senal, accesibilidad y publicacion"
git tag step-15-publicacion
```

### 9.1 Parity and cutover

#### Parity set

| # | Behavior held constant | How parity is proved | Tolerance |
|---|---|---|---|
| 1 | Movimientos, impulsadas y validación | `npm test -- tests/paridad/paridad.test.js`: todos los resultados por todas las bases | exacta |
| 2 | Marcador, línea, hits, errores, dejados, final | mismo archivo: `seed()` y juegos al azar | exacta |
| 3 | Bateo y pitcheo por jugador; AVG, OBP, SLG, OPS, ERA | mismo archivo | exacta, tras igualar claves |
| 4 | WHIP | `npm test -- tests/unit/regresiones.test.js` | cambia a propósito: el viejo sumaba HBP |
| 5 | Calendario todos contra todos | `npm test -- tests/unit/calendario.test.js` | mismas propiedades |
| 6 | Equipos, plantel, fotos, archivar | `npm run test:e2e -- tests/e2e/equipos.spec.js` | borrar pasa a archivar |
| 7 | Temporadas, calendario, PNG y PDF | `npm run test:e2e -- tests/e2e/calendario.spec.js` | mismo contenido |
| 8 | Posiciones, ranking y líderes | `npm test -- tests/unit/temporada.test.js` | se agregan el desempate entre sí y los mínimos |

**Arnés.** Genera un juego paso a paso con el motor viejo: en cada punto elige un resultado disponible,
con sus movimientos sugeridos o unos válidos al azar, un movimiento de corredor a una base libre, un cambio o un
lanzador, y para en `done`. Solo jugadas válidas, sin base ocupada ni destino hacia atrás: esas reglas son nuevas y se prueban en los pasos 3 y 4. Traduce cada evento a una fila: `media` sale de entrada y mitad; `pa` es `turno` con el bateador que
tocaba; `run` es `corredor`; `sub` es `cambio`; `pitcher` es `lanzador`; `e.f` es un `fildeo` con
`error_de`. Reproduce en el nuevo y compara tras pasar los dos por JSON, con los `Set` como listas ordenadas y
`walkoff`, `mercy`, `regular` traducidos a los motivos de §5. **Diferencias a propósito:** WHIP; el cuerpo de los textos.

**Shadow period:** no hay tráfico que duplicar. La app vieja queda abierta y sin tocar hasta terminar
el piloto; en ese juego un anotador de papel es la tercera fuente.

#### Cutover

| Phase | What changes | Who is affected | Reversible by | Verify |
|---|---|---|---|---|
| Lista para publicar | código con todo en verde | nadie | tag anterior | `npm run verificar` |
| Publicada sin anunciar | Pages sirve la app | el administrador | no compartir el enlace | la acción «Publicar» termina en verde |
| Piloto | un juego real con dos managers | esos dos equipos | papel y app vieja | lista de §20.1 |
| Toda la liga | se reparten invitaciones | todos | volver al papel ese día | lista de §20.1 |

**The kill switch:** desactivar Pages en el repo o volver a publicar el tag anterior (unos minutos). Las jugadas
quedan en la base; nada se borra.

#### Abort criteria

El administrador vigila estos puntos durante el piloto:

- [ ] WHEN una jugada confirmada como `Todo guardado` no aparece en el otro teléfono al recargar THE SYSTEM SHALL volver a papel hasta corregirlo
- [ ] WHEN el marcador de la app difiere del papel en una carrera o más y corregir una jugada no lo arregla THE SYSTEM SHALL volver a papel hasta corregirlo
- [ ] WHEN alguien logra cambiar una jugada del otro equipo THE SYSTEM SHALL retirar la publicación el mismo día

#### Data migration

`NOT APPLICABLE — no data migration.`

#### Decommission

Después del piloto y dos semanas de uso, el administrador retira las apps viejas de claude.ai. `referencia/`
se queda en el repo porque la prueba de paridad la usa.

---

## 10. Environment Setup

### Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node | §11 | `node --version` |
| npm | el que trae Node | `npm --version` |
| Git con Git Bash | cualquiera reciente | `git --version` |
| Microsoft Edge | el instalado en Windows | lo usa Playwright |

### Accounts to create first

Ninguna para construir. Para publicar (lista de §20.1): GitHub y Supabase.

### Environment variables

| Variable | Purpose | Where to get it | Required by step | Secret? |
|---|---|---|---|---|
| `VITE_BACKEND` | elige el backend de prueba | fijo en `.env.e2e`: `memoria` | 1 | no |
| `VITE_SUPABASE_URL` | dirección de la base | Supabase, Project Settings, Data API | ninguno; solo publicar o `npm run dev` | no |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | clave publicable `sb_publishable_…` | Supabase, Project Settings, API Keys | ninguno; solo publicar o `npm run dev` | no, es pública |

Vite carga `.env` y `.env.<modo>`. Ninguna otra herramienta lee variables propias. Nunca se usa la clave
secreta. Sin las dos de Supabase la app abre y dice que falta la conexión; la acción de publicar sí
falla.

### Files that must be committed

| File | Why it is committed | Ignore-file exception line |
|---|---|---|
| `.env.example` | dice qué variables hay | `!.env.example` después de `.env.*` |
| `.env.e2e` | sin él la prueba construiría la versión de producción | `!.env.e2e` después de `.env.*` |
| `package-lock.json` | `npm ci` lo exige | — ningún patrón lo toca |
| `referencia/anotador-de-softball.html` | lo lee la prueba de paridad | — ningún patrón lo toca |
| `.claude/settings.json` | permisos del agente | — ningún patrón lo toca |

Las excepciones ya están en `workspace/.gitignore`.

### Bootstrap

En Git Bash, desde la raíz:

```bash
# orden a propósito: copiar (trae .gitignore) -> repo -> dependencias -> primer commit
test -d referencia
cp -Rn blueprints/libreta-softbol/workspace/. . || true   # -n no pisa nada; algunas versiones de cp dan 1 al saltar, y saltar es lo esperado
test -f package.json
test -f .gitignore
test -f .claude/settings.json
test -d .git || git init -b main
git config user.name > /dev/null || git config --local user.name "Libreta de Softbol"
git config user.email > /dev/null || git config --local user.email "libreta@localhost"
npm install
git rev-parse --verify --quiet HEAD > /dev/null || { git add -A && git commit -m "arranque: plano y configuracion"; }
npm run format:check
npm run lint
```

Es seguro repetirlo: no pisa `package.json` ni el lockfile y no crea un segundo commit. El primer commit
incluye `referencia/`, `blueprints/` y el lockfile.

---

## 11. Dependencies

Todas revisadas el 2026-12-23 en el registro de npm o en la API de GitHub. `package.json` lleva las mismas
versiones exactas.

### Runtime

| Package | Version | Source | Checked | Installed by | Purpose |
|---|---|---|---|---|---|
| `@supabase/supabase-js` | 2.121.0 | https://registry.npmjs.org/@supabase/supabase-js | 2026-12-23 | §10 Bootstrap | cuentas, datos, tiempo real y fotos |
| `idb` | 8.0.4 | https://registry.npmjs.org/idb | 2026-12-23 | §10 Bootstrap | cola en IndexedDB |

### Development

| Package | Version | Source | Checked | Installed by | Purpose |
|---|---|---|---|---|---|
| Node | 22.23.4 (`engines` >=22.22.2) | versión instalada en esta PC | 2026-12-23 | prerrequisito, `.nvmrc` | correr todo |
| `vite` | 8.4.5 | https://registry.npmjs.org/vite | 2026-12-23 | §10 Bootstrap | construir y servir |
| `vitest` | 5.1.2 | https://registry.npmjs.org/vitest | 2026-12-23 | §10 Bootstrap | pruebas |
| `fake-indexeddb` | 6.2.9 | https://registry.npmjs.org/fake-indexeddb | 2026-12-23 | §10 Bootstrap | IndexedDB en Node |
| `@electric-sql/pglite` | 0.6.4 | https://registry.npmjs.org/@electric-sql/pglite | 2026-12-23 | §10 Bootstrap | Postgres dentro de las pruebas |
| `fast-check` | 5.0.1 | https://registry.npmjs.org/fast-check | 2026-12-23 | §10 Bootstrap | juegos al azar |
| `@playwright/test` | 1.66.1 | https://registry.npmjs.org/@playwright/test | 2026-12-23 | §10 Bootstrap | navegador |
| `prettier` | 3.10.3 | https://registry.npmjs.org/prettier | 2026-12-23 | §10 Bootstrap | formato |
| `eslint` | 10.17.0 | https://registry.npmjs.org/eslint | 2026-12-23 | §10 Bootstrap | reglas |
| `@eslint/js` | 10.0.1 | https://registry.npmjs.org/@eslint/js | 2026-12-23 | §10 Bootstrap | reglas base |
| `globals` | 17.15.1 | https://registry.npmjs.org/globals | 2026-12-23 | §10 Bootstrap | nombres del navegador y Node |
| `actions/checkout` | v7.0.1 | https://github.com/actions/checkout/releases | 2026-12-23 | paso 15, `publicar.yml` | CI |
| `actions/setup-node` | v7.2.0 | https://github.com/actions/setup-node/releases | 2026-12-23 | paso 15, `publicar.yml` | CI |
| `actions/configure-pages` | v6.0.0 | https://github.com/actions/configure-pages/releases | 2026-12-23 | paso 15, `publicar.yml` | CI |
| `actions/upload-pages-artifact` | v5.0.1 | https://github.com/actions/upload-pages-artifact/releases | 2026-12-23 | paso 15, `publicar.yml` | CI |
| `actions/deploy-pages` | v5.0.1 | https://github.com/actions/deploy-pages/releases | 2026-12-23 | paso 15, `publicar.yml` | CI |

### Deliberately not used

| Rejected | Instead | Why |
|---|---|---|
| React, Vue, Svelte | `el()` | pocas pantallas y código que ya existe |
| TypeScript | JSDoc | decisión del proyecto |
| `jsdom` | Node para lógica y Playwright para pantallas | ninguna prueba necesita un DOM a medias |
| Workbox | `public/sw.js` | una sola estrategia corta |
| CLI de Supabase, Docker | PGlite | no están en esta PC |
| Librerías de PDF | el escritor de la referencia | ya existe |

---

## 12. Deployment Strategy

### Hosting

GitHub Pages sirve `dist/`. `base: './'` y las rutas con `#` permiten vivir en una subcarpeta. Pages gratis
exige repo público: por eso no lleva datos de la liga ni secretos.

### Environments

| Entorno | Datos | Para qué |
|---|---|---|
| Pruebas | memoria y PGlite | construir y CI |
| Producción | proyecto de Supabase | la liga |

### CI/CD

`publicar.yml` corre `npm run verificar`, construye con las variables del repo y publica solo si todo pasa.

### Release and rollback

Publicar es subir a `main`. Volver atrás es revertir el commit y subir; el service worker toma la versión nueva
en la próxima visita con señal. Las migraciones solo agregan, así que la versión anterior sigue sirviendo.

### Domain, DNS, TLS

La dirección `github.io`, con HTTPS incluido. Sin dominio propio en v1.

---

## 13. Testing Strategy

| Capa | Herramienta | Qué cubre |
|---|---|---|
| Motor y cola | Vitest, fast-check | reglas, orden, reintentos |
| Paridad | Vitest y `node:vm` | motor nuevo contra viejo |
| Base | Vitest y PGlite | esquema, permisos, funciones |
| Pantallas | Playwright | flujos en 390×844, hora de Santo Domingo |

### Critical flows to cover E2E

Entrar con invitación · anotar y deshacer · el rival mira y no puede tocar · corregir y ver el cambio en los dos ·
anotar sin señal y recuperar · cerrar y ver las posiciones.

### Test data

`tests/apoyo/liga-demo.js`, con nombres inventados. Nunca datos reales.

### What is deliberately not tested

Supabase real (Auth, Realtime y Storage), GitHub Pages e iPhone: se comprueban a mano en §20.1.

---

## 14. Security & Secrets

| Riesgo | Control |
|---|---|
| El rival cambia una jugada | RLS, trigger `jugadas_validar`, sin política de borrado |
| Cargarle una jugada a alguien de otro equipo | `jugadas_validar` y `alineaciones_validar` responden `jugador_ajeno` |
| Datos de la liga guardados en el teléfono | copias por persona, borradas al salir |
| Manipular `creada_por` o el estado | GRANT por columna; el trigger pone el autor |
| Ver la liga sin ser miembro | RLS por membresía; `anon` sin permisos |
| Fotos de menores | bucket privado, URL firmada de 1 hora, solo miembros |
| Código de invitación filtrado | un uso, 14 días, se guarda la huella; el admin puede anularlo |
| Que un extraño cree la liga primero | el administrador se registra y la crea antes de compartir el enlace |
| Texto malicioso en nombres | `textContent`; ESLint prohíbe `innerHTML` |
| Clave secreta publicada | solo existe la publicable; `.env` ignorado |

No se registran correos, nombres ni jugadas en la consola.

---

## 15. Accessibility

### Baseline requirements

WCAG 2.2 AA: contraste 4.5:1, foco visible, todo con teclado, etiquetas en los campos, idioma `es-DO`, un solo h1,
marcador y envío en regiones `polite`, y nunca solo color (la base ocupada también lleva el nombre).

### WCAG 2.2 additions — the ones most often missed

Tocables de 48 px en la pantalla de anotar y 24 px o más en el resto; el foco no queda bajo la barra
fija (`scroll-padding-block`); no hay gestos de arrastre; se puede pegar la clave.

### Verification

`npm run test:e2e -- tests/e2e/accesibilidad.spec.js`, más una pasada con lector de pantalla en §20.1.

---

## 16. Observability & Cost

### Instrumentation

Sin servicios externos: consola del navegador, estado de la cola a la vista y registros de Supabase.

### The metrics that matter for this project

| Métrica | Dónde | Atención cuando |
|---|---|---|
| Jugadas rechazadas | lista «No se pudo guardar» | aparezca una sin explicación |
| Tamaño de la base | tablero de Supabase | pase de 350 MB |
| Estado del proyecto | tablero de Supabase | diga «paused» |

### Health check

Abrir la app y ver «Todo guardado» tras entrar.

### Cost model

| Concepto | Costo | Nota |
|---|---|---|
| GitHub Pages | US$0 | repo público |
| Supabase Free | US$0 | 500 MB, 2 proyectos activos, se pausa con cerca de una semana de poca actividad |
| Supabase Pro | desde US$25 al mes | solo si estorban las pausas |

Fuente: supabase.com/pricing y su documentación, 2026-12-23. Verificar antes de contratar. Uno de los dos
proyectos gratis ya está ocupado; este toma el segundo.

---

## 17. Model Routing

`NOT APPLICABLE — this project does not call an LLM at runtime.`

---

## 18. Skills to Use During Build

Opcionales; el plano no depende de ellas. Las tres se activan solas.

| Skill | Pasos | Instalar | Si falta |
|---|---|---|---|
| `frontend-design` | 9 a 14 | `/plugin marketplace add anthropics/skills` y `/plugin install example-skills@anthropic-agent-skills` | §7 |
| `ui-ux-pro-max` | 12 y 13 | `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` y `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill` | §7 |
| `playwright-cli` | 9 a 15 | `npm install -g @playwright/cli@latest` y `playwright-cli install --skills` | `npm run test:e2e` |

---

## 19. Agent Workspace

Los archivos reales están en `blueprints/libreta-softbol/workspace/` y son la fuente. El Bootstrap de §10
copia el **contenido** de esa carpeta a la raíz, sin pisar nada. Nunca se sobrescriben `package.json`,
`package-lock.json` ni un archivo que un paso ya editó.

### 19.1 `CLAUDE.md`

`workspace/CLAUDE.md`: comandos, arquitectura, reglas y lo innegociable.

### 19.2 `AGENTS.md`

`workspace/AGENTS.md`: lo mismo en corto, para cualquier agente.

### 19.3 `.claude/settings.json`

`workspace/.claude/settings.json`: permite cada comando de Verify, Checkpoint y §20.1; niega `git push`, leer
`.env` y editar `referencia/`.

### 19.4 Project skills — `.claude/skills/<name>/SKILL.md`

`agregar-migracion` y `corregir-anotacion`.

### 19.5 `.claude/rules/*.md`

`motor.md`, `bd.md` y `pantallas.md`, cada uno con sus rutas.

### 19.6 Verify-critical config and local infrastructure

| File | Used by | Resolution / env handling | Bundle-path exclusion |
|---|---|---|---|
| `package.json` | todo | `"type": "module"`; las dos vistas previas llevan `--bypass-lock` porque Vite no deja abrir dos a la vez en un mismo proyecto | no recorre carpetas |
| `vite.config.js` | build, dev | alias `backend-elegido` según `VITE_BACKEND`, leído con `loadEnv` | `watch.ignored` y `optimizeDeps.entries` |
| `.env.e2e` | `build:e2e` | lo carga `--mode e2e` | — |
| `vitest.config.js` | `npm test` | alias `backend-elegido` a `memoria.js`; fija `process.env.TZ` para que las fechas den igual aquí y en CI | `include` en `tests/` y `exclude: blueprints/**` |
| `playwright.config.js` | `test:e2e` | levanta los dos servidores; `CI` elige el navegador | `testDir` y `testIgnore` |
| `eslint.config.js` | `lint` | módulos ES; guion para `sw.js` | `ignores: 'blueprints/'` |
| `.prettierrc.json`, `.prettierignore` | `format` | — | línea `blueprints/` |
| `tests/apoyo/liga-demo.js`, `tests/e2e/apoyo.js` | pruebas | imports relativos con `.js` | — |
| `src/estilos.css`, `public/*` | paso 1 | — | — |

Ninguna prueba necesita un servicio externo ni una variable del entorno.

#### Resolution convention matrix

**The convention, stated once:** imports relativos con extensión `.js`; única excepción, `backend-elegido`.

| Context | Command that exercises it | Convention as it appears there | Config + literal setting that makes it work |
|---|---|---|---|
| Application source | `npm run build` | `./nucleo/dom.js`, `backend-elegido` | `vite.config.js` — `resolve.alias` |
| Test files | `npm test` | `../../src/motor/juego.js` | `vitest.config.js` — `resolve.alias` |
| Standalone scripts | — | no hay guiones sueltos | — |
| Build / bundle | `npm run build:e2e` | `backend-elegido` apunta a `memoria.js` | `.env.e2e` — `VITE_BACKEND=memoria` |
| Playwright | `npm run test:e2e` | `./apoyo.js`, `../apoyo/liga-demo.js` | `package.json` — `"type": "module"`, resolución de Node |
| Service worker | `npm run test:e2e` | sin imports | `eslint.config.js` — `sourceType: 'script'` |

#### Cross-artifact value reconciliation

| Shared value | Single source | Literal value | Every other place it appears | Compared |
|---|---|---|---|---|
| Salida de producción | valor por defecto de Vite | `dist` | `.gitignore`, `.prettierignore`, `eslint.config.js`, `publicar.yml`, pasos 1 y 9 | yes |
| Salida de prueba | `package.json` — `build:e2e` | `dist-e2e` | `preview:e2e`, `.gitignore`, `.prettierignore`, `eslint.config.js`, paso 9 | yes |
| Puerto de producción | `package.json` — `preview` | `4173` | `playwright.config.js`, `humo.spec.js` | yes |
| Puerto de prueba | `package.json` — `preview:e2e` | `4174` | `playwright.config.js`, `humo.spec.js` | yes |
| Lista de archivos | `vite.config.js` — `build.manifest` | `manifiesto-archivos.json` | `public/sw.js`, paso 1 | yes |
| Marca del backend de prueba | paso 7, `memoria.js` — `MARCA` | `BACKEND_DE_PRUEBA_EN_MEMORIA` | `tests/e2e/apoyo.js`, paso 9 | yes |
| Alias del backend | `vite.config.js` | `backend-elegido` | `vitest.config.js`, paso 9, `CLAUDE.md` | yes |
| Ruta del bundle | §10 | `blueprints/libreta-softbol` | `settings.json`, listas de exclusión (`blueprints/`) | yes |
| Sesión y demora de prueba | paso 7, `memoria.js` | `:sesion`, `:demora` tras la marca | `tests/e2e/apoyo.js` | yes |
| Versión de la base de prueba | paso 7, `memoria.js` | `{version: 1, usuarios, tablas, imagenes}` | `tests/e2e/apoyo.js` | yes |
| Modo de prueba | `package.json` — `--mode e2e` | `e2e` | nombre de `.env.e2e` | yes |
| Base local | paso 8, `cola.js` | `libreta`; almacenes `cola`, `enviadas`, `copias` | `copias.js`, prueba del paso 9 | yes |
| Zona horaria | esta tabla | `America/Santo_Domingo` | `vitest.config.js`, `playwright.config.js` | yes |
| Node | `.nvmrc` | `22.23.4` | §11; `publicar.yml` lo lee de `.nvmrc`; `engines` pide `>=22.22.2` | yes |
| Colores del manifiesto | `src/estilos.css` — `--bg` | `#f3f5f0` | `manifest.webmanifest`, `icono.svg` | yes |
| Service worker y manifiesto | `public/` | `sw.js`, `manifest.webmanifest`, `icono.svg` | `index.html`, `src/main.js`, `public/sw.js` | yes |
| Variables de Supabase | §10 | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env.example`, `publicar.yml`, `CLAUDE.md`, paso 7 | yes |
| Bucket de fotos | `0002_permisos.sql` | `imagenes` | paso 7, `supabase.js` | yes |
| Llaves únicas | `0001_esquema.sql` | `jugadas_pos_unica` | §5, códigos | yes |
| Puerto de desarrollo | `vite.config.js` — `server.port` | `5173` | `CLAUDE.md` | yes |
| Backend de prueba | `.env.e2e` | `VITE_BACKEND=memoria` | `vite.config.js`, `CLAUDE.md`, §10 | yes |
| Color del tema | `src/estilos.css` — `--accent` | `#1f6b3a` | `index.html`, manifiesto, ícono | yes |

#### Byte-exact artifact reconciliation

`NOT APPLICABLE — this blueprint authors no byte-exact expected output.`

---

## 20. Acceptance Gate, Risks & Decision Log

### 20.1 Global acceptance gate

En una copia limpia:

```bash
npm ci
npm run format:check
npm run lint
npm test                 # 0 fallidas, 0 saltadas
npm run test:e2e         # 0 fallidas; construye y abre las dos versiones
npm run build
test -f dist/index.html
status=0; grep -rq BACKEND_DE_PRUEBA_EN_MEMORIA dist || status=$?; test "$status" -eq 1   # 1 = no aparece
status=0; grep -rq service_role src public || status=$?; test "$status" -eq 1             # 1 = no aparece
status=0; grep -rqF -e '.skip(' -e '.only(' tests || status=$?; test "$status" -eq 1      # 1 = no aparece
```

**Comprobaciones del repo, una vez:**

- [ ] `git tag -l 'step-*'` lista un tag por cada paso de §9.
- [ ] `git ls-files --error-unmatch <archivo>` termina en 0 para cada archivo de *Files that must be committed*, uno por
      llamada.
- [ ] `status=0; git check-ignore -q .env.e2e || status=$?; test "$status" -eq 1` termina en 0; igual con `.env.example`.
- [ ] `test "$(git log --diff-filter=A --format=%H -- .gitignore | tail -n 1)" = "$(git rev-list --max-parents=0 HEAD)"` termina en 0.
- [ ] Repetir el Bootstrap de §10 termina en 0 y `git status` no muestra cambios.
- [ ] Ningún no-objetivo de §1 fue construido.

**Lista de lanzamiento (la hace el administrador, con `docs/puesta-en-marcha.md`):**

- [ ] Crear el repo público en GitHub, subir el código y elegir «GitHub Actions» en Settings, Pages.
- [ ] Crear el proyecto de Supabase y correr en el SQL Editor `0001_esquema.sql` y luego `0002_permisos.sql`.
- [ ] En Authentication, apagar «Confirm email» y poner un mínimo de 8 caracteres para la clave.
- [ ] Poner las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en el repo y publicar.
- [ ] Registrarse, crear la liga y confirmar que una segunda cuenta sin código no ve nada.
- [ ] Instalar la app en un Android y un iPhone. Si el iPhone no toma el ícono SVG, agregar uno PNG de 180 px.
- [ ] Con dos teléfonos: una jugada llega al rival en 10 s o menos, y también tras apagar y encender los datos.
- [ ] Subir una foto y confirmar que el enlace no abre sin sesión pasada una hora.
- [ ] Juego piloto completo contra papel, sin que se cumpla ningún criterio de aborto de §9.1.
- [ ] Una pasada solo con teclado y otra con lector de pantalla por la pantalla del juego.
- [ ] Volver una vez a la versión anterior, a propósito.
- [ ] Dos semanas después, retirar las apps viejas.

### 20.2 Risk register

| Risk | Likelihood | Impact | Early signal | Mitigation |
|---|---|---|---|---|
| Mala señal en el play | H | H | «N jugadas por enviar» no baja | cola en el teléfono, reintento solo; constructor, pasos 8 y 15 |
| Supabase gratis se pausa entre semanas | M | H | la app no conecta el sábado | abrir la app los viernes; guía para reactivar; administrador |
| Un manager no anota | M | H | «Faltan jugadas de…» | suplente autorizado por el administrador |
| Dos teléfonos anotan por el mismo equipo | M | M | «No se pudo guardar» | regla de `pos_ocupada`; acordar un solo anotador |
| Fotos de menores circulan | L | H | queja de un padre | fotos opcionales, bucket privado; el administrador pide permiso |
| Realtime no se prueba en esta PC | M | M | el rival ve con atraso | sondeo de 10 s y prueba con dos teléfonos |
| Se olvida una clave | H | L | mensaje al administrador | cambio desde el tablero, en la guía |
| Se piden bolas y strikes a mitad de obra | M | M | pedidos tras el piloto | no-objetivo de §1 con su condición |

### 20.3 Decision log

| # | Decision | Rejected alternative | Why | Would reverse if |
|---|---|---|---|---|
| 1 | Guardar jugadas, no totales | contadores | los contadores se pisaban y no dejaban rastro | nunca |
| 2 | Cada equipo anota su bateo; el rival mira | un anotador único | es lo que pidió la liga | la liga nombre un anotador oficial |
| 3 | JavaScript sin framework | React con TypeScript | reutiliza el código; menos que mantener | más de 20 pantallas o un segundo programador |
| 4 | Supabase | servidor propio | permisos, cuentas y tiempo real en uno | las pausas o el costo estorben |
| 5 | Correo y clave | enlace mágico | el correo incluido no llega a los usuarios | haya proveedor de correo |
| 6 | GitHub Pages | Vercel | gratis y sin servidor | haga falta código de servidor |
| 7 | CSS propio | Tailwind | los estilos ya existen | se rediseñe todo |
| 8 | Estado por reproducción, sin librería | Redux o similar | una sola función pura | reproducir tarde más de 100 ms |
| 9 | Pitcheo derivado del bateo | que la defensa anote outs | el tercer out se perdía | se cuenten lanzamientos |
| 10 | WHIP sin golpeados | como el motor viejo | es la definición normal | la liga pida la otra |
| 11 | El rival de fuera es siempre local | elegir lado | simplifica permisos y medias | se jueguen muchos de esos |
| 12 | Las reglas se copian al iniciar el juego | leerlas siempre de la liga | un ajuste no cambia juegos viejos | nunca |
| 13 | Cualquiera de los dos lados inicia y cierra | solo el administrador | puede no estar en el play | haya cierres por pleito |
| 14 | PGlite | Postgres en Docker | no hay Docker en esta PC | una prueba pida algo que no soporte |

### 20.4 What to build next

1. Recuperar la clave por correo — al contratar un proveedor.
2. Conteo de bolas y strikes — si lo piden tras 5 juegos.
3. Notificaciones de juego — si la gente no se entera.
4. Página pública de posiciones, sin fotos — si la liga lo aprueba.
5. Elegir entre varias ligas — cuando entre la segunda.

---

*End of blueprint. Build order is §9. Stop when §20.1 is green.*
