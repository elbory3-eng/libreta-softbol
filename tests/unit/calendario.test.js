import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  armarFechas,
  fechaBonita,
  horaYCancha,
  porFecha,
  todosContraTodos,
} from '../../src/nucleo/calendario.js';

it('de noche en Santo Domingo todavía es hoy', () => {
  // Otro proceso, para fijar la zona del aparato sin depender de la de esta PC.
  const modulo = new URL('../../src/nucleo/calendario.js', import.meta.url).href;
  const programa = `
    const { hoyLocal } = await import(${JSON.stringify(modulo)});
    console.log(hoyLocal(new Date('2026-12-24T00:30:00Z')));`;
  const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', programa], {
    env: { ...process.env, TZ: 'America/Santo_Domingo' },
    encoding: 'utf8',
  });
  expect(stderr).toBe('');
  expect(stdout.trim()).toBe('2026-12-23');
});

describe('todos contra todos', () => {
  const equipos = (n) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
  const pareja = (juego) => [...juego].sort().join('-');

  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('una vuelta entre %i equipos', (n) => {
    const rondas = todosContraTodos(equipos(n));
    const parejas = rondas.flat().map(pareja);
    expect(parejas).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(parejas).size).toBe(parejas.length);
    for (const ronda of rondas) expect(new Set(ronda.flat()).size).toBe(ronda.length * 2);
  });

  it('la segunda vuelta cambia quién es local', () => {
    const rondas = todosContraTodos(equipos(4), true);
    const juegos = rondas.flat().map((j) => j.join('-'));
    expect(juegos).toHaveLength(12);
    expect(new Set(juegos).size).toBe(12);
  });
});

describe('fechas', () => {
  const o = { inicio: '2026-12-23', dias: [0, 6], hora: '22:30', minutos: 60, cancha: 'Play' };

  it('una jornada por día de juego, con los partidos seguidos', () => {
    const juegos = armarFechas(todosContraTodos(['a', 'b', 'c', 'd']), o);
    // Del miércoles 23 salta al sábado 26, luego domingo 27 y el sábado siguiente.
    expect(juegos.map((j) => `${j.jornada} ${j.fecha} ${j.hora}`)).toEqual([
      '1 2026-12-26 22:30',
      '1 2026-12-26 23:30',
      '2 2026-12-27 22:30',
      '2 2026-12-27 23:30',
      '3 2027-01-02 22:30',
      '3 2027-01-02 23:30',
    ]);
    expect(juegos[0]).toMatchObject({ visitante_id: 'a', local_id: 'd', cancha: 'Play' });
  });

  it('sin días no se queda dando vueltas', () => {
    expect(armarFechas([[['a', 'b']]], { ...o, dias: [] })).toEqual([]);
  });

  it('agrupa por día y deja al final los que no tienen hora', () => {
    const juego = (id, fecha, hora) => ({ id, fecha, hora });
    const dias = porFecha([
      juego(1, '2027-01-02', '10:00:00'),
      juego(2, '2026-12-27', null),
      juego(3, '2026-12-27', '15:00:00'),
    ]);
    expect(dias.map((d) => [d.fecha, d.juegos.map((j) => j.id)])).toEqual([
      ['2026-12-27', [3, 2]],
      ['2027-01-02', [1]],
    ]);
  });

  it('se leen en español', () => {
    expect(fechaBonita('2026-12-23')).toBe('miércoles 23/12/2026');
    expect(horaYCancha({ hora: '10:00:00', cancha: 'Play' })).toBe('10:00 · Play');
    expect(horaYCancha({ hora: null, cancha: '' })).toBe('Hora por definir');
  });
});
