import { esOfensiva } from '../motor/fusion.js';
import { textoAnulada } from '../motor/narracion.js';
import { el } from '../nucleo/dom.js';
import { campo, casilla, formulario, hoja, selector } from '../pantallas/piezas.js';

const NADIE = ['', 'No lo anoto'];
const unicos = (ids) => [...new Set(ids.filter(Boolean))];

/** Cuántos outs hubo y quién anotó, según lo que dice la jugada. */
function efecto({ tipo, datos }, antes) {
  if (tipo === 'corredor') {
    const anota = datos.desde === 3 && ['SB', 'ADV'].includes(datos.accion);
    return {
      outs: ['CS', 'PO'].includes(datos.accion) ? 1 : 0,
      anotan: anota ? [datos.jugador_id] : [],
    };
  }
  const quien = (desde) => (desde ? antes.bases[desde]?.jugador_id : datos.bateador_id);
  return {
    outs: datos.movs.filter(([, hasta]) => hasta === 0).length,
    anotan: unicos(datos.movs.filter(([, hasta]) => hasta === 4).map(([desde]) => quien(desde))),
  };
}

export const llevaFildeo = (jugada) => ['turno', 'corredor'].includes(jugada.tipo);

/** Detalle opcional: quién hizo el out, de quién fue el error y qué carreras fueron sucias. */
export function hojaFildeo({ mesa, jugada, equipoId }) {
  const { jugadas, juego } = mesa.actual();
  const antes = mesa.antesDe(jugada);
  const lado = 1 - (jugada.media % 2);
  const guardado = jugadas
    .filter((j) => j.tipo === 'fildeo' && !j.anulada && j.datos.jugada_id === jugada.id)
    .sort((a, b) => Number(a.pos) - Number(b.pos))
    .at(-1);
  const previo = guardado?.datos ?? { outs: [], sucias: [] };
  const { outs, anotan } = efecto(jugada, antes);

  const enCampo = unicos([
    antes.lanzador[lado],
    ...antes.alineacion[lado].map((o) => o.jugador_id),
    ...(previo.outs ?? []).flatMap((o) => [o.saca, ...(o.asisten ?? [])]),
    previo.error_de,
  ]);
  const opciones = [NADIE, ...enCampo.map((id) => [id, mesa.nombreDe(id)])];
  const quien = (elegido) => selector(opciones, elegido ?? '');

  const deOut = Array.from({ length: outs }, (_, i) => {
    const antesDeOut = previo.outs?.[i];
    return {
      saca: quien(antesDeOut?.saca),
      asisten: [quien(antesDeOut?.asisten?.[0]), quien(antesDeOut?.asisten?.[1])],
    };
  });
  const error = quien(previo.error_de);
  const sucias = anotan.map((id) => ({
    id,
    ...casilla(mesa.nombreDe(id), Boolean(previo.sucias?.includes(id))),
  }));

  const leer = () => ({
    jugada_id: jugada.id,
    tras_pos: esOfensiva(jugada, juego) ? Number(jugada.pos) : 0,
    outs: deOut
      .filter((o) => o.saca.value)
      .map((o) => ({ saca: o.saca.value, asisten: unicos(o.asisten.map((a) => a.value)) })),
    error_de: error.value || null,
    sucias: sucias.filter((s) => s.control.checked).map((s) => s.id),
  });

  const abierta = hoja('Detalle de la defensa', [
    el('p', { class: 'note', text: textoAnulada(jugada, mesa.nombreDe) }),
    formulario({
      hijos: [
        ...deOut.map((o, i) =>
          el('fieldset', { class: 'dias list' }, [
            el('legend', { text: outs > 1 ? `Out ${i + 1}` : 'Out' }),
            campo('Lo sacó', o.saca),
            campo('Asistió', o.asisten[0]),
            campo('También asistió', o.asisten[1]),
          ]),
        ),
        campo('Error de', error),
        ...(sucias.length
          ? [
              el('fieldset', { class: 'dias list' }, [
                el('legend', { text: 'Carreras sucias (no van a la efectividad)' }),
                ...sucias.map((s) => s.nodo),
              ]),
            ]
          : []),
      ],
      texto: 'Guardar detalle',
      async alEnviar() {
        if (guardado) await mesa.cambiar(guardado.id, { datos: leer() });
        else await mesa.anotarEn(jugada.media, equipoId, { tipo: 'fildeo', datos: leer() });
        abierta.cerrar();
      },
    }),
  ]);
}
