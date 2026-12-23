import { ErrorDatos } from './contrato.js';
import { ACTUALIZAR, INSERTAR, POR_DEFECTO } from './memoria-columnas.js';

/*
 * Las reglas de supabase/migrations/0002_permisos.sql, para el backend de prueba. La prueba
 * tests/unit/memoria.test.js corre los mismos casos aquí y en Postgres y exige el mismo resultado.
 */

const EXTERNO = /^externo:([1-9]|10)$/;

export const fallar = (codigo) => {
  throw new ErrorDatos(codigo);
};
const exigir = (condicion, codigo) => condicion || fallar(codigo);

export const ahora = () => new Date().toJSON();
/** Marca de tiempo siempre mayor que la anterior, aunque caigan en el mismo milisegundo. */
const despuesDe = (antes) => {
  const minimo = antes ? Date.parse(antes) + 1 : 0;
  return new Date(Math.max(Date.now(), minimo)).toJSON();
};

const buscar = (t, tabla, id) => t[tabla].find((fila) => fila.id === id);
const miembroDe = (t, uid, liga) =>
  t.miembros.find((m) => m.liga_id === liga && m.usuario_id === uid);
export const esAdmin = (t, uid, liga) => miembroDe(t, uid, liga)?.rol === 'admin';

export function dirige(t, uid, equipoId) {
  const equipo = buscar(t, 'equipos', equipoId);
  const m = equipo && miembroDe(t, uid, equipo.liga_id);
  return Boolean(m) && (m.rol === 'admin' || m.equipo_id === equipoId);
}

export function puedeAnotar(t, uid, juego, equipoId) {
  const m = juego && miembroDe(t, uid, juego.liga_id);
  if (!m || !equipoId || ![juego.visitante_id, juego.local_id].includes(equipoId)) return false;
  if (m.rol === 'admin' || m.equipo_id === equipoId) return true;
  return t.anotadores.some(
    (a) => a.juego_id === juego.id && a.equipo_id === equipoId && a.usuario_id === uid,
  );
}

/** Filas de una tabla que esa persona puede leer. */
export function visibles(t, uid, tabla) {
  const ligas = new Set(t.miembros.filter((m) => m.usuario_id === uid).map((m) => m.liga_id));
  const filas = t[tabla];
  if (tabla === 'ligas') return filas.filter((l) => ligas.has(l.id));
  if (tabla === 'invitaciones') return filas.filter((i) => esAdmin(t, uid, i.liga_id));
  if (tabla === 'anotadores') {
    return filas.filter((a) => ligas.has(buscar(t, 'juegos', a.juego_id)?.liga_id));
  }
  if (tabla === 'perfiles') {
    const conocidos = new Set([
      uid,
      ...t.miembros.filter((m) => ligas.has(m.liga_id)).map((m) => m.usuario_id),
      ...t.jugadas.filter((j) => ligas.has(j.liga_id)).map((j) => j.creada_por),
      ...t.jugadas_historial.filter((h) => ligas.has(h.liga_id)).map((h) => h.por),
    ]);
    return filas.filter((p) => conocidos.has(p.id));
  }
  return filas.filter((fila) => ligas.has(fila.liga_id));
}

/* ---------- Triggers ---------- */

export function juegaEn(t, juegoId, equipoId, jugadorId) {
  if (!equipoId) return false;
  if (t.jugadores.some((j) => j.id === jugadorId && j.equipo_id === equipoId)) return true;
  return t.alineaciones.some(
    (a) =>
      a.juego_id === juegoId &&
      a.equipo_id === equipoId &&
      a.orden.some((o) => o.jugador_id === jugadorId),
  );
}

const comoLista = (valor) => {
  if (valor == null) return [];
  return Array.isArray(valor) ? valor : ['forma_invalida'];
};

function idsDeJugada(datos) {
  const propios = ['bateador_id', 'jugador_id', 'sale', 'entra', 'error_de'].map((c) => datos[c]);
  for (const out of comoLista(datos.outs)) {
    const esObjeto = out !== null && typeof out === 'object' && !Array.isArray(out);
    propios.push(esObjeto ? out.saca : 'forma_invalida', ...comoLista(out?.asisten));
  }
  const limpios = (ids) => ids.filter((id) => id != null).map(String);
  return { propios: limpios(propios), rivales: limpios(comoLista(datos.sucias)) };
}

function validarJugada(t, uid, fila, antes) {
  const juego = buscar(t, 'juegos', fila.juego_id);
  exigir(puedeAnotar(t, uid, juego, fila.equipo_id), 'sin_permiso');
  const abierto =
    juego.estado === 'en_vivo' || (juego.estado === 'final' && esAdmin(t, uid, juego.liga_id));
  exigir(abierto, 'juego_no_en_vivo');
  const alta = fila.media % 2 === 0;
  const deFuera = juego.local_id === null && !alta;
  const batea = alta || deFuera ? juego.visitante_id : juego.local_id;
  const lanza = alta ? juego.local_id : juego.visitante_id;
  if (['turno', 'corredor', 'fin_media'].includes(fila.tipo)) {
    exigir(fila.equipo_id === batea, 'no_es_tu_mitad');
  }
  if (['lanzador', 'fildeo'].includes(fila.tipo))
    exigir(fila.equipo_id === lanza, 'no_es_tu_mitad');

  // Solo se revisan los ids nuevos: corregir una jugada vieja no depende de un traspaso.
  const viejos = idsDeJugada(antes?.datos ?? {});
  const nuevos = idsDeJugada(fila.datos);
  const relleno = deFuera && ['turno', 'corredor'].includes(fila.tipo);
  const propioBien = (id) =>
    relleno ? EXTERNO.test(id) : juegaEn(t, juego.id, fila.equipo_id, id);
  const rivalBien = (id) => (deFuera ? EXTERNO.test(id) : juegaEn(t, juego.id, batea, id));
  exigir(
    nuevos.propios.every((id) => viejos.propios.includes(id) || propioBien(id)) &&
      nuevos.rivales.every((id) => viejos.rivales.includes(id) || rivalBien(id)),
    'jugador_ajeno',
  );
  juego.actualizado = despuesDe(juego.actualizado);
  return juego;
}

function validarAlineacion(t, fila) {
  const juego = buscar(t, 'juegos', fila.juego_id);
  exigir(fila.equipo_id === (fila.lado ? juego.local_id : juego.visitante_id), 'sin_permiso');
  exigir(!t.jugadas.some((j) => j.juego_id === juego.id), 'juego_con_jugadas');
  const delEquipo = (id) => t.jugadores.some((j) => j.id === id && j.equipo_id === fila.equipo_id);
  exigir(
    Array.isArray(fila.orden) &&
      fila.orden.every((o) => delEquipo(o?.jugador_id)) &&
      delEquipo(fila.lanzador_inicial),
    'jugador_ajeno',
  );
  fila.liga_id = juego.liga_id;
}

function restriccionesDeJuego(fila) {
  const oficial = [fila.oficial_visitante, fila.oficial_local];
  exigir(fila.local_id !== fila.visitante_id, 'desconocido');
  exigir((fila.local_id === null) === Boolean(fila.rival_externo?.trim()), 'desconocido');
  exigir((oficial[0] === null) === (oficial[1] === null), 'desconocido');
  exigir(oficial[0] === null || Boolean(fila.motivo_oficial?.trim()), 'desconocido');
}

/* ---------- Escrituras ---------- */

function soloColumnas(permitidas, valores) {
  const lista = permitidas?.split(' ') ?? [];
  exigir(lista.length && Object.keys(valores).every((c) => lista.includes(c)), 'sin_permiso');
}

export function insertar(t, uid, tabla, valores) {
  soloColumnas(INSERTAR[tabla], valores);
  const fila = { id: crypto.randomUUID(), ...POR_DEFECTO[tabla], ...valores };
  if (tabla === 'jugadas') return insertarJugada(t, uid, fila);
  const juego = buscar(t, 'juegos', fila.juego_id);
  const permitido = {
    equipos: () => esAdmin(t, uid, fila.liga_id),
    jugadores: () => dirige(t, uid, fila.equipo_id),
    temporadas: () => esAdmin(t, uid, fila.liga_id),
    juegos: () => esAdmin(t, uid, fila.liga_id),
    alineaciones: () => puedeAnotar(t, uid, juego, fila.equipo_id),
    anotadores: () =>
      juego &&
      esAdmin(t, uid, juego.liga_id) &&
      [juego.visitante_id, juego.local_id].includes(fila.equipo_id),
  };
  exigir(permitido[tabla](), 'sin_permiso');
  if ('nombre' in fila) exigir(fila.nombre?.trim(), 'desconocido');
  if (tabla === 'juegos') {
    restriccionesDeJuego(fila);
    fila.actualizado = ahora();
  }
  if (tabla === 'alineaciones') {
    validarAlineacion(t, fila);
    const repetida = t.alineaciones.some(
      (a) => a.juego_id === fila.juego_id && a.lado === fila.lado,
    );
    exigir(!repetida, 'desconocido');
  }
  exigir(!buscar(t, tabla, fila.id), 'desconocido');
  t[tabla].push(fila);
  return fila;
}

/** Repetir el mismo id no falla ni duplica, pero igual pasa por la validación, como en la base. */
function insertarJugada(t, uid, fila) {
  const juego = validarJugada(t, uid, fila, null);
  if (buscar(t, 'jugadas', fila.id)) return fila;
  const lugar = (j) => `${j.juego_id}|${j.equipo_id}|${j.media}|${Number(j.pos)}`;
  exigir(!t.jugadas.some((j) => lugar(j) === lugar(fila)), 'pos_ocupada');
  t.jugadas.push({
    ...fila,
    liga_id: juego.liga_id,
    anulada: false,
    creada_por: uid,
    creada: ahora(),
  });
  return fila;
}

export function actualizar(t, uid, tabla, id, cambios) {
  soloColumnas(ACTUALIZAR[tabla], cambios);
  const fila = visibles(t, uid, tabla).find((f) => f.id === id);
  exigir(fila, 'sin_permiso');
  const nueva = { ...fila, ...cambios };
  const juego = buscar(t, 'juegos', fila.juego_id);
  const permitido = {
    ligas: () => esAdmin(t, uid, id),
    perfiles: () => id === uid,
    equipos: () => dirige(t, uid, id),
    miembros: () => esAdmin(t, uid, fila.liga_id) && fila.usuario_id !== uid,
    jugadores: () => dirige(t, uid, fila.equipo_id) && dirige(t, uid, nueva.equipo_id),
    temporadas: () => esAdmin(t, uid, fila.liga_id),
    juegos: () => esAdmin(t, uid, fila.liga_id),
    alineaciones: () => puedeAnotar(t, uid, juego, fila.equipo_id),
    jugadas: () => puedeAnotar(t, uid, juego, fila.equipo_id),
  };
  exigir(permitido[tabla](), 'sin_permiso');
  if (tabla === 'equipos' && nueva.archivado !== fila.archivado) {
    exigir(esAdmin(t, uid, fila.liga_id), 'sin_permiso');
  }
  if (tabla === 'miembros') {
    exigir((nueva.rol === 'manager') === Boolean(nueva.equipo_id), 'desconocido');
  }
  if ('nombre' in cambios) exigir(cambios.nombre?.trim(), 'desconocido');
  if (tabla === 'alineaciones') validarAlineacion(t, nueva);
  if (tabla === 'juegos') {
    restriccionesDeJuego(nueva);
    const otros = nueva.visitante_id !== fila.visitante_id || nueva.local_id !== fila.local_id;
    if (otros) {
      exigir(fila.estado === 'programado', 'juego_no_programado');
      t.alineaciones = t.alineaciones.filter((a) => a.juego_id !== id);
      t.anotadores = t.anotadores.filter((a) => a.juego_id !== id);
    }
    nueva.actualizado = despuesDe(fila.actualizado);
  }
  if (tabla === 'jugadas') {
    validarJugada(t, uid, nueva, fila);
    if (
      JSON.stringify([fila.datos, fila.anulada]) !== JSON.stringify([nueva.datos, nueva.anulada])
    ) {
      t.jugadas_historial.push({
        id: t.jugadas_historial.length + 1,
        jugada_id: id,
        liga_id: fila.liga_id,
        juego_id: fila.juego_id,
        datos_antes: fila.datos,
        anulada_antes: fila.anulada,
        por: uid,
        cuando: ahora(),
      });
    }
  }
  Object.assign(fila, nueva);
  return fila;
}

export function quitar(t, uid, tabla, id) {
  const fila = visibles(t, uid, tabla).find((f) => f.id === id);
  const liga = fila?.liga_id ?? buscar(t, 'juegos', fila?.juego_id)?.liga_id;
  const permitido = {
    miembros: () => fila.usuario_id !== uid,
    invitaciones: () => fila.usada === null,
    anotadores: () => true,
  };
  exigir(fila && permitido[tabla] && esAdmin(t, uid, liga) && permitido[tabla](), 'sin_permiso');
  t[tabla] = t[tabla].filter((f) => f !== fila);
}
