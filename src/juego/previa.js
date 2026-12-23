import { el } from '../nucleo/dom.js';
import { aviso, boton, mensajeDe } from '../pantallas/piezas.js';
import { crearAlineacion, verAlineacion } from './alineacion.js';
import { equipoDe } from './mesa.js';

/** Antes de empezar: cada quien pone la suya y ve la del otro. */
export function crearPrevia({ ctx, mesa }) {
  const nodo = el('section', { 'aria-label': 'Alineaciones' });
  const falla = aviso();
  const editores = new Map();
  let montado = '';
  const empezar = boton('Empezar juego', async () => {
    falla.decir('');
    try {
      await ctx.datos.rpc('iniciar_juego', { p_juego: mesa.actual().juego.id });
      await mesa.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  });
  const ajenas = [el('div'), el('div')];

  return {
    nodo,
    actualizar(t, nombreDe) {
      const { juego, lados } = t;
      // En vivo se puede corregir hasta que haya una jugada; después se usa «Cambio de jugador».
      const abierta =
        juego.estado === 'programado' || (juego.estado === 'en_vivo' && !t.jugadas.length);
      nodo.hidden = !abierta;
      if (!abierta) return;
      const cuales = [juego.visitante_id, juego.local_id, lados.join(), juego.estado].join('|');
      if (cuales !== montado) {
        montado = cuales;
        editores.clear();
        const bloques = [0, 1].flatMap((lado) => {
          if (lado && !juego.local_id) return [];
          let cuerpo = ajenas[lado];
          if (lados.includes(lado)) {
            const editor = crearAlineacion({
              ctx,
              equipoId: equipoDe(juego, lado),
              lado,
              alGuardar: () => mesa.refrescar(),
            });
            editores.set(lado, editor);
            cuerpo = editor.nodo;
          }
          const titulo = `Alineación de ${nombreDe(juego, lado)}`;
          return [
            el('details', { class: 'card', open: true, 'data-lado': lado }, [
              el('summary', { text: titulo }),
              cuerpo,
            ]),
          ];
        });
        nodo.replaceChildren(
          el('div', { class: 'list' }, [
            ...bloques,
            falla.nodo,
            juego.estado === 'programado' && lados.length
              ? el('div', { class: 'row' }, [empezar])
              : null,
          ]),
        );
      }
      for (const [lado, editor] of editores) {
        editor.actualizar(t);
        const titulo = nodo.querySelector(`[data-lado="${lado}"] summary`);
        titulo.textContent = `Alineación de ${nombreDe(juego, lado)}`;
      }
      for (const lado of [0, 1]) {
        if (editores.has(lado) || (lado && !juego.local_id)) continue;
        const { alineacion, lanzador } = t.estado;
        ajenas[lado].replaceChildren(
          verAlineacion(alineacion[lado], lanzador[lado], mesa.nombreDe),
        );
        const titulo = nodo.querySelector(`[data-lado="${lado}"] summary`);
        titulo.textContent = `Alineación de ${nombreDe(juego, lado)}`;
      }
    },
  };
}
