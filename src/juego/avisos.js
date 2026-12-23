import { textoAnulada } from '../motor/narracion.js';
import { el } from '../nucleo/dom.js';

const AVISOS = {
  base_ocupada: 'La base estaba ocupada y el corredor se quedó atrás.',
  fuera_de_orden: 'Bateó fuera de orden.',
  fuera_de_alineacion: 'No está en la alineación.',
  outs_de_mas: 'Daba más de 3 outs.',
};
const SIN_DEFENSA = 'Su jugada ya no cuenta.';
const NO_CUENTA = {
  datos_invalidos: 'Le faltan datos.',
  ya_esta_en_alineacion: 'Ese jugador ya está en la alineación.',
  media_cerrada: 'La mitad ya había terminado.',
  corredor_no_esta: 'El corredor no estaba en base.',
  juego_terminado: 'El juego ya había terminado.',
  fildeo_sin_jugada: SIN_DEFENSA,
  fildeo_de_otra_media: SIN_DEFENSA,
  fildeo_de_ignorada: SIN_DEFENSA,
};

/** Jugadas que el motor aceptó con reparos o dejó fuera de la cuenta, para revisarlas. */
export function listaAvisos({ estado, jugadas }, { nombreDe, decorar }) {
  const texto = (id) => {
    const jugada = jugadas.find((j) => j.id === id);
    return jugada ? textoAnulada(jugada, nombreDe) : 'Jugada';
  };
  const filas = [
    ...estado.ignoradas.map((i) => [i.jugada_id, `No cuenta. ${NO_CUENTA[i.motivo]}`]),
    ...estado.avisos.map((a) => [a.jugada_id, AVISOS[a.codigo]]),
  ];
  if (!filas.length) return [];
  return [
    el('details', { class: 'card' }, [
      el('summary', { text: `Para revisar (${filas.length})` }),
      el(
        'ul',
        { class: 'relato' },
        filas.map(([id, motivo]) =>
          el('li', { class: 'feed' }, [
            el('span', { class: 'texto' }, [texto(id), el('div', { class: 'note', text: motivo })]),
            ...decorar(id),
          ]),
        ),
      ),
    ]),
  ];
}
