import { el } from '../nucleo/dom.js';
import { POSICIONES } from '../nucleo/posiciones.js';
import { campo, formulario, hoja, reclamar, selector } from '../pantallas/piezas.js';

export const conNumero = ({ numero, nombre }) => (numero ? `#${numero} ${nombre}` : nombre);

/** Activos del equipo que no están en la alineación de ahora. */
export function banca({ jugadores }, equipoId, alineacion) {
  const dentro = new Set(alineacion.map((o) => o.jugador_id));
  return jugadores.filter((j) => j.equipo_id === equipoId && j.activo && !dentro.has(j.id));
}

/**
 * Entra uno de la banca por uno de la alineación, o uno que ya juega cambia de posición.
 * @param {{mesa: object, equipoId: string, alineacion: object[], puesto?: number,
 *   guardar: (datos: object) => Promise<void>}} o
 */
export function hojaCambio({ mesa, equipoId, alineacion, puesto = 0, guardar }) {
  const suplentes = banca(mesa.actual(), equipoId, alineacion);
  const sale = selector(
    alineacion.map((o, i) => [String(i), `${i + 1}. ${mesa.nombreDe(o.jugador_id)}`]),
    String(puesto),
  );
  const entra = selector([
    ['', 'Nadie: solo cambia de posición'],
    ...suplentes.map((j) => [j.id, conNumero(j)]),
  ]);
  if (suplentes.length) entra.value = suplentes[0].id;
  const posicion = selector(POSICIONES, alineacion[puesto].posicion);
  sale.addEventListener('change', () => {
    posicion.value = alineacion[Number(sale.value)].posicion;
  });
  const abierta = hoja('Cambio de jugador', [
    formulario({
      hijos: [
        campo('Sale', sale),
        campo('Entra', entra),
        campo('Posición', posicion),
        suplentes.length
          ? null
          : el('p', { class: 'note', text: 'No queda nadie activo en la banca.' }),
      ].filter(Boolean),
      texto: 'Guardar cambio',
      async alEnviar() {
        const n = Number(sale.value);
        const antes = alineacion[n];
        if (!entra.value && posicion.value === antes.posicion) reclamar('Eso no cambia nada.');
        await guardar({
          puesto: n,
          sale: antes.jugador_id,
          entra: entra.value || antes.jugador_id,
          posicion: posicion.value,
        });
        abierta.cerrar();
      },
    }),
  ]);
}
