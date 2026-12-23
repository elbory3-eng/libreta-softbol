# Libreta de Softbol

App web instalable (PWA) para una liga dominicana de softbol: cada manager anota lo que hace su
equipo, el rival lo ve en vivo sin poder cambiarlo, y la liga saca posiciones y estadísticas solas.

## Comandos

| Tarea | Comando |
|---|---|
| Instalar | `npm ci` (la primera vez, `npm install`) |
| Desarrollo | `npm run dev` — http://127.0.0.1:5173 (pide `.env` con la base real) |
| Construir | `npm run build` (sale en `dist/`) · `npm run build:e2e` (sale en `dist-e2e/`) |
| Ver lo construido | `npm run preview` (4173) · `npm run preview:e2e` (4174) |
| Pruebas | `npm test` · un archivo: `npm test -- tests/unit/juego.test.js` |
| Pruebas en navegador | `npm run test:e2e` · un archivo: `npm run test:e2e -- tests/e2e/humo.spec.js` |
| Revisar código | `npm run lint` · `npm run format` · `npm run format:check` |
| Todo junto | `npm run verificar` |

**Compuerta:** `npm run verificar` termina en 0 antes de dar una tarea por hecha (en el paso 1
todavía no hay pruebas de vitest; usa el bloque Verify de ese paso).

No hay Docker ni psql: Postgres corre dentro de vitest con PGlite. Las versiones están en
`package-lock.json`; léelas, no las adivines.

## Stack

JavaScript con módulos ES y JSDoc · Vite · CSS propio · Supabase (Postgres, Auth, Realtime, Storage
privado) · IndexedDB con `idb` · GitHub Pages. Sin TypeScript y sin framework de interfaz.

## Arquitectura

**Camino de una jugada.** Toque en `src/juego/al-bat.js` → `src/motor/construir.js` arma la jugada
con su uuid → `src/sinc/cola.js` la guarda en IndexedDB → la pantalla se repinta con
`src/motor/juego.js` → `src/sinc/sincronizador.js` la envía por `src/datos/supabase.js` → el trigger
`jugadas_validar` decide si se acepta → Realtime avisa → el teléfono del rival vuelve a leer y a
reproducir las jugadas.

**No hay totales guardados.** Marcador, promedios y posiciones siempre salen de reproducir las
jugadas no anuladas. La única excepción es el marcador oficial que fija el administrador.

| Capa | Puede importar | Nunca |
|---|---|---|
| `src/motor/**` | solo `src/motor/**` | DOM, red, reloj, azar (el uuid se recibe o sale de `crypto`) |
| `src/datos/**` | `src/datos/contrato.js`, supabase-js | pantallas, motor |
| `src/sinc/**` | `src/datos/contrato.js`, `src/motor/construir.js`, `idb` | DOM, pantallas |
| `src/nucleo/**` | solo `src/nucleo/**` | red, motor |
| `src/juego/**` | `juego`, `motor`, `sinc`, `nucleo`, `pantallas/piezas.js`, `datos/contrato.js` | supabase-js |
| `src/pantallas/**` | `pantallas/piezas.js`, `juego`, `motor`, `sinc`, `nucleo`, `datos/contrato.js` | supabase-js, SQL |
| `src/main.js` | `backend-elegido`, `sinc`, `nucleo`, `pantallas`, `datos/contrato.js` | supabase-js |

Las pantallas leen por `ctx.datos`, que sin señal responde con la copia de `src/sinc/copias.js`.

| Asunto | Única fuente |
|---|---|
| Esquema y permisos | `supabase/migrations/*.sql` (escritas a mano, en orden de nombre) |
| Qué puede pasar en una jugada | `src/motor/resultados.js` y `src/motor/movimientos.js` |
| Orden de las jugadas | `src/motor/fusion.js` |
| Métodos de datos y códigos de error | `src/datos/contrato.js` |
| Rutas | tabla `PANTALLAS` de `src/main.js` |
| Colores y clases | `src/estilos.css` |

## Reglas de código

1. Imports relativos con extensión `.js` (`./nucleo/dom.js`). La única excepción es
   `backend-elegido`, que resuelven `vite.config.js` y `vitest.config.js`.
2. El HTML se arma con `el()` de `src/nucleo/dom.js`. Todo texto entra por `textContent`.
3. Máximo 300 líneas por archivo `.js` de `src/`. Si pasa, se divide. `src/estilos.css` no tiene tope.
4. Identificadores en español, sin acentos ni ñ. Textos para la gente, con acentos.
5. La fecha de hoy sale de `hoyLocal()`; `toISOString()` está prohibido por ESLint.
6. Cada pantalla exporta `pintar(raiz, ctx)` y puede devolver una función de limpieza.
7. Nada de dependencias nuevas sin anotar la razón en el commit.
8. Al terminar de escribir, `npm run format`.
9. Volver a un punto anterior (`git reset --hard step-…`) lo hace una persona. Detente y pídelo.

## Diseño

Marca Diamante 7. Oscuro es el de entrada; claro es para anotar al sol.

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo `--bg` | `#f6f3fc` | `#170f32` |
| Tarjetas `--surface` | `#ffffff` | `#28194a` |
| Texto `--fg` | `#190f30` | `#f7f3ff` |
| Texto suave y borde de campos `--muted` | `#5f5478` | `#d4c9ed` |
| Líneas `--line` | `#ddd4ee` | `#604785` |
| En vivo y bases `--clay` | `#0b7a54` | `#6affc5` |
| Peligro y rechazos `--warn` | `#b3341f` | `#ff9d8a` |
| Acción `--accent` / `--accent-fg` | `#5b35a8` / `#ffffff` | `#b99aff` / `#190f30` |

Títulos Space Grotesk 600–700; cuerpo Inter 15px/1.45. Radio 6 px en botones y 8 px en tarjetas. Sin
sombras. Primero celular de 390×844; ancho máximo 820 px. En la pantalla de anotar, todo lo que se
toca mide 48 px o más y hay una sola acción principal por área.

## Entorno

| Variable | Hace falta para | De dónde sale |
|---|---|---|
| `VITE_SUPABASE_URL` | publicar y `npm run dev` | Supabase → Project Settings → Data API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | publicar y `npm run dev` | Supabase → Project Settings → API Keys |
| `VITE_BACKEND` | solo pruebas; ya está en `.env.e2e` | fijo: `memoria` |

Ninguna prueba necesita la base real.

## Reglas por área

| Archivo | Aplica a |
|---|---|
| `.claude/rules/motor.md` | `src/motor/**`, `tests/unit/**`, `tests/paridad/**` |
| `.claude/rules/bd.md` | `supabase/**`, `tests/bd/**` |
| `.claude/rules/pantallas.md` | `src/pantallas/**`, `src/juego/**`, `tests/e2e/**` |

Plan de trabajo: `blueprints/libreta-softbol/tasks.json` y `epics/`.

## Innegociable

1. Una jugada nunca se borra: se anula. Un jugador o equipo nunca se borra: se archiva.
2. Nunca guardes totales ni hagas leer-sumar-escribir.
3. Todo permiso se decide en la base (RLS y triggers). Esconder un botón no es un permiso.
4. Nunca una clave secreta ni `service_role` en el código, en el repo ni en el navegador.
5. Ninguna jugada se pierde en silencio: o está enviada, o en cola, o en «No se pudo guardar».
6. `referencia/` y `blueprints/` son de solo lectura, salvo el campo `status` de `tasks.json`.
7. Nunca marques hecha una tarea con una prueba fallando, saltada o cambiada para que pase.
