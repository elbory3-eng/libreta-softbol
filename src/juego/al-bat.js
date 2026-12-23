import { bateadorActual, turnoDe } from '../motor/construir.js';
import { esSimple } from '../motor/movimientos.js';
import { nombreMedia } from '../motor/narracion.js';
import { RESULTADOS, resultadosPara } from '../motor/resultados.js';
import { el } from '../nucleo/dom.js';
import {
  aviso,
  boton,
  botonSeguro,
  campo,
  formulario,
  hoja,
  mensajeDe,
  reclamar,
  selector,
} from '../pantallas/piezas.js';
import { hojaCambio } from './cambios.js';
import { editorDeTurno } from './editor-turno.js';
import { equipoDe } from './mesa.js';

/** Lo que no puede cambiar entre abrir la hoja y guardarla. */
const huella = ({ media, trabajo }) =>
  JSON.stringify([media, trabajo.outs, trabajo.turno, trabajo.bases.map((c) => c?.jugador_id)]);

const esDeFuera = ({ juego, media }) => !juego.local_id && media % 2 === 1;

/** Panel de quien anota el bateo. Los botones se quedan fijos: solo se apagan o se encienden. */
export function crearAlBat(mesa) {
  const titulo = el('h2');
  const falla = aviso();
  /** Bateador fuera de orden para el próximo turno, y el turno al que se refiere. */
  let elegido = null;

  const bateador = (t) =>
    elegido?.para === huella(t) ? elegido.jugador_id : bateadorActual(t.trabajo);

  const intentar = async (fn) => {
    falla.decir('');
    try {
      await fn();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };

  function hojaTurno(codigo) {
    const abiertoCon = mesa.actual();
    const cuando = huella(abiertoCon);
    const problema = aviso();
    const guardar = el('button', { class: 'btn', type: 'submit', text: 'Guardar' });
    const editor = editorDeTurno({
      situacion: abiertoCon.trabajo,
      codigo,
      bateador_id: bateador(abiertoCon),
      nombreDe: mesa.nombreDe,
      alValidar(mensaje) {
        problema.decir(mensaje);
        guardar.disabled = Boolean(mensaje);
      },
    });
    let enviado = false;
    const onsubmit = async (evento) => {
      evento.preventDefault();
      if (enviado) return;
      enviado = true;
      try {
        let sigue = true;
        await mesa.anotar((t) => {
          sigue = huella(t) === cuando;
          return sigue ? { tipo: 'turno', datos: editor.leer() } : null;
        });
        if (sigue) return abierta.cerrar();
        problema.decir('El juego cambió mientras anotabas. Cierra y vuelve a tocar el resultado.');
      } catch (error) {
        problema.decir(mensajeDe(error));
      }
      enviado = false;
    };
    const abierta = hoja(editor.titulo(), [
      el('form', { class: 'list', onsubmit }, [
        ...editor.nodos,
        problema.nodo,
        el('div', { class: 'row' }, [guardar]),
      ]),
    ]);
  }

  /** Sin corredores, un toque guarda; con corredores se pregunta a dónde llegó cada uno. */
  const tocar = (codigo) =>
    intentar(async () => {
      let preguntar = false;
      await mesa.anotar((t) => {
        const deTurno = resultadosPara(t.reglas.modalidad, t.trabajo.bases, t.trabajo.outs);
        if (!deTurno.find((r) => r.codigo === codigo)?.disponible) return null;
        const quien = bateador(t);
        if (!quien) reclamar('Falta la alineación.');
        preguntar = !esSimple(codigo, t.trabajo.bases);
        if (preguntar) return null;
        return { tipo: 'turno', datos: turnoDe(t.trabajo, codigo, { bateador_id: quien }) };
      });
      if (preguntar) hojaTurno(codigo);
    });

  const botones = Object.entries(RESULTADOS).map(([codigo, { etiqueta }]) => {
    const nodo = el('button', {
      class: 'btn ghost',
      type: 'button',
      text: etiqueta,
      onclick: () => tocar(codigo),
    });
    return { codigo, nodo };
  });

  function hojaBateador() {
    const t = mesa.actual();
    const orden = t.trabajo.alineacion[t.trabajo.mitad];
    const puesto = t.trabajo.turno[t.trabajo.mitad];
    const quien = selector(
      orden.map((o, i) => [o.jugador_id, `${i + 1}. ${mesa.nombreDe(o.jugador_id)}`]),
      bateador(t),
    );
    const sustituir = () => {
      abierta.cerrar();
      hojaCambio({
        mesa,
        equipoId: equipoDe(t.juego, t.media % 2),
        alineacion: orden,
        puesto,
        guardar: (datos) =>
          mesa.anotar((ahora) => ({
            tipo: 'cambio',
            datos: { ...datos, tras_pos: mesa.ultimaPos(ahora.media) },
          })),
      });
    };
    const abierta = hoja('Cambiar bateador', [
      formulario({
        hijos: [
          campo('Batea ahora', quien),
          el('p', { class: 'note', text: 'Después sigue el que va detrás en el orden.' }),
        ],
        texto: 'Usar este bateador',
        alEnviar() {
          elegido = { jugador_id: quien.value, para: huella(mesa.actual()) };
          actualizar(mesa.actual());
          abierta.cerrar();
        },
        extras: esDeFuera(t) ? [] : [boton('Entra uno de la banca', sustituir, 'ghost')],
      }),
    ]);
  }

  const terminar = botonSeguro(
    'Terminar mitad',
    () => intentar(() => mesa.anotar(() => ({ tipo: 'fin_media', datos: {} }))),
    { pregunta: () => '¿Terminar sin 3 outs? Toca otra vez' },
  );

  const nodo = el('section', { class: 'card', 'aria-label': 'Anotar' }, [
    titulo,
    falla.nodo,
    el(
      'div',
      { class: 'quick' },
      botones.map((b) => b.nodo),
    ),
    el('div', { class: 'row pie-juego' }, [
      boton('Cambiar bateador', () => intentar(hojaBateador), 'ghost'),
      terminar,
    ]),
  ]);

  function actualizar(t) {
    nodo.hidden = t.media === null;
    if (nodo.hidden) return;
    const quien = bateador(t);
    const mitad = nombreMedia(t.media);
    titulo.textContent = esDeFuera(t)
      ? `La baja del rival · ${mitad}`
      : `${mitad} · Batea ${quien ? mesa.nombreDe(quien) : '—'}`;
    const lista = resultadosPara(t.reglas.modalidad, t.trabajo.bases, t.trabajo.outs);
    for (const b of botones) {
      const opcion = lista.find((r) => r.codigo === b.codigo);
      b.nodo.hidden = !opcion;
      b.nodo.disabled = !opcion?.disponible;
    }
  }

  return { nodo, actualizar, bateador };
}
