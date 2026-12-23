import { COLUMNAS_INVITACION, ErrorDatos, cumple, ordenadas } from './contrato.js';
import { FUNCIONES, prepararArgumentos } from './memoria-funciones.js';
import { actualizar, dirige, insertar, quitar, visibles } from './memoria-reglas.js';

/** Backend de prueba: una base de mentira en localStorage. Nunca entra en la versión publicada. */
export const MARCA = 'BACKEND_DE_PRUEBA_EN_MEMORIA';
const SESION = `${MARCA}:sesion`;
const DEMORA = `${MARCA}:demora`;

const TABLAS = [
  'ligas',
  'perfiles',
  'miembros',
  'invitaciones',
  'equipos',
  'jugadores',
  'temporadas',
  'juegos',
  'alineaciones',
  'anotadores',
  'jugadas',
  'jugadas_historial',
];

const copia = (valor) => (valor === undefined ? undefined : JSON.parse(JSON.stringify(valor)));
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

async function comoTexto(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let texto = '';
  for (const byte of bytes) texto += String.fromCharCode(byte);
  return `data:${blob.type};base64,${btoa(texto)}`;
}

/**
 * @param {{almacen?: Storage, sesion?: Storage, canal?: BroadcastChannel, enLinea?: () => boolean}} [o]
 */
export function crearDatos({
  almacen = globalThis.localStorage,
  sesion = globalThis.sessionStorage,
  canal = new BroadcastChannel(MARCA),
  enLinea = () => globalThis.navigator?.onLine !== false,
} = {}) {
  const alSesion = new Set();
  const oyentes = new Set();

  const leer = () => {
    const base = JSON.parse(almacen.getItem(MARCA) ?? 'null') ?? {
      version: 1,
      usuarios: [],
      tablas: {},
      imagenes: {},
    };
    for (const tabla of TABLAS) base.tablas[tabla] ??= [];
    return base;
  };
  const guardar = (base) => almacen.setItem(MARCA, JSON.stringify(base));
  const quien = () => sesion.getItem(SESION);
  const exigirSenal = () => {
    if (!enLinea()) throw new ErrorDatos('sin_senal');
  };
  const exigirSesion = () => {
    const uid = quien();
    if (!uid) throw new ErrorDatos('sin_permiso');
    return uid;
  };

  const consultar = async (fn) => {
    exigirSenal();
    return copia(fn(leer(), exigirSesion()));
  };
  /** Espera la demora ANTES de leer: leer, validar y guardar van juntos, como en una transacción. */
  const escribir = async (fn, conSesion = true) => {
    exigirSenal();
    await esperar(Number(almacen.getItem(DEMORA)) || 0);
    exigirSenal();
    const base = leer();
    const salida = copia(fn(base, conSesion ? exigirSesion() : null));
    guardar(base);
    canal.postMessage('cambio');
    for (const avisar of oyentes) avisar();
    return salida;
  };
  const cambiarSesion = (uid) => {
    if (uid) sesion.setItem(SESION, uid);
    else sesion.removeItem(SESION);
    for (const fn of alSesion) fn(uid);
  };

  return {
    estaConfigurado: () => true,
    async sesion() {
      const uid = quien();
      const usuario = uid && leer().usuarios.find((u) => u.id === uid);
      return usuario ? { usuario_id: uid, correo: usuario.correo } : null;
    },
    alCambiarSesion(fn) {
      alSesion.add(fn);
      return () => alSesion.delete(fn);
    },
    async registrar(correo, clave) {
      const uid = await escribir((base) => {
        if (base.usuarios.some((u) => u.correo === correo)) throw new ErrorDatos('correo_usado');
        const id = crypto.randomUUID();
        base.usuarios.push({ id, correo, clave });
        return id;
      }, false);
      cambiarSesion(uid);
    },
    async entrar(correo, clave) {
      exigirSenal();
      const usuario = leer().usuarios.find((u) => u.correo === correo && u.clave === clave);
      if (!usuario) throw new ErrorDatos('credenciales');
      cambiarSesion(usuario.id);
    },
    async salir() {
      exigirSenal();
      cambiarSesion(null);
    },
    miPerfil: () =>
      consultar(({ tablas: t }, uid) => {
        const miembro = t.miembros.find((m) => m.usuario_id === uid) ?? null;
        return {
          usuario_id: uid,
          nombre: t.perfiles.find((p) => p.id === uid)?.nombre ?? null,
          miembro,
          liga: miembro && t.ligas.find((l) => l.id === miembro.liga_id),
        };
      }),
    listar: (tabla, filtros = {}, orden = []) =>
      consultar(({ tablas }, uid) => {
        const filas = visibles(tablas, uid, tabla).filter((fila) => cumple(fila, filtros));
        const salida = ordenadas(filas, orden);
        if (tabla !== 'invitaciones') return salida;
        return salida.map((i) => Object.fromEntries(COLUMNAS_INVITACION.map((c) => [c, i[c]])));
      }),
    async insertar(tabla, fila) {
      await escribir(({ tablas }, uid) => insertar(tablas, uid, tabla, copia(fila)));
    },
    async actualizar(tabla, id, cambios) {
      await escribir(({ tablas }, uid) => actualizar(tablas, uid, tabla, id, copia(cambios)));
    },
    async quitar(tabla, id) {
      await escribir(({ tablas }, uid) => quitar(tablas, uid, tabla, id));
    },
    async rpc(nombre, argumentos = {}) {
      const listos = await prepararArgumentos(nombre, argumentos);
      return escribir(({ tablas }, uid) => FUNCIONES[nombre](tablas, uid, copia(listos)));
    },
    async enviarJugada({ id, juego_id, equipo_id, media, pos, tipo, datos }) {
      const fila = copia({ id, juego_id, equipo_id, media, pos, tipo, datos });
      await escribir(({ tablas }, uid) => insertar(tablas, uid, 'jugadas', fila));
    },
    async cambiarJugada(id, cambios) {
      await escribir(({ tablas }, uid) => actualizar(tablas, uid, 'jugadas', id, copia(cambios)));
    },
    jugada: (id) =>
      consultar(
        ({ tablas }, uid) => visibles(tablas, uid, 'jugadas').find((j) => j.id === id) ?? null,
      ),
    jugadasDeJuego: (juegoId) =>
      consultar(({ tablas }, uid) =>
        ordenadas(
          visibles(tablas, uid, 'jugadas').filter((j) => j.juego_id === juegoId),
          ['media', 'pos'],
        ),
      ),
    escuchar(juegoId, alCambio, alEstado) {
      const avisar = () => alCambio();
      const senal = () => alEstado(enLinea() ? 'conectado' : 'caido');
      oyentes.add(avisar);
      canal.addEventListener('message', avisar);
      globalThis.addEventListener?.('online', senal);
      globalThis.addEventListener?.('offline', senal);
      queueMicrotask(senal);
      return () => {
        oyentes.delete(avisar);
        canal.removeEventListener('message', avisar);
        globalThis.removeEventListener?.('online', senal);
        globalThis.removeEventListener?.('offline', senal);
      };
    },
    async subirImagen(ruta, blob) {
      const texto = await comoTexto(blob);
      await escribir((base, uid) => {
        const [ligaId, equipoId] = ruta.split('/');
        const equipo = base.tablas.equipos.find((e) => e.id === equipoId && e.liga_id === ligaId);
        if (!equipo || !dirige(base.tablas, uid, equipoId)) throw new ErrorDatos('sin_permiso');
        base.imagenes[ruta] = texto;
      });
    },
    urlImagen: (ruta) =>
      consultar(({ imagenes }) => {
        if (!imagenes[ruta]) throw new ErrorDatos('desconocido');
        return imagenes[ruta];
      }),
  };
}
