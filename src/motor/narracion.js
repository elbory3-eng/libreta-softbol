import { RESULTADOS } from './resultados.js';

const ordinal = (n) => `${n}ª`;

/** Nombre de un jugador del rival de fuera, o null si no lo es. */
export function nombreExterno(id) {
  const [marca, numero] = String(id).split(':');
  if (marca !== 'externo') return null;
  return numero === 'P' ? 'Lanzador rival' : `Rival ${numero}`;
}

export const nombreMedia = (media) =>
  `${media % 2 ? 'Baja' : 'Alta'} ${ordinal(Math.floor(media / 2) + 1)}`;

const etiqueta = (codigo) => RESULTADOS[codigo]?.etiqueta ?? 'Jugada';
const lista = (ids, nombre) => ids.map(nombre).join(', ');

/** @param {{outs: string[], anotan: string[], errorDe: string|null}} efecto */
export function textoTurno(datos, { outs, anotan, errorDe }, nombre) {
  let texto = `${nombre(datos.bateador_id)}: ${etiqueta(datos.resultado)}`;
  if (errorDe) texto += datos.resultado === 'E' ? ` de ${nombre(errorDe)}` : '';
  if (outs.length) texto += `. Out: ${lista(outs, nombre)}`;
  if (anotan.length) texto += `. Anota${anotan.length > 1 ? 'n' : ''}: ${lista(anotan, nombre)}`;
  if (errorDe && datos.resultado !== 'E') texto += `. Error de ${nombre(errorDe)}`;
  if (datos.impulsadas) texto += ` (${datos.impulsadas} CI)`;
  return texto;
}

/** @param {number} hasta base a la que llegó, 4 si anotó */
export function textoCorredor(datos, hasta, nombre) {
  const quien = nombre(datos.jugador_id);
  if (datos.accion === 'CS') return `${quien}: atrapado robando`;
  if (datos.accion === 'PO') return `${quien}: out en las bases`;
  if (datos.accion === 'SB') {
    return `${quien}: se roba la ${hasta === 4 ? 'goma' : ordinal(hasta)}`;
  }
  return `${quien}: avanza a ${hasta === 4 ? 'home y anota' : ordinal(hasta)}`;
}

export function textoCambio(datos, nombre) {
  if (datos.entra === datos.sale) return `${nombre(datos.entra)} pasa a ${datos.posicion}`;
  return `Cambio: entra ${nombre(datos.entra)} por ${nombre(datos.sale)}`;
}

export const textoLanzador = (datos, nombre) => `Nuevo lanzador: ${nombre(datos.jugador_id)}`;

export const TEXTO_FIN = 'Termina la mitad';

/** Texto corto de una jugada anulada: sale solo de sus datos. */
export function textoAnulada({ tipo, datos }, nombre) {
  const d = datos ?? {};
  if (tipo === 'turno') return `${nombre(d.bateador_id)}: ${etiqueta(d.resultado)}`;
  if (tipo === 'corredor') return textoCorredor(d, Number(d.desde) + 1, nombre);
  if (tipo === 'cambio') return textoCambio(d, nombre);
  if (tipo === 'lanzador') return textoLanzador(d, nombre);
  if (tipo === 'fildeo') return 'Detalle de la defensa';
  return TEXTO_FIN;
}
