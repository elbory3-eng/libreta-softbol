import { ahora, esAdmin, fallar, juegaEn, puedeAnotar } from './memoria-reglas.js';

/** Las funciones de 0002_permisos.sql que la app llama con `rpc`, para el backend de prueba. */

const CATORCE_DIAS = 14 * 24 * 60 * 60 * 1000;
const exigir = (condicion, codigo) => condicion || fallar(codigo);

async function huella(codigo) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codigo));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** La huella se calcula antes de leer la base: después no puede haber ninguna espera. */
export async function prepararArgumentos(nombre, argumentos) {
  if (nombre === 'crear_invitacion') {
    const codigo = crypto.randomUUID().replaceAll('-', '');
    return { ...argumentos, codigo, hash: await huella(codigo) };
  }
  if (nombre === 'canjear_invitacion') {
    return { ...argumentos, hash: await huella(argumentos.p_codigo) };
  }
  return argumentos;
}

function ponerNombre(t, uid, nombre) {
  exigir(nombre?.trim(), 'desconocido');
  const perfil = t.perfiles.find((p) => p.id === uid);
  if (perfil) perfil.nombre = nombre;
  else t.perfiles.push({ id: uid, nombre });
}

function exigirLibres(t, juego) {
  const equipos = [juego.visitante_id, juego.local_id].filter(Boolean);
  const ocupado = t.juegos.some(
    (otro) =>
      otro.estado === 'en_vivo' &&
      otro.id !== juego.id &&
      equipos.some((id) => id === otro.visitante_id || id === otro.local_id),
  );
  exigir(!ocupado, 'equipo_ocupado');
}

function juegoDe(t, uid, id) {
  const juego = t.juegos.find((j) => j.id === id);
  const puede =
    puedeAnotar(t, uid, juego, juego?.visitante_id) || puedeAnotar(t, uid, juego, juego?.local_id);
  exigir(puede, 'sin_permiso');
  return juego;
}

function temporadaDe(t, uid, id) {
  const temporada = t.temporadas.find((x) => x.id === id);
  exigir(temporada && esAdmin(t, uid, temporada.liga_id), 'sin_permiso');
  return temporada;
}

export const FUNCIONES = {
  crear_liga(t, uid, { p_liga, p_modalidad, p_nombre }) {
    exigir(!t.ligas.length, 'ya_hay_liga');
    ponerNombre(t, uid, p_nombre);
    exigir(p_liga?.trim(), 'desconocido');
    const id = crypto.randomUUID();
    t.ligas.push({
      id,
      nombre: p_liga,
      modalidad: p_modalidad,
      permite_robos: true,
      entradas: 7,
      nocaut: [
        { carreras: 15, entrada: 3 },
        { carreras: 10, entrada: 5 },
      ],
    });
    const base = { liga_id: id };
    t.miembros.push({
      ...base,
      id: crypto.randomUUID(),
      usuario_id: uid,
      rol: 'admin',
      equipo_id: null,
    });
    t.temporadas.push({ ...base, id: crypto.randomUUID(), nombre: 'Temporada 1', actual: true });
    return id;
  },

  crear_invitacion(t, uid, { p_liga, p_rol, p_equipo = null, codigo, hash }) {
    exigir(esAdmin(t, uid, p_liga), 'sin_permiso');
    exigir((p_rol === 'manager') === Boolean(p_equipo), 'desconocido');
    t.invitaciones.push({
      id: crypto.randomUUID(),
      liga_id: p_liga,
      codigo_hash: hash,
      rol: p_rol,
      equipo_id: p_equipo,
      vence: new Date(Date.now() + CATORCE_DIAS).toJSON(),
      usada_por: null,
      usada: null,
      creada: ahora(),
    });
    return codigo;
  },

  canjear_invitacion(t, uid, { p_nombre, hash }) {
    const invitacion = t.invitaciones.find(
      (i) => i.codigo_hash === hash && !i.usada && i.vence > ahora(),
    );
    exigir(invitacion, 'codigo_invalido');
    const { liga_id, rol, equipo_id } = invitacion;
    exigir(!t.miembros.some((m) => m.liga_id === liga_id && m.usuario_id === uid), 'ya_es_miembro');
    ponerNombre(t, uid, p_nombre);
    t.miembros.push({ id: crypto.randomUUID(), liga_id, usuario_id: uid, rol, equipo_id });
    Object.assign(invitacion, { usada: ahora(), usada_por: uid });
    return liga_id;
  },

  usar_temporada(t, uid, { p_temporada }) {
    const elegida = temporadaDe(t, uid, p_temporada);
    for (const temporada of t.temporadas) {
      if (temporada.liga_id === elegida.liga_id) temporada.actual = temporada === elegida;
    }
  },

  iniciar_juego(t, uid, { p_juego }) {
    const juego = juegoDe(t, uid, p_juego);
    exigir(juego.estado === 'programado', 'juego_no_programado');
    const tiene = (lado, equipo) =>
      t.alineaciones.some(
        (a) => a.juego_id === juego.id && a.lado === lado && a.equipo_id === equipo,
      );
    exigir(
      tiene(0, juego.visitante_id) && (juego.local_id === null || tiene(1, juego.local_id)),
      'falta_alineacion',
    );
    exigirLibres(t, juego);
    const { modalidad, permite_robos, entradas, nocaut } = t.ligas.find(
      (l) => l.id === juego.liga_id,
    );
    juego.estado = 'en_vivo';
    juego.reglas = { modalidad, permite_robos, entradas, nocaut };
    juego.actualizado = ahora();
  },

  cerrar_juego(t, uid, { p_juego, p_ganador = null, p_perdedor = null }) {
    const juego = juegoDe(t, uid, p_juego);
    exigir(juego.estado === 'en_vivo', 'juego_no_en_vivo');
    const delJuego = (id) =>
      juegaEn(t, juego.id, juego.visitante_id, id) || juegaEn(t, juego.id, juego.local_id, id);
    exigir(
      [p_ganador, p_perdedor].every((id) => id === null || delJuego(id)),
      'jugador_ajeno',
    );
    Object.assign(juego, {
      estado: 'final',
      lanzador_ganador: p_ganador,
      lanzador_perdedor: p_perdedor,
      actualizado: ahora(),
    });
  },

  reabrir_juego(t, uid, { p_juego }) {
    const juego = t.juegos.find((j) => j.id === p_juego);
    exigir(juego && esAdmin(t, uid, juego.liga_id), 'sin_permiso');
    exigir(juego.estado === 'final', 'juego_no_final');
    exigirLibres(t, juego);
    Object.assign(juego, { estado: 'en_vivo', actualizado: ahora() });
  },

  borrar_programados(t, uid, { p_temporada, p_juego = null }) {
    const temporada = temporadaDe(t, uid, p_temporada);
    const sobra = (j) =>
      j.temporada_id === temporada.id &&
      j.estado === 'programado' &&
      (p_juego === null || j.id === p_juego) &&
      !t.jugadas.some((x) => x.juego_id === j.id);
    const borrados = new Set(t.juegos.filter(sobra).map((j) => j.id));
    t.juegos = t.juegos.filter((j) => !borrados.has(j.id));
    for (const tabla of ['alineaciones', 'anotadores']) {
      t[tabla] = t[tabla].filter((fila) => !borrados.has(fila.juego_id));
    }
    return borrados.size;
  },
};
