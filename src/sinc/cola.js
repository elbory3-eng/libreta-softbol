import { openDB } from 'idb';

/**
 * Lo que este teléfono guarda en IndexedDB. Una entrada de la cola es
 * `{clave, usuario_id, op: 'insertar', fila}` o `{clave, usuario_id, op: 'cambiar', id, juego_id, cambios}`,
 * más `codigo` si la base la rechazó.
 */
export function abrirLibreta(nombre = 'libreta') {
  return openDB(nombre, 1, {
    upgrade(db) {
      db.createObjectStore('cola', { keyPath: 'clave', autoIncrement: true });
      db.createObjectStore('enviadas', { keyPath: 'id' });
      db.createObjectStore('copias', { keyPath: ['usuario_id', 'clave'] });
    },
  });
}

/** @param {import('idb').IDBPDatabase} db */
export function crearCola(db) {
  return {
    /** Devuelve la entrada con su clave cuando ya está guardada en el disco. */
    async agregar(usuario_id, op) {
      const entrada = { ...op, usuario_id };
      return { ...entrada, clave: await db.add('cola', entrada) };
    },
    async todas(usuario_id) {
      const filas = await db.getAll('cola');
      return filas.filter((entrada) => entrada.usuario_id === usuario_id);
    },
    async existe(clave) {
      return (await db.count('cola', clave)) > 0;
    },
    async guardar(entradas) {
      const tx = db.transaction('cola', 'readwrite');
      await Promise.all([...entradas.map((entrada) => tx.store.put(entrada)), tx.done]);
    },
    async quitar(claves) {
      const tx = db.transaction('cola', 'readwrite');
      await Promise.all([...claves.map((clave) => tx.store.delete(clave)), tx.done]);
    },
    marcarEnviada: (id) => db.put('enviadas', { id }),
    async esDeAqui(id) {
      return (await db.count('enviadas', id)) > 0;
    },
  };
}

/** Lo de un solo juego: la cola puede llevar jugadas de varios. */
export const deJuego = (sinc, juegoId) =>
  sinc.entradas().filter((e) => (e.juego_id ?? e.fila.juego_id) === juegoId);

/**
 * Las filas del servidor como quedarán cuando se envíe la cola. Lo rechazado no cuenta: está en
 * «No se pudo guardar».
 * @param {object[]} filas
 * @param {object[]} cola entradas en orden de llegada
 */
export function conPendientes(filas, cola) {
  const porId = new Map(filas.map((fila) => [fila.id, fila]));
  for (const entrada of cola) {
    if (entrada.codigo) continue;
    if (entrada.op === 'insertar') {
      const { fila } = entrada;
      if (!porId.has(fila.id)) porId.set(fila.id, { anulada: false, ...fila, local: true });
    } else if (porId.has(entrada.id)) {
      porId.set(entrada.id, { ...porId.get(entrada.id), ...entrada.cambios });
    }
  }
  return [...porId.values()];
}

/** Igual, pero con operaciones que ya llegaron al servidor: esas filas ya no son solo de aquí. */
export const conLlegadas = (filas, ops) =>
  conPendientes(filas, ops).map((fila) => ({ ...fila, local: undefined }));
