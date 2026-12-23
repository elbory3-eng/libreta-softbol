import { describe, expect, it } from 'vitest';
import {
  esSimple,
  impulsadasDe,
  movimientosDe,
  validarMovimientos,
} from '../../src/motor/movimientos.js';

const X = { jugador_id: 'x' };
const VACIAS = [null, null, null, null];

describe('movimientosDe', () => {
  it('jonrón con corredores en primera y tercera: anotan los tres', () => {
    const movs = movimientosDe('HR', [null, X, null, X]);
    expect(movs).toEqual([
      [0, 4],
      [1, 4],
      [3, 4],
    ]);
    expect(impulsadasDe('HR', movs)).toBe(3);
  });

  it('base por bolas con segunda y tercera: nadie viene empujado', () => {
    expect(movimientosDe('BB', [null, null, X, X])).toEqual([
      [0, 1],
      [2, 2],
      [3, 3],
    ]);
  });

  it('base por bolas con las bases llenas empuja una carrera', () => {
    const movs = movimientosDe('BB', [null, X, X, X]);
    expect(movs).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
    expect(impulsadasDe('BB', movs)).toBe(1);
  });

  it('el error y el doble play no dan impulsadas', () => {
    expect(impulsadasDe('E', movimientosDe('E', [null, null, null, X]))).toBe(0);
    expect(impulsadasDe('DP', [[3, 4]])).toBe(0);
  });
});

describe('validarMovimientos', () => {
  it('dos corredores en la misma base', () => {
    const movs = [
      [0, 1],
      [1, 1],
    ];
    expect(validarMovimientos(movs, 0)).toBe('Dos corredores no pueden quedar en la misma base.');
  });

  it('pasar al de adelante', () => {
    const movs = [
      [0, 3],
      [1, 2],
    ];
    expect(validarMovimientos(movs, 0)).toBe('Un corredor no puede pasar al que va delante.');
  });

  it('más de 3 outs', () => {
    const movs = [
      [0, 0],
      [1, 0],
    ];
    expect(validarMovimientos(movs, 2)).toBe('Esa jugada daría más de 3 outs.');
    expect(validarMovimientos(movs, 1)).toBeNull();
  });
});

describe('esSimple', () => {
  it('con bases vacías basta un toque, salvo error, doble play y selección', () => {
    for (const codigo of ['1B', 'HR', 'BB', 'K', 'GO']) expect(esSimple(codigo, VACIAS)).toBe(true);
    for (const codigo of ['E', 'DP', 'FC']) expect(esSimple(codigo, VACIAS)).toBe(false);
    expect(esSimple('1B', [null, X, null, null])).toBe(false);
  });
});
