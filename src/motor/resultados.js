/**
 * Resultados de un turno al bate. Códigos y etiquetas iguales a los de `RES` en
 * referencia/anotador-de-softball.html. `turno: true` cuenta como turno oficial (AB).
 */
export const RESULTADOS = {
  '1B': { etiqueta: 'Sencillo', bases: 1, turno: true },
  '2B': { etiqueta: 'Doble', bases: 2, turno: true },
  '3B': { etiqueta: 'Triple', bases: 3, turno: true },
  HR: { etiqueta: 'Jonrón', bases: 4, turno: true },
  BB: { etiqueta: 'Base por bolas', bases: 0, turno: false },
  HBP: { etiqueta: 'Golpeado', bases: 0, turno: false },
  E: { etiqueta: 'Embasado por error', bases: 0, turno: true },
  FC: { etiqueta: 'Selección', bases: 0, turno: true },
  K: { etiqueta: 'Ponche', bases: 0, turno: true },
  GO: { etiqueta: 'Rola de out', bases: 0, turno: true },
  FO: { etiqueta: 'Elevado de out', bases: 0, turno: true },
  LO: { etiqueta: 'Línea de out', bases: 0, turno: true },
  DP: { etiqueta: 'Doble play', bases: 0, turno: true },
  SF: { etiqueta: 'Fly de sacrificio', bases: 0, turno: false },
  SH: { etiqueta: 'Toque de sacrificio', bases: 0, turno: false },
};

/** Nombre de cada destino de un corredor. */
export const BASES = { 0: 'Out', 1: '1ª', 2: '2ª', 3: '3ª', 4: 'Anota' };

const NO_EN_LENTO = ['SH', 'HBP'];

export const basesOcupadas = (bases) => [1, 2, 3].filter((base) => bases[base]);

function disponible(codigo, bases, outs) {
  const hayCorredores = basesOcupadas(bases).length > 0;
  if (codigo === 'FC') return hayCorredores;
  if (codigo === 'DP') return hayCorredores && outs < 2;
  if (codigo === 'SF') return Boolean(bases[3]) && outs < 2;
  if (codigo === 'SH') return hayCorredores && outs < 2;
  return true;
}

/**
 * Botones que se ofrecen en esta situación.
 * @param {'lento'|'rapido'} modalidad
 * @param {(object|null)[]} bases ocupantes en los puestos 1, 2 y 3
 * @param {number} outs
 */
export function resultadosPara(modalidad, bases, outs) {
  return Object.entries(RESULTADOS)
    .filter(([codigo]) => modalidad !== 'lento' || !NO_EN_LENTO.includes(codigo))
    .map(([codigo, { etiqueta }]) => ({
      codigo,
      etiqueta,
      disponible: disponible(codigo, bases, outs),
    }));
}
