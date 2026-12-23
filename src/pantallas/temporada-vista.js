import { acumular } from '../motor/temporada.js';
import { el } from '../nucleo/dom.js';
import { leerTemporada } from '../sinc/temporada.js';
import { avatar, campo, selector } from './piezas.js';

/** Lee la temporada y la suma: lo que comparten Liga, Ranking y Stats. */
export async function traerTemporada(ctx, temporadaId) {
  const { liga } = ctx.perfil;
  const vista = await leerTemporada({
    datos: ctx.datos,
    sinc: ctx.sinc,
    ligaId: liga.id,
    temporadaId,
  });
  const { juegos, jugadasPorJuego, alineacionesPorJuego } = vista;
  const acumulado = acumular(juegos, jugadasPorJuego, alineacionesPorJuego, liga);
  const personas = new Map(vista.jugadores.map((j) => [j.id, j]));
  const equipos = new Map(vista.equipos.map((e) => [e.id, e.nombre]));
  return {
    ...vista,
    acumulado,
    persona: (id) => personas.get(id) ?? { nombre: 'Jugador', foto_ruta: null },
    equipo: (id) => equipos.get(id) ?? '—',
  };
}

/** Aviso de que las cuentas están incompletas en este teléfono, o nada. */
export function avisoFaltan({ faltan }) {
  if (!faltan) return null;
  const cuantos = faltan === 1 ? 'Falta 1 juego' : `Faltan ${faltan} juegos`;
  return el('p', {
    class: 'banner',
    role: 'status',
    text: `${cuantos} por bajar a este teléfono. Vuelve con señal para completar las cuentas.`,
  });
}

export function elegirTemporada({ temporadas, temporada }, alElegir) {
  const cual = selector(
    temporadas.map((t) => [t.id, t.actual ? `${t.nombre} (actual)` : t.nombre]),
    temporada.id,
    { id: 'cual-temporada' },
  );
  cual.addEventListener('change', () => alElegir(cual.value));
  return campo('Temporada', cual);
}

export function celdaPersona(ctx, { nombre, foto_ruta }) {
  const traer = foto_ruta ? () => ctx.datos.urlImagen(foto_ruta) : undefined;
  return el('span', { class: 'cell' }, [avatar(nombre, { traer, medida: 24 }), nombre]);
}

/**
 * Tabla con el primer dato como título de su fila.
 * @param {{titulo: string, columnas: (string|Node)[], filas: (string|number|Node)[][],
 *   orden?: {columna: number, sentido: 'ascending'|'descending'}}} o
 */
export function tabla({ titulo, columnas, filas, orden }) {
  const marca = (i) => (orden?.columna === i ? orden.sentido : null);
  const poner = (dato) => (dato instanceof Node ? [dato] : [String(dato)]);
  return el('div', { class: 'tablebox', tabindex: '0', role: 'group', 'aria-label': titulo }, [
    el('table', { 'aria-label': titulo }, [
      el('thead', {}, [
        el(
          'tr',
          {},
          columnas.map((c, i) => el('th', { scope: 'col', 'aria-sort': marca(i) }, poner(c))),
        ),
      ]),
      el(
        'tbody',
        {},
        filas.map(([primero, ...resto]) =>
          el('tr', {}, [
            el('th', { scope: 'row' }, poner(primero)),
            ...resto.map((dato, i) =>
              el('td', { class: orden?.columna === i + 1 ? 'hl' : null }, poner(dato)),
            ),
          ]),
        ),
      ),
    ]),
  ]);
}
