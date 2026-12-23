import { describe, expect, it } from 'vitest';
import { resultadosPara } from '../../src/motor/resultados.js';

const X = { jugador_id: 'x' };
const VACIAS = [null, null, null, null];
const codigos = (lista) => lista.map((r) => r.codigo);
const libres = (...args) => codigos(resultadosPara(...args).filter((r) => r.disponible));

describe('resultadosPara', () => {
  it('en lento no ofrece toque de sacrificio ni golpeado', () => {
    const lento = codigos(resultadosPara('lento', [null, X, X, X], 0));
    expect(lento).not.toContain('SH');
    expect(lento).not.toContain('HBP');
    expect(lento).toHaveLength(13);
    const rapido = codigos(resultadosPara('rapido', [null, X, X, X], 0));
    expect(rapido).toEqual(expect.arrayContaining(['SH', 'HBP']));
  });

  it('sin corredores no hay doble play, selección ni sacrificios', () => {
    const lista = libres('rapido', VACIAS, 0);
    for (const codigo of ['DP', 'FC', 'SF', 'SH']) expect(lista).not.toContain(codigo);
    expect(lista).toContain('1B');
  });

  it('con 2 outs se apagan doble play y sacrificios, pero no la selección', () => {
    const lista = libres('rapido', [null, X, null, X], 2);
    for (const codigo of ['DP', 'SF', 'SH']) expect(lista).not.toContain(codigo);
    expect(lista).toContain('FC');
  });

  it('el fly de sacrificio pide corredor en tercera', () => {
    expect(libres('lento', [null, X, X, null], 1)).not.toContain('SF');
    expect(libres('lento', [null, null, null, X], 1)).toContain('SF');
  });
});
