import { marcador } from '../motor/juego.js';
import { nombreMedia } from '../motor/narracion.js';
import { el } from '../nucleo/dom.js';

/** Carreras por entrada, con C H E. */
export function tablaMarcador({ juego, estado, reglas }, nombreDeLado) {
  const cuantas = Math.max(reglas.entradas, estado.entrada);
  const entradas = Array.from({ length: cuantas }, (_, i) => i);
  const total = marcador(juego, estado);
  const fila = (lado) =>
    el('tr', {}, [
      el('th', { scope: 'row', text: nombreDeLado(lado) }),
      ...entradas.map((i) => el('td', { text: estado.linea[lado][i] ?? '' })),
      el('td', { class: 'hl', 'data-total': String(lado), text: total[lado] }),
      el('td', { text: estado.hits[lado] }),
      el('td', { text: estado.errores[lado] }),
    ]);
  const cabeza = (texto, nombre) =>
    el('th', { scope: 'col', text: texto, 'aria-label': nombre ?? null });
  return el('div', { class: 'tablebox', tabindex: '0', role: 'group', 'aria-label': 'Marcador' }, [
    el('table', { class: 'marcador' }, [
      el('thead', {}, [
        el('tr', {}, [
          cabeza('Equipo'),
          ...entradas.map((i) => cabeza(String(i + 1), `Entrada ${i + 1}`)),
          cabeza('C', 'Carreras'),
          cabeza('H', 'Hits'),
          cabeza('E', 'Errores'),
        ]),
      ]),
      el('tbody', {}, [fila(0), fila(1)]),
    ]),
  ]);
}

function circulosDeOut(outs) {
  const nombre = outs === 1 ? '1 out' : `${outs} outs`;
  const nodo = el('div', { class: 'outs', role: 'img', 'aria-label': nombre });
  for (let i = 0; i < 3; i += 1) nodo.append(el('i', { class: i < outs ? 'on' : null }));
  return nodo;
}

const deHoy = (b) => (b?.PA ? ` · ${b.H} de ${b.AB}` : '');

/** Lo que se ve al lado del diamante: mitad, outs, quién batea y quién lanza. */
export function textoDeSituacion(estado, bateador, nombreDe) {
  const lanzador = estado.lanzador[1 - estado.mitad];
  return [
    el('strong', { text: nombreMedia(estado.media) }),
    circulosDeOut(estado.outs),
    el('div', {
      text: bateador
        ? `Al bate: ${nombreDe(bateador)}${deHoy(estado.bateo[bateador])}`
        : 'Falta la alineación',
    }),
    el('div', { class: 'note', text: lanzador ? `Lanzando: ${nombreDe(lanzador)}` : '' }),
  ];
}

/**
 * Relato, de lo último a lo primero, y aparte lo anulado.
 * @param {{estado: object, decorar?: (jugadaId: string) => (Node|null)[]}} o `decorar` agrega algo
 *   al final de un renglón, por ejemplo el botón de corregir.
 */
export function relato({ estado, decorar = () => [] }) {
  const renglon = ({ jugada_id, texto }, clase = 'feed') =>
    el('li', { class: clase, 'data-jugada': jugada_id }, [
      el('span', { class: 'texto', text: texto }),
      ...decorar(jugada_id),
    ]);
  const porMedia = new Map();
  for (const jugada of estado.relato) {
    if (!porMedia.has(jugada.media)) porMedia.set(jugada.media, []);
    porMedia.get(jugada.media).unshift(jugada);
  }
  const mitades = [...porMedia].reverse().flatMap(([media, jugadas]) => [
    el('h3', { text: nombreMedia(media) }),
    el(
      'ul',
      { class: 'relato' },
      jugadas.map((j) => renglon(j)),
    ),
  ]);
  if (!mitades.length) mitades.push(el('p', { class: 'empty', text: 'Todavía no hay jugadas.' }));
  if (!estado.anuladas.length) return mitades;
  const anuladas = estado.anuladas.map((j) =>
    renglon({ ...j, texto: `${nombreMedia(j.media)} · ${j.texto}` }, 'feed anulada'),
  );
  return [
    ...mitades,
    el('h3', { text: 'Anuladas' }),
    el('ul', { class: 'relato', 'aria-label': 'Anuladas' }, anuladas.reverse()),
  ];
}
