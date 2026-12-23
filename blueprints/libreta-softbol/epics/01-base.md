# Epic 01: Base

> Al terminar existen el cascarón instalable, el motor que reproduce un juego igual que el viejo y el esquema de la base.

| | |
|---|---|
| **Epic id** | `01-base` |
| **Tasks** | `E1-T1` … `E1-T5` |
| **Depends on** | el Bootstrap de `blueprint.md` §10 |
| **Unlocks** | `02-datos-y-liga`, `03-juego-y-publicacion` |
| **Parallel with** | ninguno; dentro del epic, `E1-T5` no depende de `E1-T2` a `E1-T4` |

Este archivo basta para saber qué hacer. `blueprint.md` se abre solo para copiar o implementar lo literal que
cada tarea nombra: §9 paso 1 (código), §4 (SQL) y §5 (contrato del motor).

---

## Stack

JavaScript con módulos ES y JSDoc · Vite · CSS propio · Supabase · IndexedDB · GitHub Pages. Paquetes con
`npm`; Node en `.nvmrc`; versiones en `package-lock.json`.

| Tarea | Comando |
|---|---|
| Formato y reglas | `npm run format` · `npm run format:check` · `npm run lint` |
| Una prueba | `npm test -- tests/unit/juego.test.js` |
| Navegador | `npm run test:e2e -- tests/e2e/humo.spec.js` |

**Gate:** los comandos Verify de la tarea. Ninguno necesita un servicio externo.

## Directory subtree

```
index.html                 nuevo
src/main.js                nuevo
src/estilos.css            ya existe
src/nucleo/dom.js          nuevo
src/pantallas/liga.js      nuevo
src/motor/                 nuevo: resultados, movimientos, fusion, juego, construir, narracion, promedios
supabase/migrations/       nuevo: 0001_esquema.sql
tests/unit/ tests/paridad/ tests/bd/ tests/e2e/   nuevos
tests/apoyo/liga-demo.js   ya existe
referencia/                solo lectura
```

## Data model touched here

| Entity | Fields | Notes |
|---|---|---|
| todas | las de `0001_esquema.sql` | se crean aquí; los permisos llegan en `E2-T1` |
| `jugadas` | `id, juego_id, equipo_id, media, pos, tipo, datos, anulada` | es la entrada del motor |

## Contracts

**Consumed:** `referencia/anotador-de-softball.html` (motor viejo) y los archivos del workspace.

**Produced**

| Export | Signature | Used by |
|---|---|---|
| `src/main.js` → `PANTALLAS` | `{ruta, modulo, titulo, menu}[]` | epics 02 y 03 |
| `src/nucleo/dom.js` → `el` | `(etiqueta, atributos, hijos) → HTMLElement` | epics 02 y 03 |
| `src/motor/resultados.js` → `resultadosPara` | `(modalidad, bases, outs) → {codigo, etiqueta, disponible}[]` | epic 03 |
| `src/motor/movimientos.js` | `movimientosDe`, `impulsadasDe`, `validarMovimientos`, `esSimple` | epic 03 |
| `src/motor/juego.js` | `reproducir({juego, alineaciones, jugadas, reglas, hasta}) → estado`, `marcador(juego, estado)` | epic 03 |
| `src/motor/construir.js` | `nuevaJugada`, `siguientePos`, `posEntre`, `turnoDe`, `mediaDeTrabajo` | epic 03 |
| `src/motor/promedios.js` | `bateo(b)`, `pitcheo(p, entradas)`, `fildeo(f)` | epic 03 |
| `tests/bd/apoyo-bd.js` | `abrirBase({hasta})`, `cargarDemo(db, demo)`, `como(db, usuarioId, sql, parametros)` | epic 02 |

## Conventions that bite in this area

- Imports relativos con `.js` al final.
- El motor no toca DOM, red ni reloj, y nunca modifica lo que recibe.
- `media = (entrada - 1) * 2 + mitad`; par batea el visitante, impar el local.
- Las claves de estadística son las viejas (`AB`, `RBI`, `ER`, `O`).

Reglas: `CLAUDE.md`, `.claude/rules/motor.md`, `.claude/rules/bd.md`.

---

## Tasks

### `E1-T1` — Cascarón de la app

**Depends on:** nada · **Priority:** p0

Copia literal los cinco bloques de `blueprint.md` §9, paso 1. Las configuraciones, el CSS y `public/` ya están.
`main.js` descubre las pantallas con `import.meta.glob`: las que faltan no salen en el menú.

**Files**
- `index.html` — nuevo
- `src/main.js` — nuevo
- `src/nucleo/dom.js` — nuevo
- `src/pantallas/liga.js` — nuevo
- `tests/e2e/humo.spec.js` — nuevo

**Acceptance**

1. **WHEN** se abre la raíz en `http://127.0.0.1:4173` y en `http://127.0.0.1:4174` **THE SYSTEM SHALL** mostrar un título de nivel 1 con el texto `Libreta de Softbol` y ningún error de página
2. **WHEN** carga la versión construida **THE SYSTEM SHALL** dejar un service worker activo y servir un manifiesto con `short_name` igual a `Libreta`
3. **WHEN** la dirección es `#/no-existe` **THE SYSTEM SHALL** mostrar `Esa página no existe.` y un enlace `Volver a la liga`
4. **WHEN** la pantalla mide 320 px de ancho **THE SYSTEM SHALL** no tener desplazamiento horizontal

**Verify**

```bash
npm run format:check
npm run lint
npm run test:e2e -- tests/e2e/humo.spec.js
test -f dist/manifiesto-archivos.json
```

**Checkpoint**

```bash
git add -A && git commit -m "E1-T1: cascaron de la app"
git tag step-01-cascaron
```

### `E1-T2` — Resultados y movimientos

**Depends on:** `E1-T1` · **Priority:** p0

Porta `RES`, `BASE_LAB`, `defaultMoves`, `defaultRbi` y `validateMoves` de la referencia, con los mismos códigos,
etiquetas y mensajes. Un movimiento es `[desde, hasta]`: desde 0 es el bateador; hasta 0 es out y 4 anota. `DP` y
`FC` piden corredores; `DP`, `SF` y `SH`, menos de 2 outs; `SF`, corredor en tercera.

**Files**
- `src/motor/resultados.js` — nuevo
- `src/motor/movimientos.js` — nuevo
- `tests/unit/resultados.test.js` — nuevo
- `tests/unit/movimientos.test.js` — nuevo

**Acceptance**

1. **WHEN** se pide `HR` con corredores en primera y tercera **THE SYSTEM SHALL** proponer que anoten los dos y el bateador, con 3 impulsadas
2. **WHEN** se pide `BB` con corredores en segunda y tercera **THE SYSTEM SHALL** dejar a los dos en su base y poner al bateador en primera
3. **WHEN** dos corredores terminan en la misma base **THE SYSTEM SHALL** devolver `Dos corredores no pueden quedar en la misma base.`
4. **WHEN** una jugada sumaría más de 3 outs **THE SYSTEM SHALL** devolver `Esa jugada daría más de 3 outs.`
5. **WHEN** la modalidad es `lento` **THE SYSTEM SHALL** no ofrecer `SH` ni `HBP`

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/resultados.test.js tests/unit/movimientos.test.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E1-T2: resultados y movimientos"
git tag step-02-movimientos
```

### `E1-T3` — Reproducir el juego

**Depends on:** `E1-T2` · **Priority:** p0

Implementa el contrato del motor de `blueprint.md` §5: forma de `datos` por tipo, orden, tabla de casos y estado. La
ofensiva se ordena por `pos` y luego `id`; lo defensivo entra después de la última ofensiva con `pos <= tras_pos`; los
`fildeo` se indexan por `jugada_id` y llevan la misma `media` que su jugada. `nuevaJugada` calcula `pos` contando también
las anuladas. Los corredores se mueven del más adelantado al bateador y ninguno desaparece. Prueba cada fila de la tabla de casos:
`corredor_no_esta`, `fuera_de_orden`, `fuera_de_alineacion`, bateador sin base libre, los tres motivos de `fildeo` ignorado y
dos copias locales distintas del mismo id.

**Files**
- `src/motor/fusion.js` — nuevo
- `src/motor/juego.js` — nuevo
- `src/motor/construir.js` — nuevo
- `src/motor/narracion.js` — nuevo
- `tests/unit/juego.test.js` — nuevo

**Acceptance**

1. **WHEN** las mismas jugadas llegan en otro orden o repetidas **THE SYSTEM SHALL** producir el mismo estado, y entre la copia del servidor y la de la cola usar la del servidor
2. **WHEN** la defensa anota un lanzador nuevo **THE SYSTEM SHALL** cargarle solo los bateadores con `pos` mayor que su `tras_pos`, y aplicarlo aunque se anote después del tercer out
3. **WHEN** a una mitad anterior le faltan outs, aunque no tenga ninguna jugada **THE SYSTEM SHALL** incluirla en `incompletas` y no declarar el final automático
4. **WHEN** el local pasa al frente en la baja de la última entrada **THE SYSTEM SHALL** terminar el juego con motivo `dejado_en_terreno`
5. **WHEN** una corrección manda a un corredor a una base ocupada **THE SYSTEM SHALL** dejar quieto al que ya estaba, parar al otro en la base libre más adelantada antes de esa y avisar `base_ocupada`
6. **WHEN** se anula una jugada **THE SYSTEM SHALL** producir el mismo estado que sin ella, salvo la lista `anuladas`

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/unit/juego.test.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E1-T3: reproducir el juego"
git tag step-03-motor
```

### `E1-T4` — Paridad y regresiones

**Depends on:** `E1-T3` · **Priority:** p0

`motor-viejo.js` corta el guion de la referencia desde `(function(){` hasta el comentario `Estado de la interfaz`,
expone sus funciones y lo corre con `node:vm` y un `localStorage` de mentira. Genera los juegos con el motor viejo,
tradúcelos (`pa` a `turno`, `run` a `corredor`, `sub` a `cambio`, `pitcher` a `lanzador`, `e.f` a `fildeo`) y compara
tras pasar ambos por JSON, con los `Set` como listas ordenadas. WHIP es (BB+H)·3/O, sin golpeados. El
generador solo produce jugadas válidas: sin base ocupada ni destino hacia atrás. En `propiedades.test.js`, además, rompe juegos al azar (quitar, anular, cambiar
jugadas) sin compararlos con el viejo: nada de excepciones, `NaN`, dos corredores en una base ni corredores perdidos. En
`regresiones.test.js` van los fallos 1 a 4 (impulsada, robo, tercer out, carrera del jonrón) y una prueba de WHIP con
un golpeado.

**Files**
- `src/motor/promedios.js` — nuevo
- `tests/paridad/motor-viejo.js` — nuevo
- `tests/paridad/paridad.test.js` — nuevo
- `tests/paridad/propiedades.test.js` — nuevo
- `tests/unit/regresiones.test.js` — nuevo

**Acceptance**

1. **WHEN** se corre la secuencia de `seed()` en los dos motores **THE SYSTEM SHALL** dar iguales marcador, línea, hits, errores, dejados, bateo y pitcheo
2. **WHEN** fast-check genera juegos válidos al azar con turnos, corredores y cambios **THE SYSTEM SHALL** dar el mismo resultado en los dos motores, salvo WHIP y los textos del relato
3. **WHEN** se reproduce cualquier juego generado **THE SYSTEM SHALL** cumplir que las carreras de cada equipo son la suma de su línea, de las anotadas por sus jugadores y de las permitidas por los lanzadores rivales
4. **WHEN** un sencillo impulsa a un corredor **THE SYSTEM SHALL** darle la impulsada al bateador de ese turno y no al siguiente
5. **WHEN** un corredor roba con otro jugador al bate **THE SYSTEM SHALL** sumar `SB` solo al corredor
6. **WHEN** el tercer out cierra la mitad **THE SYSTEM SHALL** contárselo al lanzador que estaba en la lomita

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/paridad tests/unit
```

**Checkpoint**

```bash
git add -A && git commit -m "E1-T4: paridad y regresiones"
git tag step-04-paridad
```

### `E1-T5` — Esquema de la base

**Depends on:** `E1-T1` · **Priority:** p0

Copia literal de `blueprint.md` §4 la migración, el preludio y el ayudante. La prueba abre siempre con
`abrirBase({ hasta: '0001' })`, para que siga pasando cuando exista la migración de permisos.

**Files**
- `supabase/migrations/0001_esquema.sql` — nuevo
- `tests/bd/preludio.sql` — nuevo
- `tests/bd/apoyo-bd.js` — nuevo
- `tests/bd/esquema.test.js` — nuevo

**Acceptance**

1. **WHEN** se aplican el preludio y la primera migración a una base vacía **THE SYSTEM SHALL** crear sin error todas las tablas que declara `0001_esquema.sql`
2. **WHEN** se guardan dos jugadas con el mismo juego, equipo, media y `pos` **THE SYSTEM SHALL** rechazar la segunda por `jugadas_pos_unica`
3. **WHEN** un juego usa un equipo de otra liga **THE SYSTEM SHALL** rechazarlo por llave foránea
4. **WHEN** se marca una segunda temporada `actual` en la misma liga **THE SYSTEM SHALL** rechazarla
5. **WHEN** se pone marcador oficial sin motivo **THE SYSTEM SHALL** rechazarlo por `juegos_oficial`

**Verify**

```bash
npm run format:check
npm run lint
npm test -- tests/bd/esquema.test.js
```

**Checkpoint**

```bash
git add -A && git commit -m "E1-T5: esquema de la base"
git tag step-05-esquema
```

---

## Epic acceptance

1. **WHEN** se corren juntas las pruebas de motor, paridad y base **THE SYSTEM SHALL** terminar en 0 sin pruebas saltadas
2. **WHEN** el motor nuevo y el viejo difieren en un juego generado **THE SYSTEM SHALL** hacer fallar la prueba de paridad con ese juego

```bash
npm run format:check
npm run lint
npm test
npm run test:e2e
```

## Pitfalls

- **Anular y `pos`** — una fila anulada sigue ocupando su `pos`; si no se cuenta, la próxima choca.
- **Cortar mal el guion viejo** — después del comentario de la interfaz hay código que toca el DOM.
- **Adivinar el fin de la mitad** — una mitad con jugadas por llegar se marca incompleta; no se corrige sola.

## Before moving on

- [ ] Las cinco tareas están en `done` y todos sus Verify pasaron sin editarlos.
- [ ] Cada tarea tiene su commit y su tag (`git tag -l 'step-*'`).
- [ ] Los contratos de «Produced» existen con esa firma.
- [ ] Este epic no agrega variables de entorno.
