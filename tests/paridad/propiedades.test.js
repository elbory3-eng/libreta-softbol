import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { reproducir } from '../../src/motor/juego.js';
import { juegoAlAzar, traducirJuego } from './generador.js';

const suma = (lista) => lista.reduce((a, b) => a + b, 0);

/** Las carreras cuadran por cuatro caminos distintos. */
function cuadra(e) {
  for (const lado of [0, 1]) {
    const letra = lado ? 'L' : 'V';
    const rival = lado ? 'V' : 'L';
    const de = (tabla, inicial) =>
      Object.entries(tabla)
        .filter(([id]) => id.startsWith(inicial))
        .map(([, fila]) => fila);
    expect(suma(e.linea[lado].map((n) => n ?? 0))).toBe(e.carreras[lado]);
    expect(suma(de(e.bateo, letra).map((b) => b.R))).toBe(e.carreras[lado]);
    expect(suma(de(e.pitcheo, rival).map((p) => p.R))).toBe(e.carreras[lado]);
    expect(suma(de(e.bateo, letra).map((b) => b.H))).toBe(e.hits[lado]);
    expect(suma(de(e.pitcheo, rival).map((p) => p.H))).toBe(e.hits[lado]);
  }
}

it('las carreras de cada equipo son las de su línea, sus jugadores y los lanzadores rivales', async () => {
  await fc.assert(
    fc.property(juegoAlAzar, (g) => cuadra(reproducir(traducirJuego(g)))),
    { numRuns: 200, seed: 7 },
  );
});

it('el orden de llegada no cambia nada', async () => {
  await fc.assert(
    fc.property(
      juegoAlAzar,
      fc.array(fc.nat(9999), { minLength: 40, maxLength: 40 }),
      (g, numeros) => {
        const entrada = traducirJuego(g);
        const revueltas = [...entrada.jugadas, ...entrada.jugadas]
          .map((fila, i) => [numeros[i % numeros.length] * ((i % 7) + 1), fila])
          .sort((a, b) => a[0] - b[0])
          .map(([, fila]) => fila);
        expect(reproducir({ ...entrada, jugadas: revueltas })).toEqual(reproducir(entrada));
      },
    ),
    { numRuns: 100, seed: 11 },
  );
});

/** Quita, anula, cambia de lugar o estropea jugadas, como tras varias correcciones cruzadas. */
const danos = fc.array(
  fc.record({
    donde: fc.nat(9999),
    que: fc.constantFrom('quitar', 'anular', 'mover', 'media', 'resultado', 'quien'),
    movs: fc.array(fc.tuple(fc.nat(3), fc.nat(4)), { maxLength: 5 }),
    numero: fc.nat(20),
  }),
  { minLength: 1, maxLength: 12 },
);

function estropear(jugadas, lista) {
  let filas = jugadas.map((fila) => ({ ...fila, datos: { ...fila.datos } }));
  for (const { donde, que, movs, numero } of lista) {
    if (!filas.length) break;
    const fila = filas[donde % filas.length];
    if (que === 'quitar') filas = filas.filter((otra) => otra !== fila);
    if (que === 'anular') fila.anulada = true;
    if (que === 'mover') fila.datos.movs = movs;
    // Conserva el lado: la base no deja anotar en la mitad del otro.
    if (que === 'media') fila.media = (fila.media % 2) + 2 * (numero % 8);
    if (que === 'resultado') fila.datos.resultado = ['HR', 'DP', 'E', '1B'][numero % 4];
    if (que === 'quien') fila.datos.bateador_id = `${fila.media % 2 ? 'L' : 'V'}${numero % 14}`;
  }
  return filas;
}

const enBases = (e) => e.bases.filter(Boolean).map((c) => c.jugador_id);

it('con jugadas rotas no hay errores, `NaN` ni gente que desaparece', async () => {
  await fc.assert(
    fc.property(juegoAlAzar, danos, (g, lista) => {
      const entrada = traducirJuego(g);
      const jugadas = estropear(entrada.jugadas, lista);
      const e = reproducir({ ...entrada, jugadas });
      expect(JSON.stringify(e, (_, v) => (Number.isNaN(v) ? 'NaN' : v))).not.toContain('NaN');
      cuadra(e);
      // Con el juego terminado, el tercer out se queda a la vista.
      expect(e.outs).toBeLessThanOrEqual(e.terminado ? 3 : 2);

      // Paso a paso: quien estaba en base sigue en base, anotó, fue out o quedó en base al cerrar.
      const orden = e.relato.map((r) => r.jugada_id);
      const porId = new Map(jugadas.map((fila) => [fila.id, fila]));
      const ofensivas = orden.filter((id) => ['turno', 'corredor'].includes(porId.get(id).tipo));
      const media = porId.get(ofensivas.at(-1))?.media;
      const deEsaMedia = ofensivas.filter((id) => porId.get(id).media === media);
      let antes = null;
      for (let i = 0; i <= deEsaMedia.length; i += 1) {
        const fuera = new Set(deEsaMedia.slice(i));
        const paso = reproducir({
          ...entrada,
          hasta: media,
          jugadas: jugadas.filter((fila) => !fuera.has(fila.id)),
        });
        if (paso.media !== media || paso.terminado) break;
        if (antes) {
          const salieron = enBases(antes).length + (porId.get(deEsaMedia[i - 1]).tipo === 'turno');
          const anotaron = paso.carreras[media % 2] - antes.carreras[media % 2];
          const outs = paso.outs - antes.outs;
          const quedan = enBases(paso).length;
          // Al bateador sin base libre ni movimiento es al único que se le permite no quedar.
          expect(quedan + anotaron + outs).toBeGreaterThanOrEqual(enBases(antes).length);
          expect(quedan + anotaron + outs).toBeLessThanOrEqual(salieron);
        }
        antes = paso;
      }
    }),
    { numRuns: 150, seed: 23 },
  );
});
