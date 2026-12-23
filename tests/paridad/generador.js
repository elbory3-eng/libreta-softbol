import * as fc from 'fast-check';
import { nuevaJugada } from '../../src/motor/construir.js';
import { viejo } from './motor-viejo.js';

const uno = (azar, lista) => lista[azar(lista.length)];

/** Resultados que tienen sentido en esta situación (con todos los de los dos reglamentos). */
function disponibles(s) {
  const hay = [1, 2, 3].some((b) => s.bases[b]);
  return Object.keys(viejo.RES).filter((r) => {
    if (r === 'FC') return hay;
    if (r === 'DP' || r === 'SH') return hay && s.outs < 2;
    if (r === 'SF') return Boolean(s.bases[3]) && s.outs < 2;
    return true;
  });
}

function movimientosAlAzar(azar, s, resultado) {
  const sugeridos = Object.entries(viejo.defaultMoves(resultado, s.bases)).map(([d, h]) => [+d, h]);
  if (azar(2)) return sugeridos;
  for (let intento = 0; intento < 20; intento += 1) {
    const movs = sugeridos.map(([d, h]) => [
      d,
      uno(azar, [0, h, ...[1, 2, 3, 4].filter((n) => n >= d)]),
    ]);
    if (!viejo.validateMoves(Object.fromEntries(movs), s.outs)) return movs;
  }
  return sugeridos;
}

/** Elige el próximo evento del motor viejo. Solo jugadas válidas: §9.1, «Arnés». */
function evento(azar, s, banca) {
  const suerte = azar(20);
  const enBase = [1, 2, 3].filter((b) => s.bases[b]);
  if (suerte < 3 && enBase.length) {
    const from = uno(azar, enBase);
    const libre = from === 3 || !s.bases[from + 1];
    return { t: 'run', from, k: uno(azar, libre ? ['SB', 'ADV', 'CS', 'PO'] : ['CS', 'PO']) };
  }
  if (suerte === 3) {
    const side = azar(2);
    const libres = banca[side].filter((id) => !s.lineup[side].includes(id));
    return { t: 'sub', side, slot: azar(s.lineup[side].length), pid: uno(azar, libres) };
  }
  if (suerte === 4) return { t: 'pitcher', side: 1 - s.half, pid: uno(azar, banca[1 - s.half]) };
  const r = uno(azar, disponibles(s));
  const mv = movimientosAlAzar(azar, s, r);
  const e = { t: 'pa', r, mv, rbi: viejo.defaultRbi(r, Object.fromEntries(mv)) };
  if (r === 'E' && azar(2)) e.f = uno(azar, s.lineup[1 - s.half]);
  return e;
}

/** Pasa un evento viejo a filas nuevas. `s` es el estado viejo justo antes del evento. */
export function traducir(e, s, juego, filas) {
  const media = (s.inning - 1) * 2 + s.half;
  const equipos = [juego.visitante_id, juego.local_id];
  const agregar = (tipo, lado, datos) => {
    const base = { juego_id: juego.id, equipo_id: equipos[lado], media, tipo, datos };
    const fila = nuevaJugada(base, filas, `f${String(filas.length).padStart(4, '0')}`);
    filas.push(fila);
    return fila;
  };
  const vistas = filas.filter((f) => f.media === media && f.equipo_id === equipos[s.half]);
  const tras_pos = Math.max(0, ...vistas.map((f) => f.pos));
  if (e.t === 'pa') {
    const orden = s.lineup[s.half];
    const turno = agregar('turno', s.half, {
      resultado: e.r,
      bateador_id: orden[s.idx[s.half] % orden.length],
      movs: e.mv,
      impulsadas: e.rbi,
    });
    if (e.f) {
      const datos = { jugada_id: turno.id, tras_pos: turno.pos, outs: [], error_de: e.f };
      agregar('fildeo', 1 - s.half, datos);
    }
  } else if (e.t === 'run') {
    const datos = { accion: e.k, jugador_id: s.bases[e.from].pid, desde: e.from };
    agregar('corredor', s.half, datos);
  } else if (e.t === 'sub') {
    const datos = { puesto: e.slot, sale: s.lineup[e.side][e.slot], entra: e.pid, tras_pos };
    agregar('cambio', e.side, datos);
  } else {
    agregar('lanzador', e.side, { jugador_id: e.pid, tras_pos });
  }
}

/** Entrada de `reproducir` que equivale a un juego viejo. */
export function traducirJuego(g) {
  const juego = {
    id: 'juego',
    visitante_id: g.teams[0],
    local_id: g.teams[1],
    estado: 'en_vivo',
    reglas: {
      modalidad: 'rapido',
      entradas: g.innings,
      nocaut: g.mercy.map((m) => ({ carreras: m.runs, entrada: m.inning })),
    },
  };
  const jugadas = [];
  g.events.forEach((e, i) => {
    traducir(e, viejo.replay({ ...g, events: g.events.slice(0, i) }), juego, jugadas);
  });
  const alineaciones = [0, 1].map((lado) => ({
    lado,
    equipo_id: g.teams[lado],
    orden: g.lineups[lado].map((jugador_id) => ({ jugador_id, posicion: 'BD' })),
    lanzador_inicial: g.pitchers[lado],
  }));
  return { juego, alineaciones, jugadas };
}

/** Juego viejo armado paso a paso con números al azar que fast-check puede reducir. */
export const juegoAlAzar = fc
  .record({
    numeros: fc.array(fc.nat(9999), { minLength: 1, maxLength: 260, size: 'max' }),
    innings: fc.integer({ min: 3, max: 7 }),
    cuantos: fc.integer({ min: 9, max: 10 }),
    conNocaut: fc.boolean(),
  })
  .map(({ numeros, innings, cuantos, conNocaut }) => {
    const nomina = (lado) => Array.from({ length: 14 }, (_, i) => `${lado ? 'L' : 'V'}${i}`);
    const banca = [nomina(0).slice(cuantos), nomina(1).slice(cuantos)];
    const g = {
      teams: ['visitante', 'local'],
      innings,
      mercy: conNocaut ? [{ runs: 7, inning: 2 }] : [],
      lineups: [nomina(0).slice(0, cuantos), nomina(1).slice(0, cuantos)],
      pitchers: ['V0', 'L0'],
      events: [],
    };
    for (const numero of numeros) {
      const s = viejo.replay(g);
      if (s.done) break;
      let resto = numero * 2654435761 + 12345;
      const azar = (n) => {
        resto = (resto * 1103515245 + 12345) % 2147483648;
        return Math.floor(resto / 65536) % n;
      };
      g.events.push(evento(azar, s, banca));
    }
    return g;
  });
