import { impulsadasDe, movimientosDe, validarMovimientos } from '../motor/movimientos.js';
import { BASES, RESULTADOS } from '../motor/resultados.js';
import { el } from '../nucleo/dom.js';
import { campo, selector } from '../pantallas/piezas.js';

const IMPULSADAS = ['0', '1', '2', '3', '4'].map((n) => [n, n]);

/**
 * Movimientos e impulsadas de un turno, con lo sugerido ya puesto. Lo usan «Al bate» y «Corregir».
 *
 * @param {{situacion: {bases: (object|null)[], outs: number}, codigo: string, bateador_id: string,
 *   movs?: [number, number][], impulsadas?: number, nombreDe: (id: string) => string,
 *   alValidar: (mensaje: string|null) => void}} o
 */
export function editorDeTurno({ situacion, codigo, bateador_id, nombreDe, alValidar, ...previo }) {
  let resultado = codigo;
  let bateador = bateador_id;
  let movs = previo.movs ?? movimientosDe(codigo, situacion.bases);
  let aMano = previo.impulsadas !== undefined;
  const impulsadas = selector(IMPULSADAS, String(previo.impulsadas ?? impulsadasDe(codigo, movs)));
  impulsadas.addEventListener('change', () => {
    aMano = true;
  });
  const filas = el('div', { class: 'list' });

  function elegir(desde, hasta) {
    movs = movs.map((mov) => (mov[0] === desde ? [desde, hasta] : mov));
    pintar();
  }

  function filaDe([desde, hasta]) {
    const quien = desde ? situacion.bases[desde].jugador_id : bateador;
    const donde = desde ? `en ${BASES[desde]}` : 'al bate';
    const destinos = [0, 1, 2, 3, 4].filter((d) => d === 0 || d >= Math.max(1, desde));
    const id = `mov-${desde}`;
    return el('div', { role: 'group', 'aria-labelledby': id }, [
      el('div', { id, class: 'mini', text: `${nombreDe(quien)}, ${donde}` }),
      el(
        'div',
        { class: 'seg' },
        destinos.map((destino) =>
          el('button', {
            type: 'button',
            id: `mov-${desde}-${destino}`,
            text: BASES[destino],
            'aria-pressed': String(destino === hasta),
            onclick: () => elegir(desde, destino),
          }),
        ),
      ),
    ]);
  }

  function pintar() {
    if (!aMano) impulsadas.value = String(impulsadasDe(resultado, movs));
    const enfocado = filas.contains(document.activeElement) ? document.activeElement.id : '';
    // Arriba el corredor más adelantado, como se dice al cantar la jugada.
    filas.replaceChildren(...[...movs].sort((a, b) => b[0] - a[0]).map(filaDe));
    if (enfocado) document.getElementById(enfocado)?.focus();
    alValidar(validarMovimientos(movs, situacion.outs));
  }
  pintar();

  return {
    nodos: [filas, campo('Carreras impulsadas', impulsadas)],
    titulo: () => RESULTADOS[resultado].etiqueta,
    cambiarResultado(nuevo) {
      resultado = nuevo;
      movs = movimientosDe(nuevo, situacion.bases);
      aMano = false;
      pintar();
    },
    cambiarBateador(nuevo) {
      bateador = nuevo;
      pintar();
    },
    leer: () => ({
      resultado,
      bateador_id: bateador,
      movs,
      impulsadas: Number(impulsadas.value),
    }),
  };
}
