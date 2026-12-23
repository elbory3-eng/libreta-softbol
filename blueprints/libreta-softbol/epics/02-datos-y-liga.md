# Epic 02: Datos y liga

> Al terminar, la gente entra con invitación, los permisos se cumplen en la base, las jugadas sobreviven sin señal y los equipos se administran.

| | |
|---|---|
| **Epic id** | `02-datos-y-liga` |
| **Tasks** | `E2-T1` … `E2-T5` |
| **Depends on** | `01-base` |
| **Unlocks** | `03-juego-y-publicacion` |
| **Parallel with** | solo `E2-T1` y `E2-T2`, con `E1-T2` a `E1-T4`; `E2-T3` necesita `E1-T3` |

Este archivo basta para saber qué hacer. `blueprint.md` se abre solo para lo literal que cada tarea nombra: §4
(SQL) y §5 (métodos, códigos y textos de error).

---

## Stack

JavaScript con módulos ES y JSDoc · Vite · CSS propio · Supabase · IndexedDB con `idb` · GitHub Pages. Paquetes con
`npm`; Node en `.nvmrc`; versiones en `package-lock.json`.

| Tarea | Comando |
|---|---|
| Formato y reglas | `npm run format` · `npm run format:check` · `npm run lint` |
| Una prueba | `npm test -- tests/bd/permisos.test.js` |
| Navegador | `npm run test:e2e -- tests/e2e/entrar.spec.js` |

**Gate:** los comandos Verify de la tarea. Postgres corre dentro de vitest; no hay servicio que levantar.

## Directory subtree

```
supabase/migrations/0002_permisos.sql     nuevo
src/datos/      contrato.js, memoria.js, supabase.js      nuevos
src/sinc/       cola.js, copias.js, sincronizador.js, en-vivo.js   nuevos
src/main.js                               existe, se edita
src/nucleo/imagenes.js                    nuevo
src/pantallas/  piezas.js, entrar.js, ajustes.js, equipos.js   nuevos
tests/bd/ tests/unit/ tests/e2e/          pruebas nuevas
tests/bd/apoyo-bd.js tests/e2e/apoyo.js tests/apoyo/liga-demo.js   ya existen
```

## Data model touched here

| Entity | Fields | Notes |
|---|---|---|
| todas | permisos | RLS, GRANT por columna, triggers y funciones |
| `miembros`, `invitaciones`, `ligas` | rol, equipo, código, reglas | `E2-T4` |
| `equipos`, `jugadores` | nombre, número, posición, foto, `activo`, `archivado` | `E2-T5`; nunca se borran |

## Contracts

**Consumed**

| From | Interface | Guarantee |
|---|---|---|
| `01-base` | `abrirBase`, `cargarDemo`, `como` | base nueva en memoria; `como` corre con el rol de esa persona |
| `01-base` | `el`, `PANTALLAS` | elementos sin HTML; pantalla nueva aparece al crear su archivo |
| workspace | `sembrar`, `abrirComo`, `leerBase`, `ponerDemora` | usan la clave `BACKEND_DE_PRUEBA_EN_MEMORIA` y `sessionStorage` |

**Produced**

| Export | Signature | Used by |
|---|---|---|
| `src/datos/*.js` → `crearDatos` | `(opciones) → Datos` | epic 03 |
| `src/datos/contrato.js` | `ErrorDatos`, `CODIGOS`, `METODOS` | epic 03 |
| `src/sinc/sincronizador.js` → `crearSincronizador` | `({datos, cola, usuarioId, esperar, alCambiar}) → {agregar, vaciar, iniciar, detener, reintentar, descartar, estado}` | epic 03 |
| `src/sinc/copias.js` | `crearCopias()`, `conCopias({datos, copias, usuarioId, alSenal}) → Datos`, `precargar(datos, perfil)` | `src/main.js`, epic 03 |
| `src/sinc/en-vivo.js` → `abrirJuego` | `({datos, sinc, juegoId, alCambiar}) → {refrescar, cerrar}` | epic 03 |
| `src/pantallas/piezas.js` | `campo`, `boton`, `botonSeguro`, `hoja`, `aviso`, `lista`, `avatar`, `etiquetaVivo`, `listaRechazadas` | epic 03 |
| `ctx` de `src/main.js` | `{ruta, partes, datos, perfil, sinc, ir}` | epic 03 |

## Conventions that bite in this area

- El backend de prueba aplica las mismas reglas que el SQL y da los mismos códigos.
- `backend-elegido` lo importa solo `src/main.js`.
- Esconder un botón no es un permiso: el permiso está en la base.
- `toISOString()` está prohibido; las marcas de tiempo salen de `new Date().toJSON()`.

Reglas: `CLAUDE.md`, `.claude/rules/bd.md`, `.claude/rules/pantallas.md`.

---

## Tasks

### `E2-T1` — Permisos y funciones

**Depends on:** `E1-T5` · **Priority:** p0

Copia literal la segunda migración de `blueprint.md` §4. Las pruebas usan `como()` con cada rol, una persona sin
membresía y `anon` (`usuarioId` null). Cubre también el juego contra un rival de fuera y al suplente. `anon` recibe un
error de permiso, no una lista vacía: las dos cosas cumplen. Prueba también que el admin lea `invitaciones` con las
columnas `id, liga_id, rol, equipo_id, vence, usada_por, usada, creada`; `jugador_ajeno` por cada clave con ids
(`bateador_id`, `jugador_id`, `sale`, `entra`, `error_de`, `saca`, `asisten`, `sucias`), con un id que no es uuid y con `outs`
que no es lista; `externo:3` válido solo en la mitad del rival de fuera; `jugador_ajeno` en `orden`, `lanzador_inicial` y los
lanzadores de `cerrar_juego`; y que se lea el nombre de quien ya no es miembro si anotó o corrigió jugadas de mi liga.

**Files**
- `supabase/migrations/0002_permisos.sql` — nuevo
- `tests/bd/permisos.test.js` — nuevo
- `tests/bd/funciones.test.js` — nuevo

**Acceptance**

1. **WHEN** el manager visitante inserta un `turno` en una media impar o con un jugador de otro equipo **THE SYSTEM SHALL** rechazarlo con `no_es_tu_mitad` o con `jugador_ajeno`
2. **WHEN** un lector, el rival, una persona sin membresía o `anon` intenta insertar, cambiar o borrar una jugada ajena **THE SYSTEM SHALL** dejar la tabla igual, y a los dos últimos no devolverles ninguna fila de la liga
3. **WHEN** se corrige o anula una jugada vieja, aunque su jugador ya esté en otro equipo **THE SYSTEM SHALL** aceptarlo y guardar en `jugadas_historial` los datos anteriores y quién lo hizo
4. **WHEN** cambian los equipos de un juego programado **THE SYSTEM SHALL** borrar sus alineaciones y suplentes, e `iniciar_juego` responder `falta_alineacion` hasta que cada equipo guarde la suya
5. **WHEN** se repite un código de invitación, un manager archiva su equipo o se reabre un juego de un equipo con otro en vivo **THE SYSTEM SHALL** rechazarlo con `codigo_invalido`, `sin_permiso` y `equipo_ocupado`, en ese orden
6. **WHEN** se llama `borrar_programados` y hay un juego con jugadas **THE SYSTEM SHALL** conservar ese juego, y conservar el marcador oficial al cerrar y reabrir

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/bd
```

**Checkpoint**

```bash
git add -A && git commit -m "E2-T1: permisos y funciones"
git tag step-06-permisos
```

### `E2-T2` — Capa de datos

**Depends on:** `E2-T1` · **Priority:** p0

Implementa la tabla de métodos y la de códigos de `blueprint.md` §5 en los dos backends. `memoria.js` recibe
`{almacen, sesion, canal, enLinea}`, guarda `{version: 1, usuarios, tablas, imagenes}` en la clave
`BACKEND_DE_PRUEBA_EN_MEMORIA`, la sesión en esa clave más `:sesion` y el atraso en milisegundos en esa clave más
`:demora`; relee antes de cada escritura. `supabase.js` crea el cliente al primer uso y envía jugadas con upsert de
`ignoreDuplicates`; un `update` que afecta cero filas es `sin_permiso`. `listar('invitaciones')` pide las columnas
`id, liga_id, rol, equipo_id, vence, usada_por, usada, creada`, nunca `*`, porque la base niega la huella. `sesion()` nunca toca la red: en Supabase lee `{usuario_id, correo}` de
`localStorage`, clave `libreta:identidad`, que se escribe al entrar o renovarse y se borra con `SIGNED_OUT`. Antes de cada
llamada, menos `registrar`, `entrar` y `salir`, si `getSession()` falla por la red, falla con `sin_senal` y no manda nada; mandarlo saldría como `anon`.
Si no hay sesión y no fue por la red, borra la identidad y la app pide entrar otra vez.

**Files**
- `src/datos/contrato.js` — nuevo
- `src/datos/memoria.js` — nuevo
- `src/datos/supabase.js` — nuevo
- `tests/unit/contrato.test.js` — nuevo
- `tests/unit/memoria.test.js` — nuevo

**Acceptance**

1. **WHEN** se comparan los dos backends **THE SYSTEM SHALL** encontrar en ambos todos los nombres de `METODOS` como funciones
2. **WHEN** se crea el backend de Supabase sin variables **THE SYSTEM SHALL** devolver `estaConfigurado()` falso sin lanzar error
3. **WHEN** se envía dos veces la misma jugada al backend de prueba **THE SYSTEM SHALL** guardar una sola fila y no fallar
4. **WHEN** el rival envía una jugada de la mitad ajena al backend de prueba **THE SYSTEM SHALL** fallar con `no_es_tu_mitad`
5. **WHEN** `enLinea()` es falso **THE SYSTEM SHALL** fallar con `sin_senal` en todo método de red y no escribir nada
6. **WHEN** no hay red y la persona ya había entrado **THE SYSTEM SHALL** devolver su `sesion()` en los dos backends sin hacer ninguna petición

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/contrato.test.js tests/unit/memoria.test.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E2-T2: capa de datos"
git tag step-07-datos
```

### `E2-T3` — Cola sin señal y envío

**Depends on:** `E1-T3`, `E2-T2` · **Priority:** p0

`copias.js` envuelve `Datos` con `conCopias`: lee de la red y, solo con `sin_senal`, da la última copia. Guarda perfil,
miembro y liga; `equipos`, `jugadores`, `temporadas`, `juegos`, `alineaciones`, `anotadores` y `perfiles` por tabla, y las
jugadas de cada juego abierto. En `listar`, al llegar cambia en la copia las filas que cumplen los filtros; sin señal, filtra y ordena
la copia. Lo nunca copiado falla con `sin_senal`; `borrar(usuarioId)` limpia al salir, sin tocar la cola. `reintentar(clave)`
devuelve una rechazada a la cola; si fue por `pos_ocupada`, con la siguiente `pos` libre.

Base IndexedDB `libreta` con los almacenes `cola`, `enviadas` y `copias`; cada entrada lleva `usuario_id`. Operaciones
`{op: 'insertar', fila}` y `{op: 'cambiar', id, juego_id, cambios}`. Se envía de una en una y en orden; sin señal reintenta
a 1, 2, 4, 8, 16 y cada 30 s, y con `online` o `visibilitychange`. Tras un rechazo pregunta primero `jugada(id)`. Con
`pos_ocupada`, si la mía es `turno`, `corredor` o `fin_media` y en ese equipo y media hay una de esos tipos con `pos` igual
o mayor cuyo id no salió de este teléfono, va a «No se pudo guardar»; si no, toma la próxima `pos` libre, corre detrás
las pendientes de esa mitad y reintenta. `en-vivo.js` relee todo al conectar, con cada aviso (agrupados cada 250 ms) y al
volver a la pantalla, y sondea cada 10 s si el canal no está `conectado`.

**Files**
- `src/sinc/cola.js` — nuevo
- `src/sinc/copias.js` — nuevo
- `src/sinc/sincronizador.js` — nuevo
- `src/sinc/en-vivo.js` — nuevo
- `tests/unit/sincronizador.test.js` — nuevo, con `fake-indexeddb/auto`

**Acceptance**

1. **WHEN** se agregan 20 jugadas seguidas con el servidor lento **THE SYSTEM SHALL** guardarlas todas, en orden y sin repetir
2. **WHEN** el servidor guardó la jugada pero la respuesta se perdió **THE SYSTEM SHALL** contarla como enviada al reintentar
3. **WHEN** no hay señal **THE SYSTEM SHALL** conservar la cola en IndexedDB, y enviarla al volver sin que nadie toque nada
4. **WHEN** otro teléfono ya anotó un turno en esa `pos` **THE SYSTEM SHALL** poner la jugada en `rechazadas` con `pos_ocupada`
5. **WHEN** el servidor rechaza una jugada porque el juego se cerró **THE SYSTEM SHALL** dejarla en `rechazadas`, seguir con la próxima y, reabierto el juego, guardarla con `reintentar`
6. **WHEN** una lectura falla con `sin_senal` **THE SYSTEM SHALL** dar la última copia de esa persona, nunca la de otra, y ninguna después de `borrar`

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/sincronizador.test.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E2-T3: cola sin senal y envio"
git tag step-08-cola
```

### `E2-T4` — Entrar, invitar y ajustar

**Depends on:** `E2-T3` · **Priority:** p0

`main.js` comprueba en este orden: ruta inexistente, conexión sin configurar («Falta configurar la conexión con la
base.»), sesión. Así la prueba de humo del paso 1 sigue pasando. Muestra el estado del envío en
`<p class="estado-sinc" role="status" data-estado="…">`. `entrar.js` registra, entra y canjea el código. Sin
membresía enseña primero el campo del código y, como acción secundaria, «Crear la liga», que llama `crear_liga`; si
responde `ya_hay_liga`, muestra «La liga ya existe; pide una invitación.» El navegador no puede saberlo antes. `ajustes.js` cambia reglas, crea invitaciones y las comparte, maneja miembros, tema y salida. `main.js` lee por `conCopias`, así que abre sin señal con lo guardado. `listaRechazadas` vive en
`piezas.js` y sale bajo el estado del envío. «Salir» dice cuántas jugadas faltan por enviar, pide un segundo toque y borra las
copias, no la cola. En la prueba, la rechazada se siembra en el almacén `cola` de IndexedDB.

**Files**
- `src/main.js` — edit: backend, sesión, `ctx`, estado del envío
- `src/pantallas/piezas.js` — nuevo
- `src/pantallas/entrar.js` — nuevo
- `src/pantallas/ajustes.js` — nuevo
- `tests/e2e/entrar.spec.js` — nuevo

**Acceptance**

1. **WHEN** una persona nueva abre un enlace de invitación, se registra y lo canjea **THE SYSTEM SHALL** dejarla en la liga con el rol del código
2. **WHEN** alguien entra sin invitación **THE SYSTEM SHALL** pedirle un código y no mostrar ningún equipo ni juego
3. **WHEN** la clave es incorrecta **THE SYSTEM SHALL** mostrar `Correo o clave incorrectos.` en una región `role="alert"`
4. **WHEN** un manager abre Ajustes **THE SYSTEM SHALL** no mostrarle reglas, invitaciones ni miembros
5. **WHEN** hay una jugada rechazada **THE SYSTEM SHALL** mostrar la lista `No se pudo guardar` con `Reintentar` y `Descartar`, y avisar antes de `Salir`
6. **WHEN** se construye la versión de producción **THE SYSTEM SHALL** no contener el texto `BACKEND_DE_PRUEBA_EN_MEMORIA` en `dist`

**Verify**

```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/humo.spec.js tests/e2e/entrar.spec.js
grep -rq BACKEND_DE_PRUEBA_EN_MEMORIA dist-e2e
status=0; grep -rq BACKEND_DE_PRUEBA_EN_MEMORIA dist || status=$?; test "$status" -eq 1
```

**Checkpoint**

```bash
git add -A && git commit -m "E2-T4: entrar, invitar y ajustar"
git tag step-09-entrar
```

### `E2-T5` — Equipos y fotos

**Depends on:** `E2-T4` · **Priority:** p1

Porta las tarjetas de equipo, el plantel y el recorte de fotos de `referencia/libreta-de-softbol.html`. La ruta de cada
imagen es `<liga_id>/<equipo_id>/<uuid>.<jpg|png>`, siempre nueva. «Archivar» un jugador pone `activo` en falso; no existe borrar. Archivar un equipo es solo del admin.

**Files**
- `src/pantallas/equipos.js` — nuevo
- `src/nucleo/imagenes.js` — nuevo
- `tests/e2e/equipos.spec.js` — nuevo

**Acceptance**

1. **WHEN** un manager agrega un jugador a su equipo **THE SYSTEM SHALL** mostrarlo en el plantel, también después de recargar
2. **WHEN** se archiva un jugador **THE SYSTEM SHALL** conservar su fila y sus jugadas, y ofrecer `Reactivar`
3. **WHEN** un manager abre otro equipo **THE SYSTEM SHALL** no mostrar ningún botón de edición
4. **WHEN** se sube una foto grande **THE SYSTEM SHALL** guardar un JPEG de 160 por 160 px
5. **WHEN** el archivo elegido no es una imagen **THE SYSTEM SHALL** mostrar `Ese archivo no es una foto.` y no guardar nada

**Verify**

```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/equipos.spec.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E2-T5: equipos y fotos"
git tag step-10-equipos
```

---

## Epic acceptance

1. **WHEN** una persona invitada como manager entra y edita su plantel **THE SYSTEM SHALL** guardar el cambio y negarle los demás equipos
2. **WHEN** la señal se cae durante un envío **THE SYSTEM SHALL** conservar cada jugada en la cola o en «No se pudo guardar»

```bash
npm run format:check
npm run lint
npm test
npm run test:e2e
```

## Pitfalls

- **Los triggers corren aunque el id exista** — reenviar tras cerrarse el juego da error; pregunta `jugada(id)` antes de darla por perdida.
- **`update` sin permiso no falla** — RLS afecta cero filas y calla; por eso se piden los ids de vuelta.
- **Dos páginas comparten `localStorage`** — sin releer antes de escribir, el backend de prueba pisa jugadas.

## Before moving on

- [ ] Las cinco tareas están en `done` y todos sus Verify pasaron sin editarlos.
- [ ] Cada tarea tiene su commit y su tag (`git tag -l 'step-*'`).
- [ ] Los contratos de «Produced» existen con esa firma.
- [ ] `.env.example` sigue con las dos variables de Supabase; este epic no agrega otras.
