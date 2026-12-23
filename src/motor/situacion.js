import { esOfensiva } from './fusion.js';
import { reproducir } from './juego.js';

/**
 * El juego justo antes de una jugada: quién estaba en base y con cuántos outs. Sirve para corregirla y
 * para agregar una que faltó.
 * @param {Parameters<typeof reproducir>[0]} entrada
 * @param {{media: number, pos: number|string}} jugada
 */
export function antesDe({ jugadas, ...entrada }, { media, pos }) {
  const lugar = (j) =>
    esOfensiva(j, entrada.juego) ? Number(j.pos) : Number(j.datos?.tras_pos ?? 0) + 1e-9;
  const previas = jugadas.filter(
    (j) => j.media < media || (j.media === media && lugar(j) < Number(pos)),
  );
  return reproducir({ ...entrada, jugadas: previas, hasta: media });
}
