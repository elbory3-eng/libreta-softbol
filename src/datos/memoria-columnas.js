/** Columnas que se pueden escribir en cada tabla (los GRANT por columna). */
export const INSERTAR = {
  equipos: 'id liga_id nombre logo_ruta',
  jugadores: 'id liga_id equipo_id nombre numero foto_ruta posicion',
  temporadas: 'id liga_id nombre',
  juegos: 'id liga_id temporada_id jornada fecha hora cancha visitante_id local_id rival_externo',
  alineaciones: 'id juego_id equipo_id lado orden lanzador_inicial',
  anotadores: 'id juego_id equipo_id usuario_id',
  jugadas: 'id juego_id equipo_id media pos tipo datos',
};
export const ACTUALIZAR = {
  ligas: 'nombre modalidad permite_robos entradas nocaut',
  perfiles: 'nombre',
  equipos: 'nombre logo_ruta archivado',
  miembros: 'rol equipo_id',
  jugadores: 'equipo_id nombre numero foto_ruta posicion activo',
  temporadas: 'nombre',
  juegos:
    'jornada fecha hora cancha visitante_id local_id rival_externo oficial_visitante oficial_local motivo_oficial',
  alineaciones: 'orden lanzador_inicial',
  jugadas: 'datos anulada',
};
/** Valores que pone la base cuando la fila no los trae. */
export const POR_DEFECTO = {
  equipos: { logo_ruta: null, archivado: false },
  jugadores: { numero: '', foto_ruta: null, posicion: 'BD', activo: true },
  temporadas: { actual: false },
  juegos: {
    jornada: null,
    hora: null,
    cancha: '',
    local_id: null,
    rival_externo: '',
    estado: 'programado',
    reglas: null,
    oficial_visitante: null,
    oficial_local: null,
    motivo_oficial: null,
    lanzador_ganador: null,
    lanzador_perdedor: null,
  },
};
