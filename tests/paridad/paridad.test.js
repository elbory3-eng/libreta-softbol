import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { reproducir } from '../../src/motor/juego.js';
import { impulsadasDe, movimientosDe, validarMovimientos } from '../../src/motor/movimientos.js';
import { bateo, pitcheo } from '../../src/motor/promedios.js';
import { RESULTADOS } from '../../src/motor/resultados.js';
import { juegoAlAzar, traducirJuego } from './generador.js';
import { plano, viejo } from './motor-viejo.js';

/*
 * Diferencias a propósito entre los dos motores:
 *  - WHIP: el viejo sumaba los golpeados (se prueba en tests/unit/regresiones.test.js).
 *  - Textos del relato.
 *  - Fildeo: el viejo solo lleva errores, así que solo se comparan los errores.
 *  - Un juego terminado por el manager: ahora es `juegos.estado`, no una jugada.
 */
const MOTIVOS = { walkoff: 'dejado_en_terreno', mercy: 'nocaut', regular: 'regular' };
const soloErrores = (fildeo) =>
  Object.fromEntries(Object.entries(fildeo).map(([id, f]) => [id, { E: f.E }]));

function comparar(g) {
  const s = plano(viejo.replay(g));
  const e = plano(reproducir(traducirJuego(g)));
  expect(e.ignoradas).toEqual([]);
  expect(e.avisos).toEqual([]);
  expect({
    carreras: e.carreras,
    linea: e.linea,
    hits: e.hits,
    errores: e.errores,
    dejados: e.dejados,
    bateo: e.bateo,
    pitcheo: e.pitcheo,
    fildeo: soloErrores(e.fildeo),
    lanzador: e.lanzador,
    alineacion: e.alineacion.map((orden) => orden.map((o) => o.jugador_id)),
    turno: e.turno,
    motivo: e.motivo,
    terminado: e.terminado,
  }).toEqual({
    carreras: s.runs,
    linea: s.line,
    hits: s.hits,
    errores: s.errs,
    dejados: s.lob,
    bateo: s.bat,
    pitcheo: s.pit,
    fildeo: s.fld,
    lanzador: s.pitcher,
    alineacion: s.lineup,
    turno: s.idx.map((n, lado) => n % s.lineup[lado].length),
    motivo: s.overReason ? MOTIVOS[s.overReason] : null,
    terminado: s.done,
  });
  if (!s.done) {
    expect(e).toMatchObject({ entrada: s.inning, mitad: s.half, outs: s.outs });
    expect(e.bases).toEqual(
      s.bases.map((b) => b && { jugador_id: b.pid, responsable: b.resp, sucia: b.ue }),
    );
  }
  for (const [id, b] of Object.entries(e.bateo)) {
    const d = viejo.derive(s.bat[id]);
    expect(bateo(b)).toEqual({ TB: d.TB, AVG: d.avg, OBP: d.obp, SLG: d.slg, OPS: d.ops });
  }
  for (const [id, p] of Object.entries(e.pitcheo)) {
    expect(pitcheo(p, 7).ERA).toEqual(viejo.deriveP(s.pit[id]).era);
  }
  return s;
}

describe('resultados, movimientos y validación', () => {
  const situaciones = Array.from({ length: 8 }, (_, bits) => [
    null,
    ...[1, 2, 4].map((bit) => (bits & bit ? { jugador_id: `r${bit}` } : null)),
  ]);

  it('los mismos códigos y etiquetas', () => {
    expect(Object.entries(RESULTADOS).map(([c, r]) => [c, r.etiqueta, r.bases, r.turno])).toEqual(
      Object.entries(viejo.RES).map(([c, r]) => [c, r.lab, r.hit ?? 0, r.ab === 1]),
    );
  });

  it('los mismos movimientos e impulsadas en todas las situaciones', () => {
    for (const codigo of Object.keys(viejo.RES)) {
      for (const bases of situaciones) {
        const antes = plano(viejo.defaultMoves(codigo, bases));
        const ahora = movimientosDe(codigo, bases);
        expect(Object.fromEntries(ahora), `${codigo} ${JSON.stringify(bases)}`).toEqual(antes);
        expect(impulsadasDe(codigo, ahora)).toBe(viejo.defaultRbi(codigo, antes));
      }
    }
  });

  it('la misma validación para cualquier hoja', async () => {
    const hoja = fc.uniqueArray(fc.tuple(fc.nat(3), fc.nat(4)), { selector: ([d]) => d });
    await fc.assert(
      fc.property(hoja, fc.nat(2), (movs, outs) => {
        expect(validarMovimientos(movs, outs)).toBe(
          viejo.validateMoves(Object.fromEntries(movs), outs),
        );
      }),
      { numRuns: 2000 },
    );
  });
});

describe('juegos completos', () => {
  it('la secuencia de `seed()` da lo mismo', () => {
    const s = comparar(plano(viejo.seed()).games[0]);
    expect(s.log.length).toBeGreaterThan(20);
  });

  it('juegos válidos al azar dan lo mismo', async () => {
    const vistos = { regular: 0, mercy: 0, walkoff: 0, sinTerminar: 0 };
    await fc.assert(
      fc.property(juegoAlAzar, (g) => {
        const s = comparar(g);
        vistos[s.overReason ?? 'sinTerminar'] += 1;
      }),
      { numRuns: 400, seed: 20261223 },
    );
    // El arnés tiene que haber pasado por todas las formas de terminar.
    for (const [forma, veces] of Object.entries(vistos)) {
      expect(veces, forma).toBeGreaterThan(0);
    }
  });
});
