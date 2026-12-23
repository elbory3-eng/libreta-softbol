import { describe, expect, it } from 'vitest';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { nuevaJugada, turnoDe } from '../../src/motor/construir.js';
import { reproducir } from '../../src/motor/juego.js';
import {
  CATEGORIAS,
  acumular,
  categoriaDe,
  lideres,
  minimoCon,
  posiciones,
  ranking,
} from '../../src/motor/temporada.js';

const equipo = (nombre) => ({ id: `eq-${nombre}`, nombre });
let numero = 0;

/** Un juego final con el marcador puesto: para posiciones no hace falta más. */
function final(visitante, local, [v, l], extra = {}) {
  numero += 1;
  const juego = {
    id: `j${numero}`,
    estado: 'final',
    visitante_id: `eq-${visitante}`,
    local_id: local && `eq-${local}`,
    oficial_visitante: null,
    oficial_local: null,
    ...extra,
  };
  return { juego, estado: { carreras: [v, l] } };
}
function tabla(equipos, partidos) {
  const estados = Object.fromEntries(partidos.map((p) => [p.juego.id, p.estado]));
  return posiciones(
    partidos.map((p) => p.juego),
    estados,
    equipos.map(equipo),
  );
}
const nombres = (filas) => filas.map((f) => f.nombre);

describe('posiciones', () => {
  it('si dos empatan en PCT va primero el que ganó entre ellos', () => {
    // B tiene mejor diferencia, pero A le ganó.
    const filas = tabla(
      ['B', 'A', 'C'],
      [final('A', 'B', [3, 2]), final('B', 'C', [20, 0]), final('C', 'A', [5, 4])],
    );
    expect(filas.map((f) => f.pct)).toEqual([0.5, 0.5, 0.5]);
    const dos = tabla(
      ['B', 'A', 'C', 'D'],
      [final('A', 'B', [3, 2]), final('B', 'C', [20, 0]), final('D', 'A', [5, 4])],
    );
    expect(nombres(dos)).toEqual(['D', 'A', 'B', 'C']);
  });

  it('en un triángulo sin ganador decide la diferencia de carreras', () => {
    const filas = tabla(
      ['A', 'B', 'C'],
      [final('A', 'B', [3, 2]), final('B', 'C', [20, 0]), final('C', 'A', [5, 4])],
    );
    expect(nombres(filas)).toEqual(['B', 'A', 'C']);
  });

  it('entre tres, el que les ganó a los dos va primero y el resto se resuelve entre ellos', () => {
    const filas = tabla(
      ['A', 'B', 'C', 'X', 'Y'],
      [
        final('C', 'A', [1, 0]),
        final('C', 'B', [1, 0]),
        final('B', 'A', [1, 0]),
        // A, B y C quedan con 2 ganados y 2 perdidos; X, que pierde uno más, no empata.
        final('Y', 'X', [1, 0]),
        final('X', 'C', [9, 0]),
        final('X', 'C', [9, 0]),
        final('B', 'X', [1, 0]),
        final('X', 'B', [9, 0]),
        final('A', 'X', [30, 0]),
        final('A', 'X', [30, 0]),
      ],
    );
    expect(filas.filter((f) => f.pct === 0.5)).toHaveLength(3);
    expect(nombres(filas).filter((n) => !['X', 'Y'].includes(n))).toEqual(['C', 'B', 'A']);
  });

  it('si no todos se enfrentaron, no se usa lo de entre ellos', () => {
    const filas = tabla(
      ['A', 'B', 'C', 'D'],
      [
        final('A', 'B', [1, 0]),
        final('B', 'D', [9, 0]),
        final('D', 'A', [2, 0]),
        final('C', 'D', [3, 0]),
        final('D', 'C', [2, 0]),
      ],
    );
    // A, B y C van con .500; C no ha jugado con A ni con B.
    expect(nombres(filas)).toEqual(['B', 'C', 'A', 'D']);
  });

  it('el empate vale medio y sin juegos no hay NaN', () => {
    const filas = tabla(['A', 'B', 'C'], [final('A', 'B', [4, 4])]);
    expect(filas.map((f) => [f.nombre, f.pct])).toEqual([
      ['A', 0.5],
      ['B', 0.5],
      ['C', null],
    ]);
    expect(tabla(['A'], [])).toMatchObject([{ j: 0, dif: 0, pct: null }]);
  });

  it('el rival de fuera cuenta para el nuestro y no sale en la tabla', () => {
    const filas = tabla(['A'], [final('A', null, [6, 1])]);
    expect(filas).toMatchObject([{ nombre: 'A', g: 1, dif: 5, pct: 1 }]);
    expect(filas).toHaveLength(1);
  });

  it('un juego en vivo no cuenta todavía', () => {
    const vivo = final('A', 'B', [9, 0], { estado: 'en_vivo' });
    expect(tabla(['A', 'B'], [vivo]).every((f) => f.j === 0)).toBe(true);
  });
});

/** Temporada con juegos anotados de verdad: `anotar(poner)` escribe cada uno. */
function temporada(guiones) {
  const { ids, tablas, reglas } = ligaDemo({ estado: 'en_vivo', jugadores: 12 });
  const juegos = [];
  const jugadas = {};
  const alineaciones = {};
  guiones.forEach(({ anotar, ...cambios }, i) => {
    const juego = { ...tablas.juegos[0], id: uuid(5, i + 1), ...cambios };
    const filas = tablas.alineaciones
      .slice(0, juego.local_id ? 2 : 1)
      .map((a) => ({ ...a, juego_id: juego.id, orden: a.orden.slice(0, 10) }));
    const suyas = [];
    const poner = (tipo, datos, media, equipo_id) =>
      suyas.push(
        nuevaJugada(
          { juego_id: juego.id, equipo_id, media, tipo, datos },
          suyas,
          `${i}-${suyas.length}`,
        ),
      );
    const batear = (...codigos) => {
      for (const codigo of codigos) {
        const estado = reproducir({ juego, alineaciones: filas, jugadas: suyas });
        const lado = juego.local_id ? estado.mitad : 0;
        const equipo_id = lado ? juego.local_id : juego.visitante_id;
        poner('turno', turnoDe(estado, codigo), estado.media, equipo_id);
      }
    };
    anotar?.({ batear, poner, ids });
    juegos.push(juego);
    jugadas[juego.id] = suyas;
    alineaciones[juego.id] = filas;
  });
  const acumulado = acumular(juegos, jugadas, alineaciones, { ...reglas });
  return { ids, juegos, jugadas, alineaciones, acumulado, reglas };
}
const de = ({ acumulado }, id) => acumulado.jugadores.find((j) => j.jugador_id === id);

describe('acumulado', () => {
  it('suma los juegos en vivo y finales, y no los programados', () => {
    const t = temporada([
      { estado: 'final', anotar: ({ batear }) => batear('1B') },
      { anotar: ({ batear }) => batear('HR') },
      { estado: 'programado', anotar: ({ batear }) => batear('HR') },
    ]);
    expect(de(t, t.ids.jugadores[0][0]).bateo).toMatchObject({ G: 2, AB: 2, H: 2, HR: 1, AVG: 1 });
    expect(de(t, t.ids.jugadores[1][0]).pitcheo).toMatchObject({ G: 2, H: 2, HR: 1, ERA: null });
    expect(t.acumulado.juegosPorEquipo).toEqual({ [t.ids.equipos[0]]: 2, [t.ids.equipos[1]]: 2 });
  });

  it('el oficial manda en las posiciones y no toca los promedios', () => {
    const anotar = ({ batear }) => batear('HR', 'K');
    const [sin, con] = [
      temporada([{ estado: 'final', anotar }]),
      temporada([{ estado: 'final', oficial_visitante: 0, oficial_local: 7, anotar }]),
    ];
    const tablaDe = (t) =>
      posiciones(
        t.juegos,
        t.acumulado.estados,
        t.ids.equipos.map((id, i) => ({ id, nombre: `Equipo ${i + 1}` })),
      );
    expect(nombres(tablaDe(sin))).toEqual(['Equipo 1', 'Equipo 2']);
    expect(nombres(tablaDe(con))).toEqual(['Equipo 2', 'Equipo 1']);
    expect(tablaDe(con)[0]).toMatchObject({ g: 1, cf: 7, cc: 0 });
    expect(con.acumulado.jugadores).toEqual(sin.acumulado.jugadores);
  });

  it('contra un rival de fuera solo salen los nuestros', () => {
    const t = temporada([
      {
        local_id: null,
        rival_externo: 'Los de Fuera',
        anotar: ({ batear }) => batear('K', 'K', 'K', 'HR'),
      },
    ]);
    expect(t.acumulado.jugadores.every((j) => !j.jugador_id.startsWith('externo:'))).toBe(true);
    expect(de(t, t.ids.jugadores[0][0]).pitcheo).toMatchObject({ H: 1, HR: 1 });
  });

  it('el que entra de la banca cuenta para su equipo', () => {
    const t = temporada([
      {
        anotar({ poner, batear, ids }) {
          const [A] = ids.jugadores;
          poner(
            'cambio',
            { puesto: 0, entra: A[10], sale: A[0], posicion: 'BD' },
            0,
            ids.equipos[0],
          );
          batear('HR');
        },
      },
    ]);
    expect(de(t, t.ids.jugadores[0][10])).toMatchObject({
      equipo_id: t.ids.equipos[0],
      bateo: { HR: 1 },
    });
  });

  it('guarda ganados y perdidos aunque no haya más números suyos', () => {
    const { ids } = ligaDemo({ jugadores: 12 });
    const [gana, pierde] = [ids.jugadores[1][0], ids.jugadores[0][11]];
    const t = temporada([
      { estado: 'final', lanzador_ganador: gana, lanzador_perdedor: pierde },
      { lanzador_ganador: gana },
    ]);
    expect(de(t, gana).pitcheo).toMatchObject({ W: 1, L: 0, G: 2 });
    expect(de(t, pierde).pitcheo).toMatchObject({ W: 0, L: 1, G: 0, ERA: null });
  });

  it('un juego que no se ha bajado no se cuenta ni falla', () => {
    const { ids, juegos, reglas } = temporada([{ estado: 'final' }]);
    const acumulado = acumular(juegos, {}, {}, reglas);
    expect(acumulado).toEqual({ jugadores: [], juegosPorEquipo: {}, estados: {} });
    expect(posiciones(juegos, {}, [{ id: ids.equipos[0], nombre: 'A' }])[0].j).toBe(0);
  });
});

describe('ranking', () => {
  const numeros = (jugador_id, bateo, extra = {}) => ({
    jugador_id,
    equipo_id: 'eq',
    bateo,
    pitcheo: null,
    fildeo: null,
    ...extra,
  });
  const con = (jugadores, juegos = 3) => ({ jugadores, juegosPorEquipo: { eq: juegos } });

  it('el mínimo de turnos sube con los juegos del equipo, hacia arriba', () => {
    expect([1, 2, 3, 4].map((n) => minimoCon('AB', n))).toEqual([2, 3, 5, 6]);
    const filas = ranking(
      con([numeros('a', { AVG: 1, AB: 4 }), numeros('b', { AVG: 0.4, AB: 5 })]),
      categoriaDe('AVG'),
    );
    expect(filas.map((f) => f.jugador_id)).toEqual(['b']);
  });

  it('los iguales comparten puesto y el siguiente salta', () => {
    const filas = ranking(
      con([1, 5, 3, 5, 0].map((HR, i) => numeros(`p${i}`, { HR }))),
      categoriaDe('HR'),
    );
    expect(filas.map((f) => [f.puesto, f.jugador_id])).toEqual([
      [1, 'p1'],
      [1, 'p3'],
      [3, 'p2'],
      [4, 'p0'],
    ]);
  });

  it('en efectividad gana el menor y pide una entrada por juego', () => {
    const lanza = (id, ERA, O) => numeros(id, null, { pitcheo: { ERA, O, IP: '' } });
    const filas = ranking(
      con([lanza('a', 4, 9), lanza('b', 0, 8), lanza('c', 1.5, 30), lanza('d', null, 0)]),
      categoriaDe('ERA'),
    );
    expect(filas.map((f) => [f.jugador_id, f.texto])).toEqual([
      ['c', '1.50'],
      ['a', '4.00'],
    ]);
  });

  it('sin juegos, ninguna categoría da filas', () => {
    const { acumulado } = temporada([]);
    for (const categoria of CATEGORIAS) expect(ranking(acumulado, categoria)).toEqual([]);
    expect(lideres(acumulado).every((l) => l.filas.length === 0)).toBe(true);
  });
});
