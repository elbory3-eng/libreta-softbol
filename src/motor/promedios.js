/** Fórmulas del blueprint §5. Sin denominador dan null, que en pantalla sale como «—». */

const entre = (arriba, abajo) => (abajo ? arriba / abajo : null);

/** @param {Record<string, number>} b estadística de bateo */
export function bateo(b) {
  const bases = b['1B'] + 2 * b['2B'] + 3 * b['3B'] + 4 * b.HR;
  const embasado = entre(b.H + b.BB + b.HBP, b.AB + b.BB + b.HBP + b.SF);
  const slugging = entre(bases, b.AB);
  const sinDatos = embasado === null && slugging === null;
  return {
    TB: bases,
    AVG: entre(b.H, b.AB),
    OBP: embasado,
    SLG: slugging,
    OPS: sinDatos ? null : (embasado ?? 0) + (slugging ?? 0),
  };
}

/** @param {number} entradas las de un juego completo de la liga */
export function pitcheo(p, entradas) {
  return {
    IP: `${Math.floor(p.O / 3)}.${p.O % 3}`,
    ERA: entre(p.ER * entradas * 3, p.O),
    WHIP: entre((p.BB + p.H) * 3, p.O),
  };
}

export function fildeo(f) {
  return { FPCT: entre(f.PO + f.A, f.PO + f.A + f.E) };
}

/** Promedio de tres decimales sin el cero, como en las planillas: `.333`. */
export const tresDecimales = (valor) =>
  valor === null ? '—' : valor.toFixed(3).replace(/^0(?=\.)/, '');
export const dosDecimales = (valor) => (valor === null ? '—' : valor.toFixed(2));
