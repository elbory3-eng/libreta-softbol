import { conPendientes, deJuego } from './cola.js';

/** Peticiones a la vez: con mala señal, pedir una temporada entera de golpe las ahoga todas. */
const A_LA_VEZ = 6;

const sinSenal = (valor) => (error) => {
  if (error.codigo !== 'sin_senal') throw error;
  return valor;
};

/**
 * Las jugadas y alineaciones de los juegos que ya empezaron, con lo que espera en este teléfono.
 * Sin señal, los que nunca se bajaron cuentan en `faltan` y no están en `jugadasPorJuego`.
 */
export async function leerJugadas({ datos, sinc, ligaId, juegos }) {
  const empezados = juegos.filter((j) => j.estado !== 'programado');
  const jugadasPorJuego = {};
  const alineacionesPorJuego = {};
  if (!empezados.length) return { jugadasPorJuego, alineacionesPorJuego, faltan: 0 };
  const alineaciones = await datos
    .listar('alineaciones', { liga_id: ligaId })
    .catch(sinSenal(null));
  if (!alineaciones) return { jugadasPorJuego, alineacionesPorJuego, faltan: empezados.length };
  for (const fila of alineaciones) (alineacionesPorJuego[fila.juego_id] ??= []).push(fila);

  const porLeer = [...empezados];
  async function leerUno() {
    for (let juego = porLeer.shift(); juego; juego = porLeer.shift()) {
      const filas = await datos.jugadasDeJuego(juego.id).catch(sinSenal(null));
      if (filas) jugadasPorJuego[juego.id] = conPendientes(filas, deJuego(sinc, juego.id));
    }
  }
  await Promise.all(Array.from({ length: A_LA_VEZ }, leerUno));
  const faltan = empezados.length - Object.keys(jugadasPorJuego).length;
  return { jugadasPorJuego, alineacionesPorJuego, faltan };
}

/** Todo lo de una temporada: la que se pida, o la actual. */
export async function leerTemporada({ datos, sinc, ligaId, temporadaId = null }) {
  const filtro = { liga_id: ligaId };
  const [temporadas, equipos, jugadores] = await Promise.all([
    datos.listar('temporadas', filtro, ['nombre']),
    datos.listar('equipos', filtro, ['nombre']),
    datos.listar('jugadores', filtro, ['nombre']),
  ]);
  const temporada =
    temporadas.find((t) => t.id === temporadaId) ??
    temporadas.find((t) => t.actual) ??
    temporadas[0] ??
    null;
  const juegos = temporada
    ? await datos.listar('juegos', { temporada_id: temporada.id }, ['fecha', 'hora'])
    : [];
  const leidas = await leerJugadas({ datos, sinc, ligaId, juegos });
  return { temporadas, temporada, equipos, jugadores, juegos, ...leidas };
}
