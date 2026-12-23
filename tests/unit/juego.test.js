import { describe, expect, it } from 'vitest';
import { ligaDemo } from '../apoyo/liga-demo.js';
import {
  mediaDeTrabajo,
  nuevaJugada,
  posEntre,
  siguientePos,
  turnoDe,
} from '../../src/motor/construir.js';
import { marcador, reproducir } from '../../src/motor/juego.js';

/** Un juego de mentira que se anota jugada por jugada, con ids `j1`, `j2`… */
function partido({ externo = false, entradas = 7, modalidad = 'lento', nocaut = [] } = {}) {
  const { ids, tablas, reglas } = ligaDemo({ jugadores: 12, modalidad, estado: 'en_vivo' });
  const juego = { ...tablas.juegos[0], reglas: { ...reglas, entradas, nocaut } };
  if (externo) Object.assign(juego, { local_id: null, rival_externo: 'Los de Fuera' });
  // Los dos últimos jugadores de cada equipo quedan en la banca.
  const alineaciones = tablas.alineaciones
    .slice(0, externo ? 1 : 2)
    .map((a) => ({ ...a, orden: a.orden.slice(0, 10) }));
  const p = {
    juego,
    alineaciones,
    jugadas: [],
    J: ids.jugadores,
    ver: (extra = {}) => reproducir({ juego, alineaciones, jugadas: p.jugadas, ...extra }),
    poner(tipo, datos, { media = p.ver().media, lado, pos } = {}) {
      const quien = lado ?? (externo ? 0 : media % 2);
      const equipo_id = quien ? juego.local_id : juego.visitante_id;
      const fila = nuevaJugada(
        { juego_id: juego.id, equipo_id, media, tipo, datos },
        p.jugadas,
        `j${p.jugadas.length + 1}`,
      );
      if (pos) fila.pos = pos;
      p.jugadas.push(fila);
      return fila;
    },
    batear(codigo, cambios, donde) {
      return p.poner('turno', turnoDe(p.ver(), codigo, cambios), donde);
    },
    outs(cuantos, donde) {
      for (let i = 0; i < cuantos; i += 1) p.batear('K', undefined, donde);
    },
  };
  return p;
}

const quienes = (estado) => estado.bases.map((c) => c?.jugador_id ?? null);
const motivos = (estado) => estado.ignoradas.map((i) => [i.jugada_id, i.motivo]);
const avisos = (estado) => estado.avisos.map((a) => [a.jugada_id, a.codigo]);

describe('orden de llegada', () => {
  it('desordenadas o repetidas dan el mismo estado', () => {
    const p = partido();
    p.batear('1B');
    p.batear('2B');
    p.poner('lanzador', { jugador_id: p.J[1][3], tras_pos: 2 }, { media: 0, lado: 1 });
    p.batear('HR');
    p.outs(3);
    p.batear('BB');
    const esperado = p.ver();
    const revueltas = [...p.jugadas].reverse();
    expect(p.ver({ jugadas: revueltas })).toEqual(esperado);
    expect(p.ver({ jugadas: [...revueltas, ...p.jugadas] })).toEqual(esperado);
  });

  it('entre la copia del servidor y la de la cola vale la del servidor', () => {
    const p = partido();
    const fila = p.batear('1B');
    const cola = {
      ...fila,
      local: true,
      datos: { ...fila.datos, resultado: 'HR', movs: [[0, 4]] },
    };
    for (const jugadas of [
      [fila, cola],
      [cola, fila],
    ]) {
      expect(p.ver({ jugadas }).carreras).toEqual([0, 0]);
    }
  });

  it('dos copias locales distintas del mismo id dan siempre lo mismo', () => {
    const p = partido();
    const a = { ...p.batear('1B'), local: true };
    const b = { ...a, anulada: true };
    expect(p.ver({ jugadas: [a, b] })).toEqual(p.ver({ jugadas: [b, a] }));
  });

  it('acepta `pos` como texto, que es como la da PGlite', () => {
    const p = partido();
    for (let i = 0; i < 11; i += 1) p.batear('1B');
    const texto = p.jugadas.map((fila) => ({ ...fila, pos: String(fila.pos) }));
    expect(p.ver({ jugadas: texto })).toEqual(p.ver());
  });
});

describe('lanzadores', () => {
  it('al nuevo se le cargan solo los bateadores que vienen después de su tras_pos', () => {
    const p = partido();
    p.batear('1B');
    p.batear('BB');
    p.batear('HR');
    p.poner('lanzador', { jugador_id: p.J[1][3], tras_pos: 1 }, { media: 0, lado: 1 });
    const { pitcheo } = p.ver();
    // El que embasó al primero carga con su carrera aunque la impulsen contra otro.
    expect(pitcheo[p.J[1][0]]).toMatchObject({ BF: 1, H: 1, R: 1, ER: 1 });
    expect(pitcheo[p.J[1][3]]).toMatchObject({ BF: 2, BB: 1, HR: 1, R: 2, ER: 2 });
  });

  it('se aplica aunque se anote después del tercer out', () => {
    const p = partido();
    p.outs(3);
    p.poner('lanzador', { jugador_id: p.J[1][3], tras_pos: 3 }, { media: 0, lado: 1 });
    p.outs(3);
    p.batear('1B');
    const estado = p.ver();
    expect(estado.lanzador[1]).toBe(p.J[1][3]);
    expect(estado.pitcheo[p.J[1][0]].O).toBe(3);
    expect(estado.pitcheo[p.J[1][3]]).toMatchObject({ BF: 1, H: 1 });
  });
});

describe('mitades incompletas', () => {
  it('una mitad sin jugadas también falta, y no hay final automático', () => {
    const p = partido({ entradas: 3 });
    p.outs(3); // alta 1
    p.outs(3); // baja 1
    // La alta 2 entera no ha llegado; el local sigue, y gana en la baja de la 3ª.
    p.outs(3, { media: 3 });
    p.outs(3); // alta 3
    p.batear('HR');
    const estado = p.ver();
    expect(estado.incompletas).toEqual([2]);
    expect(estado.carreras).toEqual([0, 1]);
    expect(estado).toMatchObject({ media: 5, entrada: 3, mitad: 1, terminado: false });
    expect(mediaDeTrabajo(estado, 0)).toBe(2);
    expect(mediaDeTrabajo(estado, 1)).toBe(5);
    // Cuando llega lo que faltaba, el juego se decide solo.
    p.outs(3, { media: 2 });
    expect(p.ver()).toMatchObject({ incompletas: [], motivo: 'dejado_en_terreno' });
  });

  it('`hasta` enseña la mitad de trabajo sin lo que vino después', () => {
    const p = partido();
    p.outs(1);
    p.batear('1B', undefined, { media: 1 });
    const estado = p.ver({ hasta: 0 });
    expect(estado).toMatchObject({ media: 0, mitad: 0, outs: 1, incompletas: [] });
    expect(estado.turno).toEqual([1, 0]);
    // Adelantarse a la mitad propia cuando el rival no ha terminado.
    const q = partido();
    q.outs(1);
    expect(q.ver({ hasta: 1 })).toMatchObject({ media: 1, mitad: 1, outs: 0, incompletas: [0] });
  });

  it('`fin_media` cierra con menos de 3 outs; otro igual no hace nada', () => {
    const p = partido();
    p.batear('1B');
    p.poner('fin_media', {});
    p.poner('fin_media', {}, { media: 0 });
    p.batear('K', undefined, { media: 0 });
    const estado = p.ver();
    expect(estado).toMatchObject({ media: 1, dejados: [1, 0], incompletas: [] });
    expect(motivos(estado)).toEqual([['j4', 'media_cerrada']]);
  });
});

describe('final del juego', () => {
  it('el local pasa al frente en la baja de la última: dejado en el terreno', () => {
    const p = partido({ entradas: 3 });
    for (let media = 0; media < 5; media += 1) p.outs(3);
    p.batear('HR');
    p.batear('K', undefined, { media: 5 });
    const estado = p.ver();
    expect(estado).toMatchObject({ terminado: true, motivo: 'dejado_en_terreno', media: 5 });
    expect(motivos(estado)).toEqual([['j17', 'juego_terminado']]);
    expect(mediaDeTrabajo(estado, 1)).toBeNull();
  });

  it('nocaut y final regular', () => {
    const p = partido({ entradas: 3, nocaut: [{ carreras: 2, entrada: 1 }] });
    p.batear('HR');
    p.batear('HR');
    p.outs(3);
    expect(p.ver().terminado).toBe(false);
    p.outs(3);
    expect(p.ver()).toMatchObject({ motivo: 'nocaut', media: 1 });

    const q = partido({ entradas: 3 });
    q.batear('HR');
    for (let media = 0; media < 6; media += 1) q.outs(3);
    expect(q.ver()).toMatchObject({
      motivo: 'regular',
      linea: [
        [1, 0, 0],
        [0, 0, 0],
      ],
    });
  });

  it('un juego cerrado en la base está terminado, y el marcador oficial manda', () => {
    const p = partido();
    p.batear('HR');
    p.juego.estado = 'final';
    const estado = p.ver();
    expect(estado).toMatchObject({ terminado: true, motivo: 'cerrado' });
    expect(marcador(p.juego, estado)).toEqual([1, 0]);
    expect(marcador({ ...p.juego, oficial_visitante: 0, oficial_local: 7 }, estado)).toEqual([
      0, 7,
    ]);
  });
});

describe('bases', () => {
  it('una base ocupada: el que está no se mueve y el otro para antes', () => {
    const p = partido();
    p.batear('1B');
    p.batear('BB'); // 1ª y 2ª
    const a = p.J[0][0];
    const b = p.J[0][1];
    // El de primera quiere llegar a tercera, donde la corrección dejó al de segunda.
    p.batear('K', {
      movs: [
        [0, 0],
        [1, 3],
        [2, 3],
      ],
    });
    const estado = p.ver();
    expect(quienes(estado)).toEqual([null, null, b, a]);
    expect(avisos(estado)).toEqual([['j3', 'base_ocupada']]);
  });

  it('un destino hacia atrás deja al corredor donde estaba', () => {
    const p = partido();
    p.batear('3B');
    p.batear('K', {
      movs: [
        [0, 0],
        [3, 1],
      ],
    });
    const estado = p.ver();
    expect(quienes(estado)[3]).toBe(p.J[0][0]);
    expect(avisos(estado)).toEqual([['j2', 'base_ocupada']]);
  });

  it('un bateador sin base libre no queda en base, pero su turno cuenta', () => {
    const p = partido();
    p.batear('1B');
    p.batear('1B', { movs: [[0, 1]] });
    const estado = p.ver();
    expect(quienes(estado)).toEqual([null, p.J[0][0], null, null]);
    expect(estado.bateo[p.J[0][1]]).toMatchObject({ PA: 1, AB: 1, H: 1 });
    expect(avisos(estado)).toEqual([['j2', 'base_ocupada']]);
    expect(estado.turno[0]).toBe(2);
  });

  it('movimientos repetidos o de una base vacía no hacen nada', () => {
    const p = partido();
    p.batear('1B');
    p.batear('K', {
      movs: [
        [0, 0],
        [1, 2],
        [1, 4],
        [3, 4],
      ],
    });
    expect(quienes(p.ver())[2]).toBe(p.J[0][0]);
    expect(p.ver().carreras).toEqual([0, 0]);
  });

  it('el robo busca al corredor donde esté; si no está, se ignora', () => {
    const p = partido();
    p.batear('2B');
    const quien = p.J[0][0];
    p.poner('corredor', { accion: 'SB', jugador_id: quien, desde: 1 });
    p.poner('corredor', { accion: 'SB', jugador_id: p.J[0][5], desde: 1 });
    const estado = p.ver();
    expect(quienes(estado)[3]).toBe(quien);
    expect(estado.bateo[quien].SB).toBe(1);
    expect(motivos(estado)).toEqual([['j3', 'corredor_no_esta']]);
  });

  it('robar una base ocupada no suma', () => {
    const p = partido();
    p.batear('1B');
    p.batear('1B');
    const quien = p.J[0][1];
    p.poner('corredor', { accion: 'SB', jugador_id: quien, desde: 1 });
    const estado = p.ver();
    expect(quienes(estado)).toEqual([null, quien, p.J[0][0], null]);
    expect(estado.bateo[quien].SB).toBe(0);
    expect(avisos(estado)).toEqual([['j3', 'base_ocupada']]);
  });

  it('atrapado robando y out en base cuentan out', () => {
    const p = partido();
    p.batear('1B');
    p.poner('corredor', { accion: 'CS', jugador_id: p.J[0][0], desde: 1 });
    p.batear('1B');
    p.poner('corredor', { accion: 'PO', jugador_id: p.J[0][1], desde: 1 });
    const estado = p.ver();
    expect(estado.outs).toBe(2);
    expect(estado.bateo[p.J[0][0]].CS).toBe(1);
    expect(estado.pitcheo[p.J[1][0]].O).toBe(2);
  });
});

describe('orden al bate', () => {
  it('batear fuera de orden avisa y sigue desde ese puesto', () => {
    const p = partido();
    p.batear('1B', { bateador_id: p.J[0][3] });
    const estado = p.ver();
    expect(avisos(estado)).toEqual([['j1', 'fuera_de_orden']]);
    expect(estado.turno[0]).toBe(4);
  });

  it('alguien fuera de la alineación avisa y no corre el orden de más', () => {
    const p = partido();
    p.batear('1B', { bateador_id: p.J[0][11] });
    const estado = p.ver();
    expect(avisos(estado)).toEqual([['j1', 'fuera_de_alineacion']]);
    expect(estado.turno[0]).toBe(1);
    expect(estado.bateo[p.J[0][11]]).toMatchObject({ G: 1, H: 1 });
    expect(estado.hits).toEqual([1, 0]);
  });

  it('un cambio entra en el puesto y el que salió conserva lo suyo', () => {
    const p = partido();
    p.batear('1B');
    p.poner('cambio', { puesto: 1, sale: p.J[0][1], entra: p.J[0][10], posicion: 'BD' });
    p.batear('HR');
    const estado = p.ver();
    expect(estado.bateo[p.J[0][10]]).toMatchObject({ G: 1, HR: 1, RBI: 2 });
    expect(estado.alineacion[0][1]).toEqual({ jugador_id: p.J[0][10], posicion: 'BD' });
    p.poner('cambio', { puesto: 2, sale: p.J[0][2], entra: p.J[0][10] });
    expect(motivos(p.ver())).toEqual([['j4', 'ya_esta_en_alineacion']]);
  });
});

describe('defensa', () => {
  const fildeo = (p, jugada_id, resto, donde) =>
    p.poner('fildeo', { jugada_id, tras_pos: 1, ...resto }, { media: 0, lado: 1, ...donde });

  it('outs, asistencias, errores y carreras sucias', () => {
    const p = partido();
    const [, tira, recibe] = p.J[1];
    const rola = p.batear('GO');
    fildeo(p, rola.id, { outs: [{ asisten: [tira], saca: recibe }] });
    const doble = p.batear('2B');
    fildeo(p, doble.id, { error_de: tira });
    const hit = p.batear('1B', {
      movs: [
        [0, 1],
        [2, 4],
      ],
    });
    fildeo(p, hit.id, { sucias: [p.J[0][1]] });
    const estado = p.ver();
    expect(estado.fildeo[tira]).toEqual({ PO: 0, A: 1, E: 1 });
    expect(estado.fildeo[recibe]).toEqual({ PO: 1, A: 0, E: 0 });
    expect(estado.errores).toEqual([0, 1]);
    expect(estado.pitcheo[p.J[1][0]]).toMatchObject({ R: 1, ER: 0 });
  });

  it('un embasado por error suma un solo error aunque se diga de quién', () => {
    const p = partido();
    const error = p.batear('E');
    fildeo(p, error.id, { error_de: p.J[1][4] });
    p.batear('HR');
    const estado = p.ver();
    expect(estado.errores).toEqual([0, 1]);
    expect(estado.fildeo[p.J[1][4]].E).toBe(1);
    expect(estado.pitcheo[p.J[1][0]]).toMatchObject({ R: 2, ER: 1 });
    expect(estado.relato[0].texto).toContain(`Embasado por error de ${p.J[1][4]}`);
  });

  it('si hay varios sobre la misma jugada, vale el último', () => {
    const p = partido();
    const rola = p.batear('GO');
    fildeo(p, rola.id, { outs: [{ asisten: [], saca: p.J[1][1] }] });
    fildeo(p, rola.id, { outs: [{ asisten: [], saca: p.J[1][2] }] });
    const estado = p.ver();
    expect(estado.fildeo[p.J[1][1]]).toBeUndefined();
    expect(estado.fildeo[p.J[1][2]].PO).toBe(1);
    expect(estado.ignoradas).toEqual([]);
  });

  it('los tres motivos para no contarlo', () => {
    const p = partido();
    const vieja = p.batear('1B');
    vieja.anulada = true;
    p.outs(3);
    const sobra = p.batear('K', undefined, { media: 0 });
    const alta = p.jugadas[1];
    fildeo(p, vieja.id, {});
    fildeo(p, alta.id, {}, { media: 1, lado: 0 });
    fildeo(p, sobra.id, {});
    expect(motivos(p.ver())).toEqual([
      ['j6', 'fildeo_sin_jugada'],
      ['j7', 'fildeo_de_otra_media'],
      ['j5', 'media_cerrada'],
      ['j8', 'fildeo_de_ignorada'],
    ]);
  });
});

describe('anular y agregar', () => {
  it('una jugada anulada es como si no estuviera, salvo la lista', () => {
    const p = partido();
    p.batear('1B');
    p.batear('HR');
    p.outs(2);
    const con = p.ver({
      jugadas: p.jugadas.map((j) => (j.id === 'j2' ? { ...j, anulada: true } : j)),
    });
    const sin = p.ver({ jugadas: p.jugadas.filter((j) => j.id !== 'j2') });
    expect({ ...con, anuladas: [] }).toEqual(sin);
    expect(con.anuladas).toEqual([{ jugada_id: 'j2', media: 0, texto: `${p.J[0][1]}: Jonrón` }]);
  });

  it('la que faltó entra entre dos, y la siguiente `pos` cuenta las anuladas', () => {
    const p = partido();
    const a = p.batear('1B');
    const b = p.batear('K');
    b.anulada = true;
    expect(siguientePos(p.jugadas, a.equipo_id, 0)).toBe(3);
    const c = p.batear('GO');
    const medio = p.batear('BB', undefined, { pos: posEntre(b.pos, c.pos) });
    expect(medio.pos).toBe(2.5);
    expect(p.ver().relato.map((r) => r.jugada_id)).toEqual(['j1', 'j4', 'j3']);
    expect(siguientePos(p.jugadas, a.equipo_id, 0)).toBe(4);
  });
});

describe('rival de fuera', () => {
  it('batea con nombres de relleno y el manager anota las dos mitades', () => {
    const p = partido({ externo: true });
    p.outs(3);
    p.batear('1B');
    p.poner('lanzador', { jugador_id: p.J[0][4], tras_pos: 1 });
    p.batear('K');
    const estado = p.ver();
    expect(quienes(estado)[1]).toBe('externo:1');
    expect(estado.alineacion[1]).toHaveLength(10);
    expect(estado.relato[3].texto).toBe('Rival 1: Sencillo');
    expect(estado.pitcheo[p.J[0][0]]).toMatchObject({ BF: 1, H: 1 });
    expect(estado.pitcheo[p.J[0][4]]).toMatchObject({ BF: 1, K: 1 });
    expect(estado.pitcheo['externo:P'].O).toBe(3);
  });
});

it('jugadas mal formadas no tumban el juego', () => {
  const p = partido();
  p.poner('turno', null);
  p.poner('turno', { resultado: 'XX', bateador_id: p.J[0][0] });
  p.poner('turno', { resultado: '1B', bateador_id: p.J[0][0], movs: 'nada', impulsadas: 'x' });
  p.poner('corredor', { accion: 'VOLAR' });
  p.poner('cambio', { puesto: 99, entra: 'x' });
  p.poner('lanzador', {});
  const estado = p.ver();
  expect(motivos(estado).map(([, motivo]) => motivo)).toEqual(Array(5).fill('datos_invalidos'));
  expect(estado.bateo[p.J[0][0]]).toMatchObject({ PA: 1, H: 1, RBI: 0 });
  // Un juego sin alineaciones todavía se puede abrir.
  expect(p.ver({ alineaciones: [], jugadas: [] })).toMatchObject({ media: 0, terminado: false });
});
