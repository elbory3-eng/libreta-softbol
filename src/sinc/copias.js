import { cumple, ordenadas } from '../datos/contrato.js';
import { conLlegadas } from './cola.js';

const CON_COPIA = [
  'equipos',
  'jugadores',
  'temporadas',
  'juegos',
  'alineaciones',
  'anotadores',
  'perfiles',
];

/**
 * Copias para leer sin señal, separadas por persona.
 * @param {import('idb').IDBPDatabase} db
 */
export function crearCopias(db) {
  /** Lee, cambia y guarda en una sola transacción: varias lecturas a la vez no se pisan. */
  const borradas = new Set();
  async function cambiar(usuario_id, clave, fn) {
    // Una lectura que llega después de «Salir» no puede volver a dejar datos en el teléfono.
    if (borradas.has(usuario_id)) return;
    const tx = db.transaction('copias', 'readwrite');
    const actual = await tx.store.get([usuario_id, clave]);
    const valor = fn(actual?.valor);
    if (valor !== undefined) await tx.store.put({ usuario_id, clave, valor });
    await tx.done;
  }
  return {
    leer: async (usuario_id, clave) => (await db.get('copias', [usuario_id, clave]))?.valor,
    guardar: (usuario_id, clave, valor) => cambiar(usuario_id, clave, () => valor),
    cambiar,
    async borrar(usuario_id) {
      borradas.add(usuario_id);
      await db.delete('copias', IDBKeyRange.bound([usuario_id], [usuario_id, []]));
    },
    /** Deja en la copia del juego una jugada que ya llegó al servidor. */
    anotar(usuario_id, entrada) {
      const juegoId = entrada.juego_id ?? entrada.fila.juego_id;
      return cambiar(
        usuario_id,
        `jugadas:${juegoId}`,
        (copia) => copia && { ...copia, filas: conLlegadas(copia.filas, [entrada]) },
      );
    },
  };
}

const mismoFiltro = (visto, filtros) =>
  Object.entries(visto).every(([columna, valor]) => filtros[columna] === valor);

/**
 * Los mismos métodos de `datos`, pero sin señal responden con la última copia de esa persona.
 * @param {{datos: object, copias: ReturnType<typeof crearCopias>, usuarioId: string,
 *   alSenal?: (hay: boolean) => void}} o
 */
export function conCopias({ datos, copias, usuarioId, alSenal = () => undefined }) {
  /** Primero la red. Solo `sin_senal` cae en la copia; cualquier otro error pasa igual. */
  async function leer(pedir, guardar, deCopia) {
    let valor;
    try {
      valor = await pedir();
    } catch (error) {
      if (error.codigo !== 'sin_senal') throw error;
      alSenal(false);
      const copia = await deCopia();
      if (copia === undefined) throw error;
      return copia;
    }
    alSenal(true);
    await guardar(valor);
    return valor;
  }

  const listarTabla = (tabla, filtros, orden) =>
    leer(
      () => datos.listar(tabla, filtros, orden),
      (recibidas) =>
        copias.cambiar(usuarioId, `tabla:${tabla}`, (copia) => {
          const { filas = [], vistos = [] } = copia ?? {};
          const nuevas = new Set(recibidas.map((fila) => fila.id));
          const quedan = filas.filter((fila) => !cumple(fila, filtros) && !nuevas.has(fila.id));
          const yaVisto = vistos.some((visto) => mismoFiltro(visto, filtros));
          return {
            filas: [...quedan, ...recibidas],
            vistos: yaVisto ? vistos : [...vistos, filtros],
          };
        }),
      async () => {
        const copia = await copias.leer(usuarioId, `tabla:${tabla}`);
        if (!copia) return undefined;
        const filas = copia.filas.filter((fila) => cumple(fila, filtros));
        // Vacío por no haberlo pedido nunca no es lo mismo que vacío de verdad.
        const pedido = copia.vistos.some((visto) => mismoFiltro(visto, filtros));
        return filas.length || pedido ? ordenadas(filas, orden) : undefined;
      },
    );

  return {
    ...datos,
    miPerfil: () =>
      leer(
        () => datos.miPerfil(),
        (perfil) => copias.guardar(usuarioId, 'perfil', perfil),
        () => copias.leer(usuarioId, 'perfil'),
      ),
    listar: (tabla, filtros = {}, orden = []) =>
      CON_COPIA.includes(tabla)
        ? listarTabla(tabla, filtros, orden)
        : datos.listar(tabla, filtros, orden),
    async jugadasDeJuego(juegoId) {
      const clave = `jugadas:${juegoId}`;
      const juegos = await copias.leer(usuarioId, 'tabla:juegos');
      const juego = juegos?.filas.find((fila) => fila.id === juegoId);
      const copia = await copias.leer(usuarioId, clave);
      // Un juego cerrado que no ha cambiado no se vuelve a pedir.
      const vale = copia && juego?.estado === 'final' && copia.actualizado === juego.actualizado;
      if (vale) return copia.filas;
      return leer(
        () => datos.jugadasDeJuego(juegoId),
        (filas) =>
          copias.guardar(usuarioId, clave, { filas, actualizado: juego?.actualizado ?? null }),
        async () => (await copias.leer(usuarioId, clave))?.filas,
      );
    },
  };
}

/** Deja en el teléfono lo que hace falta para abrir la app sin señal. */
export async function precargar(datos, perfil) {
  if (!perfil?.liga) return;
  const filtro = { liga_id: perfil.liga.id };
  const [temporadas] = await Promise.all([
    datos.listar('temporadas', filtro),
    datos.listar('equipos', filtro),
    datos.listar('jugadores', filtro),
  ]);
  const actual = temporadas.find((temporada) => temporada.actual);
  if (actual) await datos.listar('juegos', { temporada_id: actual.id });
}
