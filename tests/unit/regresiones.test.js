import { describe, expect, it } from 'vitest';
import { ligaDemo } from '../apoyo/liga-demo.js';
import { nuevaJugada, turnoDe } from '../../src/motor/construir.js';
import { reproducir } from '../../src/motor/juego.js';
import { pitcheo } from '../../src/motor/promedios.js';

/** Fallos 1 a 4 de la app vieja (blueprint §9): cada uno queda clavado aquí. */
function juegoNuevo() {
  const { ids, tablas } = ligaDemo({ estado: 'en_vivo', modalidad: 'rapido' });
  const juego = tablas.juegos[0];
  const jugadas = [];
  const ver = () => reproducir({ juego, alineaciones: tablas.alineaciones, jugadas });
  const agregar = (tipo, datos, lado = ver().mitad, media = ver().media) =>
    jugadas.push(
      nuevaJugada(
        { juego_id: juego.id, equipo_id: ids.equipos[lado], media, tipo, datos },
        jugadas,
        `j${jugadas.length + 1}`,
      ),
    );
  const batear = (codigo, cambios) => agregar('turno', turnoDe(ver(), codigo, cambios));
  return { ver, agregar, batear, visitantes: ids.jugadores[0], locales: ids.jugadores[1] };
}

describe('fallos de la app vieja', () => {
  it('1: la impulsada es del bateador del turno, no del siguiente', () => {
    const { ver, batear, visitantes } = juegoNuevo();
    batear('3B');
    batear('1B');
    const { bateo } = ver();
    expect(bateo[visitantes[1]].RBI).toBe(1);
    expect(bateo[visitantes[2]].RBI).toBe(0);
    expect(bateo[visitantes[0]].R).toBe(1);
  });

  it('2: el robo es del corredor y no de quien está al bate', () => {
    const { ver, agregar, batear, visitantes } = juegoNuevo();
    batear('1B');
    agregar('corredor', { accion: 'SB', jugador_id: visitantes[0], desde: 1 });
    const { bateo } = ver();
    expect(bateo[visitantes[0]].SB).toBe(1);
    expect(bateo[visitantes[1]].SB).toBe(0);
  });

  it('3: el tercer out se le cuenta al lanzador que estaba en la lomita', () => {
    const { ver, agregar, batear, locales } = juegoNuevo();
    batear('K');
    batear('GO');
    agregar('lanzador', { jugador_id: locales[5], tras_pos: 2 }, 1);
    batear('FO');
    const estado = ver();
    expect(estado.media).toBe(1);
    expect(estado.pitcheo[locales[0]].O).toBe(2);
    expect(estado.pitcheo[locales[5]].O).toBe(1);
  });

  it('4: el jonrón suma la carrera del bateador', () => {
    const { ver, batear, visitantes } = juegoNuevo();
    batear('HR');
    const { carreras, linea, bateo } = ver();
    expect(carreras).toEqual([1, 0]);
    expect(linea[0]).toEqual([1]);
    expect(bateo[visitantes[0]]).toMatchObject({ HR: 1, R: 1, RBI: 1 });
  });
});

it('el WHIP no cuenta los golpeados', () => {
  const { ver, batear, locales } = juegoNuevo();
  batear('HBP');
  batear('BB');
  batear('1B');
  for (let i = 0; i < 3; i += 1) batear('K');
  expect(pitcheo(ver().pitcheo[locales[0]], 7)).toMatchObject({ IP: '1.0', WHIP: 2 });
});
