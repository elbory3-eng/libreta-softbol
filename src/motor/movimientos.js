import { basesOcupadas } from './resultados.js';

const HIT = { '1B': 1, '2B': 2, '3B': 3, HR: 4 };

/**
 * Movimientos sugeridos: `[desde, hasta]`, con desde 0 (bateador) a 3 y hasta 0 (out) a 4 (anota).
 * @param {string} codigo
 * @param {(object|null)[]} bases
 * @returns {[number, number][]}
 */
export function movimientosDe(codigo, bases) {
  const ocupadas = basesOcupadas(bases);
  const hasta = {};
  const avanzan = (cuantas) => {
    for (const base of ocupadas) hasta[base] = Math.min(4, base + cuantas);
  };
  const outElPrimero = () => {
    if (ocupadas.length) hasta[ocupadas[0]] = 0;
  };
  hasta[0] = 0;
  if (HIT[codigo]) {
    hasta[0] = HIT[codigo];
    avanzan(HIT[codigo]);
  } else if (codigo === 'BB' || codigo === 'HBP') {
    hasta[0] = 1;
    // Solo avanza el corredor que viene empujado desde atrás.
    for (let base = 1; base <= 3 && bases[base]; base += 1) hasta[base] = base + 1;
  } else if (codigo === 'E') {
    hasta[0] = 1;
    avanzan(1);
  } else if (codigo === 'FC') {
    hasta[0] = 1;
    outElPrimero();
  } else if (codigo === 'DP') {
    outElPrimero();
  } else if (codigo === 'SF') {
    if (bases[3]) hasta[3] = 4;
  } else if (codigo === 'SH') {
    avanzan(1);
  }
  return [0, ...ocupadas].map((desde) => [desde, hasta[desde] ?? desde]);
}

/** Carreras impulsadas sugeridas: ninguna en error ni en doble play. */
export function impulsadasDe(codigo, movs) {
  if (codigo === 'E' || codigo === 'DP') return 0;
  return movs.filter(([, hasta]) => hasta === 4).length;
}

/**
 * @param {[number, number][]} movs
 * @param {number} outs los que había antes de la jugada
 * @returns {string|null} mensaje para la gente, o null si todo está bien
 */
export function validarMovimientos(movs, outs) {
  const vivos = movs.filter(([, hasta]) => hasta > 0).sort((a, b) => a[0] - b[0]);
  const destinos = vivos.map(([, hasta]) => hasta).filter((hasta) => hasta < 4);
  if (new Set(destinos).size < destinos.length) {
    return 'Dos corredores no pueden quedar en la misma base.';
  }
  if (vivos.some(([, hasta], i) => i > 0 && vivos[i - 1][1] > hasta)) {
    return 'Un corredor no puede pasar al que va delante.';
  }
  const nuevos = movs.filter(([, hasta]) => hasta === 0).length;
  if (outs + nuevos > 3) return 'Esa jugada daría más de 3 outs.';
  return null;
}

/** Se guarda con un solo toque: sin corredores no hay nada que preguntar. */
export function esSimple(codigo, bases) {
  return basesOcupadas(bases).length === 0 && !['E', 'DP', 'FC'].includes(codigo);
}
