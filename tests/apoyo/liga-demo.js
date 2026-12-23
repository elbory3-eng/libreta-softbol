/** Liga de mentira para las pruebas. Nombres e ids inventados; nunca datos reales. */

export const uuid = (grupo, n) =>
  `${String(grupo).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const POSICIONES = ['P', 'C', '1B', '2B', '3B', 'CC', 'JI', 'JC', 'JD', 'JE', 'BD', 'BD'];

/**
 * @param {{equipos?: number, jugadores?: number, modalidad?: 'lento'|'rapido', estado?: string}} [o]
 */
export function ligaDemo({
  equipos = 2,
  jugadores = 10,
  modalidad = 'lento',
  estado = 'programado',
} = {}) {
  const liga_id = uuid(1, 1);
  const temporada_id = uuid(2, 1);
  const juego_id = uuid(5, 1);
  const numeros = Array.from({ length: equipos }, (_, i) => i + 1);
  const ids = {
    liga: liga_id,
    temporada: temporada_id,
    juego: juego_id,
    admin: uuid(9, 100),
    lector: uuid(9, 200),
    managers: numeros.map((n) => uuid(9, n)),
    equipos: numeros.map((n) => uuid(3, n)),
    jugadores: numeros.map((n) =>
      Array.from({ length: jugadores }, (_, i) => uuid(4, n * 100 + i + 1)),
    ),
  };
  const reglas = {
    modalidad,
    permite_robos: true,
    entradas: 7,
    nocaut: [
      { carreras: 15, entrada: 3 },
      { carreras: 10, entrada: 5 },
    ],
  };
  const personas = [
    { id: ids.admin, nombre: 'Admin Prueba', rol: 'admin', equipo_id: null },
    { id: ids.lector, nombre: 'Lector Prueba', rol: 'lector', equipo_id: null },
    ...ids.managers.map((id, i) => ({
      id,
      nombre: `Manager ${i + 1}`,
      rol: 'manager',
      equipo_id: ids.equipos[i],
    })),
  ];
  const usuarios = personas.map((p, i) => ({
    id: p.id,
    correo: `persona${i + 1}@prueba.test`,
    clave: 'clave-de-prueba',
  }));
  const tablas = {
    perfiles: personas.map((p) => ({ id: p.id, nombre: p.nombre })),
    ligas: [{ id: liga_id, nombre: 'Liga de Prueba', ...reglas }],
    equipos: ids.equipos.map((id, i) => ({
      id,
      liga_id,
      nombre: `Equipo ${i + 1}`,
      logo_ruta: null,
      archivado: false,
    })),
    miembros: personas.map((p, i) => ({
      id: uuid(6, i + 1),
      liga_id,
      usuario_id: p.id,
      rol: p.rol,
      equipo_id: p.equipo_id,
    })),
    jugadores: ids.jugadores.flatMap((lista, e) =>
      lista.map((id, i) => ({
        id,
        liga_id,
        equipo_id: ids.equipos[e],
        nombre: `Jugador ${e + 1}-${i + 1}`,
        numero: String(i + 1),
        foto_ruta: null,
        posicion: POSICIONES[i] ?? 'BD',
        activo: true,
      })),
    ),
    temporadas: [{ id: temporada_id, liga_id, nombre: 'Temporada de prueba', actual: true }],
    juegos: [
      {
        id: juego_id,
        liga_id,
        temporada_id,
        jornada: 1,
        fecha: '2026-12-20',
        hora: '10:00',
        cancha: 'Cancha 1',
        visitante_id: ids.equipos[0],
        local_id: ids.equipos[1],
        rival_externo: '',
        estado,
        reglas: estado === 'programado' ? null : reglas,
        oficial_visitante: null,
        oficial_local: null,
        motivo_oficial: null,
        lanzador_ganador: null,
        lanzador_perdedor: null,
        actualizado: '2026-12-20T14:00:00Z',
      },
    ],
    alineaciones: [0, 1].map((lado) => ({
      id: uuid(7, lado + 1),
      liga_id,
      juego_id,
      equipo_id: ids.equipos[lado],
      lado,
      orden: ids.jugadores[lado].map((jugador_id, i) => ({
        jugador_id,
        posicion: POSICIONES[i] ?? 'BD',
      })),
      lanzador_inicial: ids.jugadores[lado][0],
    })),
    anotadores: [],
    invitaciones: [],
    jugadas: [],
    jugadas_historial: [],
  };
  return { ids, reglas, usuarios, tablas };
}
