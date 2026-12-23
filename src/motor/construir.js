import { impulsadasDe, movimientosDe } from './movimientos.js';

/** Siguiente lugar libre de un equipo en una media; las anuladas también ocupan el suyo. */
export function siguientePos(jugadas, equipoId, media) {
  const posiciones = jugadas
    .filter((j) => j.equipo_id === equipoId && j.media === media)
    .map((j) => Number(j.pos));
  return Math.floor(Math.max(0, ...posiciones)) + 1;
}

/** Lugar entre dos jugadas, para agregar una que faltó. */
export const posEntre = (antes, despues) => (Number(antes) + Number(despues)) / 2;

/**
 * Arma la fila de una jugada con el siguiente lugar libre.
 * @param {{juego_id: string, equipo_id: string, media: number, tipo: string, datos: object}} base
 * @param {object[]} jugadas todas las que se conocen, también las anuladas y las de la cola
 */
export function nuevaJugada(
  { juego_id, equipo_id, media, tipo, datos },
  jugadas,
  id = crypto.randomUUID(),
) {
  const pos = siguientePos(jugadas, equipo_id, media);
  return { id, juego_id, equipo_id, media, pos, tipo, datos };
}

/** Jugador al que le toca batear en la mitad que muestra el estado. */
export const bateadorActual = (estado) =>
  estado.alineacion[estado.mitad][estado.turno[estado.mitad]]?.jugador_id ?? null;

/** `datos` de un turno con lo sugerido, más lo que la persona haya cambiado. */
export function turnoDe(estado, codigo, cambios = {}) {
  const movs = cambios.movs ?? movimientosDe(codigo, estado.bases);
  return {
    resultado: codigo,
    bateador_id: cambios.bateador_id ?? bateadorActual(estado),
    movs,
    impulsadas: cambios.impulsadas ?? impulsadasDe(codigo, movs),
  };
}

/** Mitad donde le toca anotar a un lado: primero la que dejó a medias. */
export function mediaDeTrabajo(estado, lado) {
  if (estado.terminado) return null;
  const pendiente = estado.incompletas.find((media) => media % 2 === lado);
  if (pendiente !== undefined) return pendiente;
  return estado.mitad === lado ? estado.media : null;
}
