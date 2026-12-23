# Epic 03: Juego y publicación

> Al terminar se programa, se anota, se mira en vivo, se corrige y se cierra un juego; la liga ve sus números y la app queda lista para publicar.

| | |
|---|---|
| **Epic id** | `03-juego-y-publicacion` |
| **Tasks** | `E3-T1` … `E3-T5` |
| **Depends on** | `01-base`, `02-datos-y-liga` |
| **Unlocks** | la lista de lanzamiento de `blueprint.md` §20.1 |
| **Parallel with** | ninguno |

Este archivo basta para saber qué hacer. `blueprint.md` se abre solo para lo literal que cada tarea nombra: §5 (forma de
`datos` y del estado), §9 paso 15 (el workflow) y §20.1 (lista de lanzamiento).

---

## Stack

JavaScript con módulos ES y JSDoc · Vite · CSS propio · Supabase · IndexedDB con `idb` · GitHub Pages. Paquetes con
`npm`; Node en `.nvmrc`; versiones en `package-lock.json`.

| Tarea | Comando |
|---|---|
| Formato y reglas | `npm run format` · `npm run format:check` · `npm run lint` |
| Una prueba | `npm test -- tests/unit/temporada.test.js` |
| Navegador | `npm run test:e2e -- tests/e2e/anotar.spec.js` |
| Todo | `npm run verificar` |

**Gate:** los comandos Verify de la tarea. Ninguno necesita un servicio externo.

## Directory subtree

```
src/nucleo/      calendario.js, exportar.js                nuevos
src/motor/       temporada.js                              nuevo; el resto, solo lectura
src/juego/       alineacion, al-bat, diamante, defensa, corregir, cerrar   nuevos
src/pantallas/   calendario.js, juego.js, stats.js         nuevos
src/pantallas/liga.js                                      existe, se edita
tests/unit/ tests/e2e/                                     pruebas nuevas
.github/workflows/publicar.yml                             nuevo
docs/puesta-en-marcha.md                                   nuevo
```

## Data model touched here

| Entity | Fields | Notes |
|---|---|---|
| `temporadas`, `juegos` | programación, `estado`, `oficial_*`, lanzadores | el estado solo cambia con funciones |
| `alineaciones` | `orden`, `lanzador_inicial` | cerrada desde la primera jugada |
| `jugadas`, `jugadas_historial` | `tipo`, `datos`, `anulada` | nunca se borran |
| `anotadores` | suplente por juego y equipo | lo pone el admin |

## Contracts

**Consumed**

| From | Interface | Guarantee |
|---|---|---|
| `01-base` | `reproducir`, `marcador`, `nuevaJugada`, `posEntre`, `turnoDe`, `mediaDeTrabajo`, `resultadosPara`, `validarMovimientos`, `esSimple`, `bateo`, `pitcheo`, `fildeo` | puras |
| `02-datos-y-liga` | `ctx.datos`, `ctx.sinc.agregar`, `abrirJuego`, piezas de `piezas.js` | `agregar` termina cuando la jugada ya está en el teléfono |
| SQL | `iniciar_juego`, `cerrar_juego`, `reabrir_juego`, `borrar_programados`, `usar_temporada` | errores con los códigos de `contrato.js` |

**Produced**

| Export | Signature | Used by |
|---|---|---|
| `src/nucleo/calendario.js` → `hoyLocal` | `(ahora) → 'AAAA-MM-DD'` | pantallas |
| `src/motor/temporada.js` | `acumular`, `posiciones`, `ranking`, `lideres` | Liga y Stats |
| `docs/puesta-en-marcha.md` | guía | el administrador |

## Conventions that bite in this area

- Todo lo tocable al anotar mide 48 px o más; una sola acción llena por área.
- Un repintado en vivo no cierra una hoja abierta.
- Nadie anota un out desde la defensa.
- Los ids `externo:` no cuentan en estadísticas de temporada.

Reglas: `CLAUDE.md`, `.claude/rules/pantallas.md`, `.claude/rules/motor.md`.

---

## Tasks

### `E3-T1` — Calendario y temporadas

**Depends on:** `E2-T5` · **Priority:** p0

Porta de `referencia/libreta-de-softbol.html` el todos contra todos, el reparto de fechas y la exportación PNG y PDF.
La fecha sale de los campos locales de `Date`, nunca de UTC. Solo el admin programa; borrar usa `borrar_programados`.

**Files**
- `src/nucleo/calendario.js` — nuevo
- `src/nucleo/exportar.js` — nuevo
- `src/pantallas/calendario.js` — nuevo
- `tests/unit/calendario.test.js` — nuevo
- `tests/e2e/calendario.spec.js` — nuevo

**Acceptance**

1. **WHEN** son las 8:30 p. m. del 23 de diciembre de 2026 en Santo Domingo **THE SYSTEM SHALL** proponer la fecha `2026-12-23`
2. **WHEN** se genera una vuelta entre equipos **THE SYSTEM SHALL** enfrentar cada par una sola vez y no repetir un equipo en la misma jornada
3. **WHEN** el admin borra los juegos sin jugar **THE SYSTEM SHALL** conservar todo juego que tenga jugadas
4. **WHEN** se exporta el calendario **THE SYSTEM SHALL** entregar un archivo que empieza con `%PDF-` y otro con la firma PNG
5. **WHEN** un manager abre el calendario **THE SYSTEM SHALL** mostrar los juegos sin botones para crear, generar o borrar

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/calendario.test.js
npm run test:e2e -- tests/e2e/calendario.spec.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E3-T1: calendario y temporadas"
git tag step-11-calendario
```

### `E3-T2` — Anotar al bate

**Depends on:** `E1-T4`, `E3-T1` · **Priority:** p0

La pantalla abre el juego, reproduce y repinta; su contenedor lleva la clase `juego`, que da los 48 px. El panel anota
en `mediaDeTrabajo(estado, lado)`. Las de `anuladas` salen aparte y tachadas. El juego abierto queda copiado en el teléfono, y
la prueba lo recarga con `context.setOffline(true)` cuando el service worker ya está activo. Si `esSimple`, un toque guarda; si no, una hoja trae movimientos e
impulsadas ya puestos y editables, con «Guardar» apagado mientras `validarMovimientos` dé mensaje. «Deshacer» anula la
última jugada propia no anulada, sin límite. Tocar un corredor abre avanza, robo, atrapado robando y out. Contra un
rival de fuera, el mismo manager anota la baja con «Rival 1», «Rival 2» y así.

**Files**
- `src/pantallas/juego.js` — nuevo
- `src/juego/alineacion.js` — nuevo
- `src/juego/al-bat.js` — nuevo
- `src/juego/diamante.js` — nuevo
- `tests/e2e/anotar.spec.js` — nuevo

**Acceptance**

1. **WHEN** el manager al bate toca `Sencillo` con las bases vacías **THE SYSTEM SHALL** guardar la jugada con ese único toque y poner al bateador en primera
2. **WHEN** se guarda un jonrón con un corredor en base **THE SYSTEM SHALL** sumar 2 carreras, 2 impulsadas y mostrar en el relato quién anotó
3. **WHEN** se tocan 5 resultados seguidos con 500 ms de atraso en el servidor y luego `Deshacer` 3 veces **THE SYSTEM SHALL** terminar en `Todo guardado` con las 5 jugadas en la base, las 3 últimas anuladas y a la vista tachadas
4. **WHEN** se recarga la página sin señal con un juego en vivo abierto **THE SYSTEM SHALL** volver a mostrar ese juego con su marcador y `Sin señal`, y dejar seguir anotando
5. **WHEN** dos corredores quedan en la misma base en la hoja **THE SYSTEM SHALL** mostrar el mensaje y dejar `Guardar` apagado
6. **WHEN** la liga no permite robos **THE SYSTEM SHALL** no ofrecer robo ni atrapado robando

**Verify**

```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/anotar.spec.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E3-T2: anotar al bate"
git tag step-12-anotar
```

### `E3-T3` — Defensa, rival y correcciones

**Depends on:** `E3-T2` · **Priority:** p0

La defensa cambia lanzador y jugadores y, si quiere, dice quién hizo el out, de quién fue el error y qué carrera fue
sucia. Corregir permite cambiar, anular, restaurar o agregar una que faltó con `posEntre`, y enseña el historial. Cerrar
pide dos toques y antes avisa si hay `incompletas`, o jugadas por enviar o rechazadas en el teléfono; el admin puede reabrir, poner marcador oficial con motivo y autorizar un suplente. Si la media actual es
del rival y no termina (se quedó sin señal), un botón secundario «Empezar nuestra mitad» abre el panel propio en la
media siguiente. El que volvió con señal sigue en su mitad: el panel usa `mediaDeTrabajo` y `reproducir` con `hasta`.

**Files**
- `src/pantallas/juego.js` — edit: monta defensa, correcciones, cierre y vista del rival
- `src/juego/defensa.js` — nuevo
- `src/juego/corregir.js` — nuevo
- `src/juego/cerrar.js` — nuevo
- `tests/e2e/rival.spec.js` — nuevo

**Acceptance**

1. **WHEN** un manager guarda una jugada **THE SYSTEM SHALL** mostrarla en la página del rival, con quién anotó, sin recargar
2. **WHEN** el rival mira la mitad ajena **THE SYSTEM SHALL** no ofrecerle botones de resultado, `Deshacer` ni corregir
3. **WHEN** se corrige una jugada de una entrada anterior **THE SYSTEM SHALL** recalcular el marcador en las dos páginas y mostrar quién la cambió
4. **WHEN** faltan jugadas del rival y se toca `Empezar nuestra mitad` dos veces **THE SYSTEM SHALL** dejar anotar en la mitad siguiente y mostrar `Faltan jugadas de` con el nombre del rival
5. **WHEN** el admin pone un marcador oficial con motivo y se recarga la página **THE SYSTEM SHALL** mostrar ese marcador, el motivo y la palabra `Oficial`
6. **WHEN** se va a cerrar un juego con jugadas por llegar o por enviar **THE SYSTEM SHALL** avisarlo antes, y una vez cerrado ofrecer `Reabrir` solo al administrador

**Verify**

```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/anotar.spec.js tests/e2e/rival.spec.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E3-T3: defensa, rival y correcciones"
git tag step-13-rival
```

### `E3-T4` — Posiciones y estadísticas

**Depends on:** `E3-T3` · **Priority:** p1

Los promedios cuentan juegos `final` y `en_vivo`; las posiciones, solo `final` y con `marcador()`. Orden: PCT con empate a
medias, entre sí, diferencia de carreras, nombre. Mínimos: 1.5 AB y 1 entrada lanzada por juego del equipo, hacia arriba.
Porta las categorías de la referencia y agrega FPCT.

**Files**
- `src/motor/temporada.js` — nuevo
- `src/pantallas/liga.js` — edit: en vivo, próximos, posiciones y líderes
- `src/pantallas/stats.js` — nuevo; sirve `#/ranking` y `#/stats`
- `tests/unit/temporada.test.js` — nuevo
- `tests/e2e/estadisticas.spec.js` — nuevo

**Acceptance**

1. **WHEN** dos equipos empatan en PCT y uno ganó el juego entre ellos **THE SYSTEM SHALL** poner primero al que ganó
2. **WHEN** un juego tiene marcador oficial **THE SYSTEM SHALL** usarlo en las posiciones y no cambiar los promedios de los jugadores
3. **WHEN** un bateador no llega al mínimo de turnos **THE SYSTEM SHALL** dejarlo fuera del ranking de AVG y mostrarlo en Stats
4. **WHEN** se cierra un juego anotado en la app **THE SYSTEM SHALL** reflejarlo en posiciones y líderes sin ningún paso manual
5. **WHEN** la temporada no tiene juegos **THE SYSTEM SHALL** mostrar un texto de lista vacía y ningún `NaN`

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/temporada.test.js
npm run test:e2e -- tests/e2e/humo.spec.js tests/e2e/estadisticas.spec.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E3-T4: posiciones y estadisticas"
git tag step-14-estadisticas
```

### `E3-T5` — Sin señal, accesibilidad y publicación

**Depends on:** `E3-T4` · **Priority:** p1

Espera el service worker activo antes de `context.setOffline(true)`. La accesibilidad se comprueba con aserciones
propias; no se agrega ninguna librería. Copia literal el workflow de `blueprint.md` §9, paso 15. La guía sigue la lista
de lanzamiento de §20.1, con los títulos que nombra ese paso. Si una comprobación destapa un fallo de una pantalla,
corrígelo en su archivo y anótalo en el commit.

**Files**
- `tests/e2e/sin-senal.spec.js` — nuevo
- `tests/e2e/accesibilidad.spec.js` — nuevo
- `.github/workflows/publicar.yml` — nuevo
- `docs/puesta-en-marcha.md` — nuevo

**Acceptance**

1. **WHEN** se anotan jugadas sin señal y se recarga la página **THE SYSTEM SHALL** abrir la app, conservar las jugadas y mostrar `Sin señal`
2. **WHEN** vuelve la señal **THE SYSTEM SHALL** enviar todo sin que nadie toque nada y mostrar `Todo guardado`
3. **WHEN** se revisa cada pantalla principal **THE SYSTEM SHALL** tener nombre accesible en todo botón, enlace y campo, y un solo título de nivel 1
4. **WHEN** se revisa la pantalla de anotar a 390 px **THE SYSTEM SHALL** dar 48 px o más de alto y ancho a cada botón de resultado y de base
5. **WHEN** se calcula el contraste del texto en claro y oscuro **THE SYSTEM SHALL** dar 4.5 a 1 o más
6. **WHEN** una hoja se abre y se cierra con el teclado **THE SYSTEM SHALL** devolver el foco al botón que la abrió

**Verify**

```bash
npm run verificar
grep -q 'path: dist' .github/workflows/publicar.yml
grep -q '^## 5. Juego piloto' docs/puesta-en-marcha.md
status=0; grep -rqF -e '.skip(' -e '.only(' tests || status=$?; test "$status" -eq 1
```

**Checkpoint**

```bash
git add -A && git commit -m "E3-T5: sin senal, accesibilidad y publicacion"
git tag step-15-publicacion
```

---

## Epic acceptance

1. **WHEN** dos managers anotan un juego en dos páginas y se cierra **THE SYSTEM SHALL** mostrar el mismo marcador en ambas y en las posiciones
2. **WHEN** una de las páginas pierde la señal a mitad del juego **THE SYSTEM SHALL** conservar sus jugadas y enviarlas al volver

```bash
npm run verificar
```

## Pitfalls

- **Repintar con la hoja abierta** — el aviso del rival llega mientras el manager escoge movimientos; repinta el fondo, no la hoja.
- **Outs desde la defensa** — un botón de out ahí devuelve el fallo viejo del tercer out.
- **Fecha UTC** — después de las 8 p. m. `toISOString` da mañana; ESLint lo prohíbe.

## Before moving on

- [ ] Las cinco tareas están en `done` y todos sus Verify pasaron sin editarlos.
- [ ] Cada tarea tiene su commit y su tag (`git tag -l 'step-*'`).
- [ ] Los contratos de «Produced» existen con esa firma.
- [ ] Este epic no agrega variables de entorno.
- [ ] Sigue la lista de lanzamiento de `blueprint.md` §20.1, que hace el administrador.
