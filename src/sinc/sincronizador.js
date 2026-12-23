import { posEntre, siguientePos } from '../motor/construir.js';

const ESPERAS_S = [1, 2, 4, 8, 16, 30];
const OFENSIVAS = ['turno', 'corredor', 'fin_media'];
const reposo = (ms) => new Promise((listo) => setTimeout(listo, ms));

const soloOp = ({ op, fila, id, juego_id, cambios }) =>
  op === 'insertar' ? { op, fila } : { op, id, juego_id, cambios };

/** ¿La fila del servidor ya tiene estos cambios? */
const yaCambiada = (fila, cambios) =>
  Object.entries(cambios).every(([c, v]) => JSON.stringify(fila[c]) === JSON.stringify(v));

/**
 * Envía la cola de una persona, en orden y de una en una. Ninguna jugada se pierde en silencio: o
 * está enviada, o en cola, o en `rechazadas`.
 *
 * @param {{datos: object, cola: object, usuarioId: string, copias?: object,
 *   esperar?: (ms: number) => Promise<void>, alCambiar?: (estado: object) => void}} o
 *   `datos` va sin copias: un rechazo se decide con lo que hay en el servidor.
 */
export function crearSincronizador({
  datos,
  cola,
  usuarioId,
  copias = null,
  esperar = reposo,
  alCambiar = () => undefined,
}) {
  let entradas = [];
  let vaciando = null;
  let detenido = true;
  let sinSenal = false;
  let fallos = 0;
  let turnoDeEspera = 0;
  const oyentes = new Set();

  /** Un cambio sobre una jugada que no se pudo guardar espera a que se decida qué hacer con ella. */
  const trabada = (entrada) =>
    entrada.op === 'cambiar' &&
    entradas.some((otra) => otra.op === 'insertar' && otra.codigo && otra.fila.id === entrada.id);
  const pendientes = () => entradas.filter((entrada) => !entrada.codigo && !trabada(entrada));

  function estado() {
    const cuantas = pendientes().length;
    const rechazadas = entradas
      .filter((entrada) => entrada.codigo)
      .map((entrada) => ({ clave: entrada.clave, op: soloOp(entrada), codigo: entrada.codigo }));
    let situacion = cuantas ? 'pendiente' : 'guardado';
    if (cuantas && sinSenal) situacion = 'sin-senal';
    if (rechazadas.length) situacion = 'rechazadas';
    return { situacion, pendientes: cuantas, rechazadas };
  }

  function avisar(enviada = null) {
    alCambiar(estado());
    for (const fn of oyentes) fn(enviada);
  }

  const reemplazar = async (nuevas) => {
    await cola.guardar(nuevas);
    const porClave = new Map(nuevas.map((entrada) => [entrada.clave, entrada]));
    entradas = entradas.map((entrada) => porClave.get(entrada.clave) ?? entrada);
  };
  const quitar = async (claves) => {
    await cola.quitar(claves);
    entradas = entradas.filter((entrada) => !claves.includes(entrada.clave));
  };

  /** Le da a la jugada el siguiente lugar libre y corre detrás las que esperan en esa mitad. */
  async function recolocar(entrada, delServidor) {
    const { equipo_id, media, juego_id, pos } = entrada.fila;
    const suyas = delServidor.filter((f) => f.equipo_id === equipo_id && f.media === media);
    const mover = (e, nueva) => ({ ...e, recolocar: false, fila: { ...e.fila, pos: nueva } });
    if (!Number.isInteger(pos)) {
      // «Agregar una que faltó»: se queda en el mismo hueco, no al final.
      const mayores = suyas.map((f) => Number(f.pos)).filter((p) => p > pos);
      return reemplazar([mover(entrada, posEntre(pos, Math.min(pos + 1, ...mayores)))]);
    }
    let libre = siguientePos(suyas, equipo_id, media);
    const detras = pendientes().filter(
      (e) =>
        e.op === 'insertar' &&
        e.clave > entrada.clave &&
        e.fila.juego_id === juego_id &&
        e.fila.equipo_id === equipo_id &&
        e.fila.media === media &&
        Number.isInteger(e.fila.pos),
    );
    return reemplazar([entrada, ...detras].map((e) => mover(e, libre++)));
  }

  /** ¿Otro teléfono ya anotó el bateo de esta mitad desde ese lugar? */
  async function hayOtroAnotador({ fila }, delServidor) {
    if (!OFENSIVAS.includes(fila.tipo)) return false;
    const candidatas = delServidor.filter(
      (f) =>
        f.equipo_id === fila.equipo_id &&
        f.media === fila.media &&
        Number(f.pos) >= fila.pos &&
        OFENSIVAS.includes(f.tipo),
    );
    const deAqui = await Promise.all(candidatas.map((f) => cola.esDeAqui(f.id)));
    return deAqui.includes(false);
  }

  /** Decide qué hacer con un rechazo. Devuelve verdadero si en realidad ya estaba guardada. */
  async function resolver(entrada, codigo) {
    const fila = await datos.jugada(entrada.op === 'insertar' ? entrada.fila.id : entrada.id);
    if (fila && (entrada.op === 'insertar' || yaCambiada(fila, entrada.cambios))) return true;
    if (codigo === 'pos_ocupada') {
      const delServidor = await datos.jugadasDeJuego(entrada.fila.juego_id);
      if (!(await hayOtroAnotador(entrada, delServidor))) {
        await recolocar(entrada, delServidor);
        return false;
      }
    }
    await reemplazar([{ ...entrada, codigo }]);
    return false;
  }

  /** Intenta una entrada. Solo lanza si hay que parar y esperar. */
  async function procesar(entrada) {
    if (!(await cola.existe(entrada.clave))) {
      // Otra pestaña de esta persona ya la envió.
      entradas = entradas.filter((otra) => otra.clave !== entrada.clave);
      return;
    }
    if (entrada.recolocar) {
      return recolocar(entrada, await datos.jugadasDeJuego(entrada.fila.juego_id));
    }
    let guardada = true;
    try {
      if (entrada.op === 'insertar') {
        await cola.marcarEnviada(entrada.fila.id);
        await datos.enviarJugada(entrada.fila);
      } else {
        await datos.cambiarJugada(entrada.id, entrada.cambios);
      }
    } catch (error) {
      if (!error.codigo || ['sin_senal', 'desconocido'].includes(error.codigo)) throw error;
      guardada = await resolver(entrada, error.codigo);
    }
    if (!guardada) return avisar();
    await copias?.anotar(usuarioId, soloOp(entrada));
    await quitar([entrada.clave]);
    avisar(soloOp(entrada));
  }

  function programar() {
    const turno = ++turnoDeEspera;
    const segundos = ESPERAS_S[Math.min(fallos, ESPERAS_S.length) - 1];
    esperar(segundos * 1000).then(() => {
      if (turno === turnoDeEspera && !detenido) vaciar();
    });
  }

  async function recorrer() {
    turnoDeEspera += 1;
    try {
      for (let sigue = pendientes()[0]; sigue && !detenido; sigue = pendientes()[0]) {
        await procesar(sigue);
        fallos = 0;
        sinSenal = false;
      }
    } catch (error) {
      if (!error.codigo) console.error(error);
      fallos += 1;
      sinSenal = error.codigo === 'sin_senal';
      if (!detenido) programar();
    }
  }

  /** Un solo recorrido a la vez; quien llame mientras tanto espera el mismo. */
  function vaciar() {
    vaciando ??= recorrer().finally(() => {
      vaciando = null;
      avisar();
      // Algo pudo entrar justo cuando el recorrido terminaba.
      if (!detenido && !fallos && pendientes().length) vaciar();
    });
    return vaciando;
  }

  const alVolver = () => {
    if (globalThis.document?.visibilityState === 'hidden') return;
    vaciar();
  };

  return {
    /** Termina cuando la operación ya está en IndexedDB; el envío sigue solo. */
    async agregar(op) {
      const entrada = await cola.agregar(usuarioId, op);
      // Después de la espera: `entradas` pudo ser otra lista mientras se guardaba.
      entradas = [...entradas, entrada];
      avisar();
      if (!detenido) vaciar();
    },
    vaciar,
    async iniciar() {
      entradas = await cola.todas(usuarioId);
      detenido = false;
      globalThis.addEventListener?.('online', alVolver);
      globalThis.document?.addEventListener('visibilitychange', alVolver);
      avisar();
      vaciar();
    },
    detener() {
      detenido = true;
      turnoDeEspera += 1;
      globalThis.removeEventListener?.('online', alVolver);
      globalThis.document?.removeEventListener('visibilitychange', alVolver);
    },
    /** Vuelve a la cola en su lugar. Si chocó con otra, toma el siguiente libre: ya lo vieron. */
    async reintentar(clave) {
      const entrada = entradas.find((e) => e.clave === clave);
      if (!entrada?.codigo) return;
      const { codigo, ...limpia } = entrada;
      await reemplazar([{ ...limpia, recolocar: codigo === 'pos_ocupada' }]);
      avisar();
      await vaciar();
    },
    async descartar(clave) {
      const entrada = entradas.find((e) => e.clave === clave);
      if (!entrada?.codigo) return;
      const colgadas = entradas.filter(
        (e) => entrada.op === 'insertar' && e.op === 'cambiar' && e.id === entrada.fila.id,
      );
      await quitar([clave, ...colgadas.map((e) => e.clave)]);
      avisar();
      if (!detenido) vaciar();
    },
    estado,
    /** Entradas de la cola, en orden, para `conPendientes`. */
    entradas: () => [...entradas],
    /** `fn(op)` tras cada cambio; `op` es la operación que acaba de llegar al servidor, o null. */
    escuchar(fn) {
      oyentes.add(fn);
      return () => oyentes.delete(fn);
    },
  };
}
