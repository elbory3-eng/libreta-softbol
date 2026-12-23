import { conLlegadas, conPendientes, deJuego } from './cola.js';

const AGRUPAR_MS = 250;
const SONDEO_MS = 10000;

/**
 * Sigue un juego: lo que hay en el servidor más lo que espera en la cola de este teléfono.
 *
 * @param {{datos: object, sinc: object, juegoId: string, alCambiar: (vista: object) => void}} o
 *   `datos` va con copias. `alCambiar` recibe `{juego, alineaciones, anotadores, jugadas, error}`;
 *   `juego` es null si no existe, y `error` es el código de la última lectura que falló.
 */
export function abrirJuego({ datos, sinc, juegoId, alCambiar }) {
  let vista = null;
  let error = null;
  let abierto = true;
  let conectado = false;
  let leyendo = null;
  let otraVez = false;
  let reloj = null;
  let sondeo = null;
  let vuelta = 0;
  /** Jugadas que llegaron al servidor, por si una lectura que empezó antes no las trae. */
  let llegadas = [];

  function emitir() {
    if (!abierto || (!vista && !error)) return;
    const jugadas = vista ? conPendientes(vista.jugadas, deJuego(sinc, juegoId)) : [];
    alCambiar({ juego: null, alineaciones: [], anotadores: [], ...vista, jugadas, error });
  }

  async function leer() {
    const desde = ++vuelta;
    try {
      // El juego va antes que sus jugadas: así su `actualizado` nunca es más nuevo que ellas.
      const [juego] = await datos.listar('juegos', { id: juegoId });
      const [alineaciones, anotadores, filas] = await Promise.all([
        datos.listar('alineaciones', { juego_id: juegoId }),
        datos.listar('anotadores', { juego_id: juegoId }),
        datos.jugadasDeJuego(juegoId),
      ]);
      llegadas = llegadas.filter((l) => l.vuelta >= desde);
      const jugadas = conLlegadas(
        filas,
        llegadas.map((l) => l.op),
      );
      vista = { juego: juego ?? null, alineaciones, anotadores, jugadas };
      error = null;
    } catch (fallo) {
      if (!fallo.codigo) console.error(fallo);
      error = fallo.codigo ?? 'desconocido';
    }
    emitir();
  }

  function refrescar() {
    if (leyendo) {
      otraVez = true;
      return leyendo;
    }
    leyendo = (async () => {
      do {
        otraVez = false;
        await leer();
      } while (otraVez && abierto);
      leyendo = null;
    })();
    return leyendo;
  }

  const pronto = () => {
    clearTimeout(reloj);
    reloj = setTimeout(refrescar, AGRUPAR_MS);
  };

  const soltarSinc = sinc.escuchar((op) => {
    const esDeEste = op && (op.juego_id ?? op.fila.juego_id) === juegoId;
    if (esDeEste) {
      llegadas.push({ op, vuelta });
      if (vista) vista = { ...vista, jugadas: conLlegadas(vista.jugadas, [op]) };
      pronto();
    }
    emitir();
  });

  const soltarCanal = datos.escuchar(juegoId, pronto, (situacion) => {
    conectado = situacion === 'conectado';
    clearInterval(sondeo);
    if (!abierto) return;
    if (!conectado) sondeo = setInterval(refrescar, SONDEO_MS);
    refrescar();
  });

  const alVolver = () => {
    if (globalThis.document?.visibilityState !== 'hidden') refrescar();
  };
  globalThis.document?.addEventListener('visibilitychange', alVolver);
  refrescar();

  return {
    refrescar,
    cerrar() {
      abierto = false;
      clearTimeout(reloj);
      clearInterval(sondeo);
      soltarSinc();
      soltarCanal();
      globalThis.document?.removeEventListener('visibilitychange', alVolver);
    },
  };
}
