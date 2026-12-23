import { marcador, reproducir } from './juego.js';
import { nombreExterno } from './narracion.js';
import { bateo, dosDecimales, fildeo, pitcheo, tresDecimales } from './promedios.js';
import { PITCHEO, ceros } from './tablero.js';

const TURNOS_POR_JUEGO = 1.5;
const EN_CUENTA = ['en_vivo', 'final'];

/** Cada `clave` se busca en la fila del jugador. `minimo` dice contra qué se mide. */
export const CATEGORIAS = [
  { clave: 'AVG', titulo: 'Promedio (AVG)', grupo: 'bateo', minimo: 'AB', formato: tresDecimales },
  { clave: 'OBP', titulo: 'Embasado (OBP)', grupo: 'bateo', minimo: 'AB', formato: tresDecimales },
  { clave: 'SLG', titulo: 'Slugging (SLG)', grupo: 'bateo', minimo: 'AB', formato: tresDecimales },
  { clave: 'OPS', titulo: 'OPS', grupo: 'bateo', minimo: 'AB', formato: tresDecimales },
  { clave: 'H', titulo: 'Hits', grupo: 'bateo' },
  { clave: 'HR', titulo: 'Jonrones', grupo: 'bateo' },
  { clave: 'RBI', titulo: 'Impulsadas', grupo: 'bateo' },
  { clave: 'R', titulo: 'Carreras anotadas', grupo: 'bateo' },
  { clave: 'SB', titulo: 'Bases robadas', grupo: 'bateo' },
  { clave: 'BB', titulo: 'Bases por bolas', grupo: 'bateo' },
  {
    clave: 'ERA',
    titulo: 'Efectividad (ERA)',
    grupo: 'pitcheo',
    minimo: 'IP',
    formato: dosDecimales,
    menorEsMejor: true,
  },
  {
    clave: 'WHIP',
    titulo: 'WHIP',
    grupo: 'pitcheo',
    minimo: 'IP',
    formato: dosDecimales,
    menorEsMejor: true,
  },
  { clave: 'K', titulo: 'Ponches lanzando', grupo: 'pitcheo' },
  { clave: 'FPCT', titulo: 'Fildeo (FPCT)', grupo: 'fildeo', formato: tresDecimales },
];
const DE_LIDERES = ['AVG', 'HR', 'RBI', 'SB', 'H', 'ERA'];

export const categoriaDe = (clave) => CATEGORIAS.find((c) => c.clave === clave);
export const textoDe = (categoria, valor) => (categoria.formato ?? String)(valor);

/** De quién es cada jugador en ese juego, según la alineación y lo que anotó cada equipo. */
function equipoDeCada(alineaciones, jugadas) {
  const suyo = new Map();
  for (const { equipo_id, orden, lanzador_inicial } of alineaciones) {
    for (const { jugador_id } of orden ?? []) suyo.set(jugador_id, equipo_id);
    if (lanzador_inicial) suyo.set(lanzador_inicial, equipo_id);
  }
  for (const { tipo, equipo_id, datos } of jugadas) {
    const id = { cambio: datos?.entra, lanzador: datos?.jugador_id, turno: datos?.bateador_id }[
      tipo
    ];
    if (id && !suyo.has(id)) suyo.set(id, equipo_id);
  }
  return suyo;
}

const sumar = (total, parte) => {
  for (const [clave, n] of Object.entries(parte)) total[clave] = (total[clave] ?? 0) + n;
};

/**
 * Suma los juegos en vivo y los terminados. Un juego del que no se tienen jugadas no se cuenta.
 * @param {object[]} juegos
 * @param {Record<string, object[]>} jugadasPorJuego
 * @param {Record<string, object[]>} alineacionesPorJuego
 * @param {object} liga sus reglas, y las entradas con que se saca la efectividad
 * @returns {{jugadores: object[], juegosPorEquipo: Record<string, number>,
 *   estados: Record<string, object>}}
 */
export function acumular(juegos, jugadasPorJuego, alineacionesPorJuego, liga) {
  const jugadores = new Map();
  const juegosPorEquipo = {};
  const estados = {};
  const del = (id, equipo_id) => {
    if (!jugadores.has(id)) {
      jugadores.set(id, { jugador_id: id, equipo_id, bateo: null, pitcheo: null, fildeo: null });
    }
    const jugador = jugadores.get(id);
    jugador.equipo_id = equipo_id ?? jugador.equipo_id;
    return jugador;
  };
  const enOrden = juegos
    .filter((j) => EN_CUENTA.includes(j.estado) && jugadasPorJuego[j.id])
    .sort((a, b) => (`${a.fecha} ${a.hora} ${a.id}` > `${b.fecha} ${b.hora} ${b.id}` ? 1 : -1));

  for (const juego of enOrden) {
    const jugadas = jugadasPorJuego[juego.id];
    const alineaciones = alineacionesPorJuego[juego.id] ?? [];
    const estado = reproducir({ juego, alineaciones, jugadas, reglas: liga });
    estados[juego.id] = estado;
    for (const id of [juego.visitante_id, juego.local_id]) {
      if (id) juegosPorEquipo[id] = (juegosPorEquipo[id] ?? 0) + 1;
    }
    const suyo = equipoDeCada(alineaciones, jugadas);
    for (const grupo of ['bateo', 'pitcheo', 'fildeo']) {
      for (const [id, numeros] of Object.entries(estado[grupo])) {
        if (nombreExterno(id)) continue;
        const jugador = del(id, suyo.get(id));
        jugador[grupo] ??= {};
        sumar(jugador[grupo], numeros);
      }
    }
    if (juego.estado !== 'final') continue;
    for (const [id, clave] of [
      [juego.lanzador_ganador, 'W'],
      [juego.lanzador_perdedor, 'L'],
    ]) {
      if (id) sumar((del(id, suyo.get(id)).pitcheo ??= {}), { [clave]: 1 });
    }
  }

  for (const jugador of jugadores.values()) {
    if (jugador.bateo) Object.assign(jugador.bateo, bateo(jugador.bateo));
    if (jugador.pitcheo) {
      const p = { ...ceros([...PITCHEO, 'W', 'L']), ...jugador.pitcheo };
      jugador.pitcheo = { ...p, ...pitcheo(p, liga.entradas) };
    }
    if (jugador.fildeo) Object.assign(jugador.fildeo, fildeo(jugador.fildeo));
  }
  return { jugadores: [...jugadores.values()], juegosPorEquipo, estados };
}

/* ---------- Posiciones ---------- */

const pct = ({ g, e, j }) => (j ? (g + e / 2) / j : null);
const nueva = () => ({ j: 0, g: 0, p: 0, e: 0, cf: 0, cc: 0 });

function anotarResultado(fila, favor, contra) {
  fila.j += 1;
  fila.cf += favor;
  fila.cc += contra;
  fila[favor > contra ? 'g' : favor < contra ? 'p' : 'e'] += 1;
}

/** Junta los que valen lo mismo, de mayor a menor. */
function grupos(filas, valor) {
  const porValor = new Map();
  for (const fila of filas) porValor.set(valor(fila), [...(porValor.get(valor(fila)) ?? []), fila]);
  return [...porValor].sort(([a], [b]) => b - a).map(([, grupo]) => grupo);
}

/** Orden de los que empatan en PCT: lo que hicieron entre ellos, si todos se enfrentaron. */
function desempatar(empatados, resultados) {
  if (empatados.length < 2) return empatados;
  const entreSi = new Map(empatados.map((fila) => [fila.equipo_id, nueva()]));
  const pares = new Set();
  for (const { lados, carreras } of resultados) {
    if (!lados.every((id) => entreSi.has(id))) continue;
    pares.add([...lados].sort().join());
    anotarResultado(entreSi.get(lados[0]), carreras[0], carreras[1]);
    anotarResultado(entreSi.get(lados[1]), carreras[1], carreras[0]);
  }
  if (pares.size === (empatados.length * (empatados.length - 1)) / 2) {
    const partes = grupos(empatados, (fila) => pct(entreSi.get(fila.equipo_id)));
    if (partes.length > 1) return partes.flatMap((parte) => desempatar(parte, resultados));
  }
  return [...empatados].sort((a, b) => b.dif - a.dif || a.nombre.localeCompare(b.nombre, 'es'));
}

/**
 * Tabla de posiciones: solo juegos `final`. El marcador oficial manda.
 * @param {object[]} juegos
 * @param {Record<string, object>} estadosPorJuego
 * @param {{id: string, nombre: string}[]} equipos los que salen aunque no hayan jugado
 */
export function posiciones(juegos, estadosPorJuego, equipos) {
  const filas = new Map(
    equipos.map(({ id, nombre }) => [id, { equipo_id: id, nombre, ...nueva() }]),
  );
  const resultados = [];
  for (const juego of juegos) {
    const estado = estadosPorJuego[juego.id];
    if (juego.estado !== 'final' || (!estado && juego.oficial_visitante == null)) continue;
    const carreras = marcador(juego, estado);
    const lados = [juego.visitante_id, juego.local_id];
    resultados.push({ lados, carreras });
    lados.forEach((id, lado) => {
      if (filas.has(id)) anotarResultado(filas.get(id), carreras[lado], carreras[1 - lado]);
    });
  }
  const todas = [...filas.values()].map((f) => ({ ...f, dif: f.cf - f.cc, pct: pct(f) }));
  return grupos(todas, (f) => f.pct ?? -1).flatMap((grupo) => desempatar(grupo, resultados));
}

/* ---------- Ranking ---------- */

/** Lo que hace falta para entrar en un promedio con `n` juegos del equipo. */
export const minimoCon = (minimo, n) =>
  minimo === 'AB' ? Math.ceil(TURNOS_POR_JUEGO * n) : Math.max(1, n);

function llega({ grupo, minimo, clave }, jugador, juegosPorEquipo) {
  const numeros = jugador[grupo];
  if (numeros?.[clave] == null) return false;
  if (!minimo) return clave === 'FPCT' || numeros[clave] > 0;
  const pide = minimoCon(minimo, juegosPorEquipo[jugador.equipo_id] ?? 0);
  return minimo === 'AB' ? numeros.AB >= pide : numeros.O >= pide * 3;
}

/**
 * De mejor a peor. Los que se ven iguales en pantalla comparten puesto.
 * @param {ReturnType<typeof acumular>} acumulado
 * @param {object} categoria una de `CATEGORIAS`
 * @returns {{puesto: number, jugador_id: string, equipo_id: string, valor: number, texto: string,
 *   base: string|number|null}[]}
 */
export function ranking({ jugadores, juegosPorEquipo }, categoria) {
  const { grupo, clave, menorEsMejor, minimo } = categoria;
  const signo = menorEsMejor ? 1 : -1;
  const filas = jugadores
    .filter((jugador) => llega(categoria, jugador, juegosPorEquipo))
    .map(({ jugador_id, equipo_id, [grupo]: numeros }) => ({
      jugador_id,
      equipo_id,
      valor: numeros[clave],
      texto: textoDe(categoria, numeros[clave]),
      base: minimo ? numeros[minimo] : null,
    }))
    .sort((a, b) => signo * (a.valor - b.valor) || (a.jugador_id > b.jugador_id ? 1 : -1));
  let puesto = 0;
  return filas.map((fila, i) => {
    if (fila.texto !== filas[i - 1]?.texto) puesto = i + 1;
    return { puesto, ...fila };
  });
}

/** Los tres primeros puestos de las categorías que más se miran. */
export const lideres = (acumulado) =>
  DE_LIDERES.map((clave) => {
    const categoria = categoriaDe(clave);
    return { categoria, filas: ranking(acumulado, categoria).slice(0, 3) };
  });
