import { BASES } from '../motor/resultados.js';
import { el } from '../nucleo/dom.js';
import { aviso, boton, hoja, mensajeDe } from '../pantallas/piezas.js';

const siguiente = (base) => (base === 3 ? 'home' : BASES[base + 1]);

/** Lo que puede hacer un corredor sin que nadie batee. */
function hojaCorredor(mesa, base) {
  const { trabajo, reglas } = mesa.actual();
  const { jugador_id } = trabajo.bases[base];
  const nombre = mesa.nombreDe(jugador_id);
  const falla = aviso();
  const ocupada = Boolean(trabajo.bases[base + 1]);
  const opcion = (accion, texto, atributos = {}) =>
    boton(
      texto,
      async () => {
        try {
          let sigue = true;
          await mesa.anotar((t) => {
            sigue = t.trabajo.bases[base]?.jugador_id === jugador_id;
            return sigue ? { tipo: 'corredor', datos: { accion, jugador_id, desde: base } } : null;
          });
          if (sigue) abierta.cerrar();
          else falla.decir('Ese corredor ya no está en esa base.');
        } catch (error) {
          falla.decir(mensajeDe(error));
        }
      },
      'ghost',
      atributos,
    );
  const quieto = { disabled: ocupada };
  const abierta = hoja(`${nombre}, en ${BASES[base]}`, [
    falla.nodo,
    ocupada
      ? el('p', {
          class: 'note',
          text: `Para avanzar, primero mueve al que está en ${siguiente(base)}.`,
        })
      : null,
    el('div', { class: 'quick' }, [
      opcion('ADV', base === 3 ? 'Anota' : `Avanza a ${siguiente(base)}`, quieto),
      reglas.permite_robos ? opcion('SB', `Se roba ${siguiente(base)}`, quieto) : null,
      reglas.permite_robos ? opcion('CS', 'Atrapado robando') : null,
      opcion('PO', 'Out en la base'),
    ]),
  ]);
}

/**
 * Las tres bases. Los botones son siempre los mismos: si se cambiaran al llegar una respuesta, se
 * perdería el toque que estuviera a medias.
 */
export function crearDiamante(mesa) {
  const botones = [1, 2, 3].map((base) =>
    el('button', { type: 'button', 'data-base': base, onclick: () => hojaCorredor(mesa, base) }),
  );
  const nodo = el('div', { class: 'diamante', role: 'group', 'aria-label': 'Bases' }, botones);
  return {
    nodo,
    /** @param {{bases: (object|null)[], tocable: boolean}} o */
    actualizar({ bases, tocable }) {
      botones.forEach((b, i) => {
        const corredor = bases[i + 1];
        const nombre = corredor && mesa.nombreDe(corredor.jugador_id);
        b.dataset.ocupada = corredor ? 'si' : 'no';
        b.disabled = !corredor || !tocable;
        b.textContent = BASES[i + 1];
        b.setAttribute('aria-label', `${BASES[i + 1]}: ${nombre ?? 'vacía'}`);
      });
    },
  };
}
