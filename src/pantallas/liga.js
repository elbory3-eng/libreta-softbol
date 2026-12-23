import { el } from '../nucleo/dom.js';

/** @param {HTMLElement} raiz */
export function pintar(raiz) {
  raiz.append(
    el('h2', { text: 'Liga' }),
    el('p', { class: 'empty', text: 'Aquí saldrán los juegos y las posiciones.' }),
  );
}
