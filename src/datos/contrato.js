/**
 * Lo que toda capa de datos cumple. Hay dos: supabase.js (la real) y memoria.js (la de prueba).
 * Los métodos están descritos en el blueprint §5, «Routes».
 */

const CAMBIO_DE_ESTADO = 'El juego ya cambió de estado. Vuelve a abrirlo.';

/** Código de error → texto para la gente. */
export const CODIGOS = {
  sin_senal: 'Sin señal. Se enviará cuando vuelva.',
  sin_permiso: 'No tienes permiso para esto.',
  pos_ocupada: 'Otro teléfono anotó una jugada en ese mismo lugar.',
  juego_no_en_vivo: 'El juego no está en vivo.',
  no_es_tu_mitad: 'Esa mitad le toca al otro equipo.',
  juego_no_programado: CAMBIO_DE_ESTADO,
  juego_no_final: CAMBIO_DE_ESTADO,
  juego_con_jugadas: CAMBIO_DE_ESTADO,
  falta_alineacion: 'Falta la alineación de un equipo.',
  equipo_ocupado: 'Ese equipo ya tiene un juego en vivo. Ciérralo primero.',
  jugador_ajeno: 'Ese jugador no es de este equipo.',
  codigo_invalido: 'Ese código no sirve. Pide otro al administrador.',
  ya_es_miembro: 'Ya estás en la liga.',
  ya_hay_liga: 'La liga ya existe; pide una invitación.',
  credenciales: 'Correo o clave incorrectos.',
  correo_usado: 'Ese correo ya tiene cuenta.',
  desconocido: 'Algo falló. Intenta otra vez.',
};

export class ErrorDatos extends Error {
  /** @param {string} codigo una clave de `CODIGOS` */
  constructor(codigo, causa) {
    super(CODIGOS[codigo] ?? CODIGOS.desconocido, { cause: causa });
    this.name = 'ErrorDatos';
    this.codigo = CODIGOS[codigo] ? codigo : 'desconocido';
  }
}

export const METODOS = [
  'estaConfigurado',
  'sesion',
  'alCambiarSesion',
  'registrar',
  'entrar',
  'salir',
  'miPerfil',
  'listar',
  'insertar',
  'actualizar',
  'quitar',
  'rpc',
  'enviarJugada',
  'cambiarJugada',
  'jugada',
  'jugadasDeJuego',
  'escuchar',
  'subirImagen',
  'urlImagen',
];

/** Columnas de `invitaciones` que la base deja leer: la huella del código, nunca. */
export const COLUMNAS_INVITACION = [
  'id',
  'liga_id',
  'rol',
  'equipo_id',
  'vence',
  'usada_por',
  'usada',
  'creada',
];

/** Código para un error que viene de Postgres, igual para la base real y para las pruebas. */
export function codigoDeBase({ code, message } = {}) {
  if (CODIGOS[message]) return message;
  if (code === '42501') return 'sin_permiso';
  if (code === '23505' && String(message).includes('jugadas_pos_unica')) return 'pos_ocupada';
  return 'desconocido';
}

/** ¿La fila cumple todos los filtros por igualdad? */
export const cumple = (fila, filtros) =>
  Object.entries(filtros).every(([columna, valor]) => (fila[columna] ?? null) === valor);

/** Copia ordenada por las columnas dadas y luego por `id`; los vacíos van al final, como en la base. */
export function ordenadas(filas, orden = []) {
  const comparar = (a, b) => {
    for (const columna of [...orden, 'id']) {
      const [x, y] = [a[columna] ?? null, b[columna] ?? null];
      if (x === y) continue;
      if (x === null) return 1;
      if (y === null) return -1;
      const diferencia = typeof x === 'string' ? x.localeCompare(y, 'es') : x < y ? -1 : 1;
      if (diferencia) return diferencia;
    }
    return 0;
  };
  return [...filas].sort(comparar);
}
