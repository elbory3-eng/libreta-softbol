import { createClient } from '@supabase/supabase-js';
import { COLUMNAS_INVITACION, ErrorDatos, codigoDeBase } from './contrato.js';

const IDENTIDAD = 'libreta:identidad';
const PAGINA = 1000;
const BUCKET = 'imagenes';
const UNA_HORA = 3600;
/** Con mala señal una petición puede colgarse: pasado esto se trata como «sin señal». */
const LIMITE_MS = 15000;
const LIMITE_FOTO_MS = 60000;

const CODIGOS_AUTH = {
  invalid_credentials: 'credenciales',
  user_already_exists: 'correo_usado',
  email_exists: 'correo_usado',
};

const esFalloDeRed = (error) =>
  ['AuthRetryableFetchError', 'TypeError', 'TimeoutError', 'AbortError'].includes(error?.name);

/** Error de PostgREST: con `status` 0 la petición nunca llegó. */
const deBase = ({ error, status }) =>
  new ErrorDatos(status === 0 ? 'sin_senal' : codigoDeBase(error), error);

const deAuth = (error) =>
  new ErrorDatos(
    esFalloDeRed(error) ? 'sin_senal' : (CODIGOS_AUTH[error.code] ?? 'desconocido'),
    error,
  );

function deStorage(error) {
  if (esFalloDeRed(error?.originalError) || esFalloDeRed(error)) {
    return new ErrorDatos('sin_senal', error);
  }
  const negado = [401, 403].includes(Number(error?.statusCode ?? error?.status));
  return new ErrorDatos(negado ? 'sin_permiso' : 'desconocido', error);
}

function pedir(url, opciones = {}) {
  const limite = String(url).includes('/storage/') ? LIMITE_FOTO_MS : LIMITE_MS;
  const corte = AbortSignal.timeout(limite);
  const signal = opciones.signal ? AbortSignal.any([opciones.signal, corte]) : corte;
  return fetch(url, { ...opciones, signal });
}

function conLimite(promesa) {
  let reloj;
  const corte = new Promise((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new ErrorDatos('sin_senal')), LIMITE_MS);
  });
  return Promise.race([promesa, corte]).finally(() => clearTimeout(reloj));
}

/**
 * @param {{url?: string, clave?: string, almacen?: Storage, enLinea?: () => boolean}} [o]
 */
export function crearDatos({
  url = import.meta.env?.VITE_SUPABASE_URL,
  clave = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY,
  almacen = globalThis.localStorage,
  enLinea = () => globalThis.navigator?.onLine !== false,
} = {}) {
  const alSesion = new Set();
  let unico = null;

  const identidad = () => JSON.parse(almacen?.getItem(IDENTIDAD) ?? 'null');
  const guardarIdentidad = (sesion) => {
    const antes = identidad();
    const ahora = sesion && { usuario_id: sesion.user.id, correo: sesion.user.email };
    if (ahora) almacen.setItem(IDENTIDAD, JSON.stringify(ahora));
    else almacen.removeItem(IDENTIDAD);
    if ((antes?.usuario_id ?? null) === (ahora?.usuario_id ?? null)) return;
    for (const fn of alSesion) fn(ahora?.usuario_id ?? null);
  };

  /** El cliente se crea al primer uso: importar este archivo sin variables no falla. */
  const cliente = () => {
    if (unico) return unico;
    unico = createClient(url, clave, {
      auth: { storage: almacen, detectSessionInUrl: false },
      global: { fetch: pedir },
    });
    unico.auth.onAuthStateChange((evento, sesion) => {
      if (sesion) guardarIdentidad(sesion);
      else if (evento === 'SIGNED_OUT') guardarIdentidad(null);
    });
    return unico;
  };

  const exigirSenal = () => {
    if (!enLinea()) throw new ErrorDatos('sin_senal');
  };

  /** Cliente con la sesión comprobada: sin ella la petición saldría como `anon`. */
  const conSesion = async () => {
    exigirSenal();
    const { data, error } = await conLimite(cliente().auth.getSession());
    if (data.session) return cliente();
    if (error && esFalloDeRed(error)) throw new ErrorDatos('sin_senal', error);
    guardarIdentidad(null);
    // `desconocido` y no `sin_permiso`: la cola se detiene y conserva sus jugadas.
    throw new ErrorDatos('desconocido', error);
  };

  const leer = async (armar) => {
    const respuesta = await armar(await conSesion()).retry(false);
    if (respuesta.error) throw deBase(respuesta);
    return respuesta.data;
  };
  const escribir = async (armar) => {
    const respuesta = await armar(await conSesion());
    if (respuesta.error) throw deBase(respuesta);
    return respuesta.data;
  };
  /** RLS no avisa: un cambio que no toca ninguna fila es falta de permiso. */
  const escribirUna = async (armar) => {
    const filas = await escribir(armar);
    if (!filas.length) throw new ErrorDatos('sin_permiso');
  };

  const entrarCon = async (accion) => {
    exigirSenal();
    const { data, error } = await accion(cliente().auth);
    if (error) throw deAuth(error);
    if (!data.session) throw new ErrorDatos('desconocido');
    guardarIdentidad(data.session);
  };

  const listar = async (tabla, filtros = {}, orden = []) => {
    const columnas = tabla === 'invitaciones' ? COLUMNAS_INVITACION.join(', ') : '*';
    const filas = [];
    for (;;) {
      const pagina = await leer((c) => {
        let consulta = c.from(tabla).select(columnas);
        for (const [columna, valor] of Object.entries(filtros)) {
          consulta = valor === null ? consulta.is(columna, null) : consulta.eq(columna, valor);
        }
        for (const columna of [...orden, 'id']) consulta = consulta.order(columna);
        return consulta.range(filas.length, filas.length + PAGINA - 1);
      });
      filas.push(...pagina);
      if (pagina.length < PAGINA) return filas;
    }
  };

  return {
    estaConfigurado: () => Boolean(url && clave),
    sesion: async () => identidad(),
    alCambiarSesion(fn) {
      alSesion.add(fn);
      return () => alSesion.delete(fn);
    },
    registrar: (correo, password) => entrarCon((auth) => auth.signUp({ email: correo, password })),
    entrar: (correo, password) =>
      entrarCon((auth) => auth.signInWithPassword({ email: correo, password })),
    async salir() {
      exigirSenal();
      const { error } = await cliente().auth.signOut({ scope: 'local' });
      if (error && !identidad()) return;
      if (error) throw deAuth(error);
      guardarIdentidad(null);
    },
    async miPerfil() {
      const { usuario_id } = identidad() ?? {};
      const [[perfil], [miembro]] = await Promise.all([
        listar('perfiles', { id: usuario_id }),
        listar('miembros', { usuario_id }),
      ]);
      const [liga] = miembro ? await listar('ligas', { id: miembro.liga_id }) : [];
      return {
        usuario_id,
        nombre: perfil?.nombre ?? null,
        miembro: miembro ?? null,
        liga: liga ?? null,
      };
    },
    listar,
    async insertar(tabla, fila) {
      await escribir((c) => c.from(tabla).insert(fila));
    },
    actualizar: (tabla, id, cambios) =>
      escribirUna((c) => c.from(tabla).update(cambios).eq('id', id).select('id')),
    quitar: (tabla, id) => escribirUna((c) => c.from(tabla).delete().eq('id', id).select('id')),
    rpc: (nombre, argumentos) => escribir((c) => c.rpc(nombre, argumentos)),
    async enviarJugada({ id, juego_id, equipo_id, media, pos, tipo, datos }) {
      const fila = { id, juego_id, equipo_id, media, pos, tipo, datos };
      await escribir((c) =>
        c.from('jugadas').upsert(fila, { onConflict: 'id', ignoreDuplicates: true }),
      );
    },
    cambiarJugada: (id, cambios) =>
      escribirUna((c) => c.from('jugadas').update(cambios).eq('id', id).select('id')),
    async jugada(id) {
      const [fila] = await listar('jugadas', { id });
      return fila ?? null;
    },
    jugadasDeJuego: (juegoId) => listar('jugadas', { juego_id: juegoId }, ['media', 'pos']),
    escuchar(juegoId, alCambio, alEstado) {
      const de = (table, filter) => ({ event: '*', schema: 'public', table, filter });
      const canal = cliente()
        .channel(`juego:${juegoId}:${crypto.randomUUID()}`)
        .on('postgres_changes', de('jugadas', `juego_id=eq.${juegoId}`), () => alCambio())
        .on('postgres_changes', de('juegos', `id=eq.${juegoId}`), () => alCambio())
        .subscribe((estado) => alEstado(estado === 'SUBSCRIBED' ? 'conectado' : 'caido'));
      return () => {
        cliente().removeChannel(canal);
      };
    },
    async subirImagen(ruta, blob) {
      const c = await conSesion();
      const { error } = await c.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type });
      if (error) throw deStorage(error);
    },
    async urlImagen(ruta) {
      const c = await conSesion();
      const { data, error } = await c.storage.from(BUCKET).createSignedUrl(ruta, UNA_HORA);
      if (error) throw deStorage(error);
      return data.signedUrl;
    },
  };
}
