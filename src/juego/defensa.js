import { nombreMedia } from '../motor/narracion.js';
import { el } from '../nucleo/dom.js';
import { boton, campo, formulario, hoja, reclamar, selector } from '../pantallas/piezas.js';
import { conNumero, hojaCambio } from './cambios.js';
import { hojaFildeo, llevaFildeo } from './fildeo.js';
import { equipoDe } from './mesa.js';

/** Lado de esta persona que está a la defensa ahora, o null. */
function ladoALaDefensa({ juego, estado, trabajo, lados }) {
  const lado = 1 - (trabajo ?? estado).mitad;
  // El rival de fuera no tiene plantel: su defensa no se anota.
  if (lado === 1 && !juego.local_id) return null;
  return lados.includes(lado) ? lado : null;
}

/** Panel de quien está en el campo. No hay botón de out: los outs salen del bateo. */
export function crearDefensa(mesa) {
  const quien = el('p');

  /** Lo que hace falta para guardar algo de mi defensa en este momento. */
  function puesto() {
    const t = mesa.actual();
    const lado = ladoALaDefensa(t);
    const visto = t.trabajo ?? t.estado;
    return { t, lado, visto, media: visto.media, equipoId: equipoDe(t.juego, lado) };
  }
  const guardar = ({ media, equipoId }, tipo, datos) =>
    mesa.anotarEn(media, equipoId, { tipo, datos: { ...datos, tras_pos: mesa.ultimaPos(media) } });

  function hojaLanzador() {
    const aqui = puesto();
    const { t, visto, lado, equipoId } = aqui;
    const opciones = t.jugadores
      .filter((j) => j.equipo_id === equipoId && j.activo && j.id !== visto.lanzador[lado])
      .map((j) => [j.id, conNumero(j)]);
    const nuevo = selector([['', 'Elige uno'], ...opciones], '');
    const abierta = hoja('Cambiar lanzador', [
      formulario({
        hijos: [campo('Lanza ahora', nuevo)],
        texto: 'Guardar lanzador',
        async alEnviar() {
          if (!nuevo.value) reclamar('Elige el nuevo lanzador.');
          await guardar(aqui, 'lanzador', { jugador_id: nuevo.value });
          abierta.cerrar();
        },
      }),
    ]);
  }

  function hojaJugador() {
    const aqui = puesto();
    hojaCambio({
      mesa,
      equipoId: aqui.equipoId,
      alineacion: aqui.visto.alineacion[aqui.lado],
      guardar: (datos) => guardar(aqui, 'cambio', datos),
    });
  }

  function ultimaJugada({ jugadas }, media) {
    return jugadas
      .filter((j) => j.media === media && !j.anulada && llevaFildeo(j))
      .sort((a, b) => Number(a.pos) - Number(b.pos))
      .at(-1);
  }
  const detalle = boton(
    'Detalle de la última jugada',
    () => {
      const { t, media, equipoId } = puesto();
      const jugada = ultimaJugada(t, media);
      if (jugada) hojaFildeo({ mesa, jugada, equipoId });
    },
    'ghost',
  );

  const nodo = el('section', { class: 'card list', 'aria-label': 'Defensa' }, [
    el('h2', { text: 'Defensa' }),
    quien,
    el('div', { class: 'row' }, [
      boton('Cambiar lanzador', hojaLanzador, 'ghost'),
      boton('Cambio de jugador', hojaJugador, 'ghost'),
      detalle,
    ]),
  ]);

  return {
    nodo,
    actualizar(t) {
      const lado = t.juego.estado === 'en_vivo' && !t.estado.terminado ? ladoALaDefensa(t) : null;
      nodo.hidden = lado === null;
      if (nodo.hidden) return;
      const visto = t.trabajo ?? t.estado;
      const lanzador = visto.lanzador[lado];
      quien.textContent = `${nombreMedia(visto.media)} · Lanza ${lanzador ? mesa.nombreDe(lanzador) : '—'}`;
      detalle.hidden = !ultimaJugada(t, visto.media);
    },
  };
}
