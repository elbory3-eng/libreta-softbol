import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ErrorDatos, codigoDeBase } from '../../src/datos/contrato.js';
import { MARCA, crearDatos } from '../../src/datos/memoria.js';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { almacenFalso, canalFalso } from '../apoyo/navegador-falso.js';
import { abrirBase, cargarDemo, como } from '../bd/apoyo-bd.js';

const demo = (cambiar = () => undefined) => {
  const d = ligaDemo({ equipos: 3, estado: 'en_vivo' });
  cambiar(d.tablas);
  return d;
};

/** Backend de prueba con la liga cargada; `como(uid)` da los datos vistos por esa persona. */
function montar(d, { enLinea = () => true, demora = 0 } = {}) {
  const almacen = almacenFalso();
  const canal = canalFalso();
  almacen.setItem(
    MARCA,
    JSON.stringify({ version: 1, usuarios: d.usuarios, tablas: d.tablas, imagenes: {} }),
  );
  almacen.setItem(`${MARCA}:demora`, String(demora));
  return {
    almacen,
    tablas: () => JSON.parse(almacen.getItem(MARCA)).tablas,
    como(uid) {
      const sesion = almacenFalso();
      if (uid) sesion.setItem(`${MARCA}:sesion`, uid);
      return crearDatos({ almacen, sesion, canal, enLinea });
    },
  };
}

const turno = (bateador_id, resto) => ({
  resultado: 'K',
  bateador_id,
  movs: [[0, 0]],
  impulsadas: 0,
  ...resto,
});

const jugadaDe = (d, n, resto) => ({
  id: uuid(8, n),
  juego_id: d.ids.juego,
  equipo_id: d.ids.equipos[0],
  media: 0,
  pos: n,
  tipo: 'turno',
  datos: turno(d.ids.jugadores[0][0]),
  ...resto,
});

const rechaza = (promesa, codigo) => expect(promesa).rejects.toMatchObject({ codigo });

describe('envío de jugadas', () => {
  it('enviar dos veces la misma no falla ni la repite', async () => {
    const d = demo();
    const base = montar(d);
    const datos = base.como(d.ids.managers[0]);
    await datos.enviarJugada(jugadaDe(d, 1));
    await datos.enviarJugada(jugadaDe(d, 1));
    expect(base.tablas().jugadas).toHaveLength(1);
    expect(await datos.jugada(uuid(8, 1))).toMatchObject({ anulada: false });
    await rechaza(datos.enviarJugada(jugadaDe(d, 2, { pos: 1 })), 'pos_ocupada');
  });

  it('la mitad ajena se rechaza', async () => {
    const d = demo();
    const datos = montar(d).como(d.ids.managers[1]);
    const fila = jugadaDe(d, 1, {
      equipo_id: d.ids.equipos[1],
      datos: turno(d.ids.jugadores[1][0]),
    });
    await rechaza(datos.enviarJugada(fila), 'no_es_tu_mitad');
  });

  it('dos páginas escribiendo a la vez no se pisan', async () => {
    const d = demo();
    const base = montar(d, { demora: 20 });
    const [a, b] = [base.como(d.ids.managers[0]), base.como(d.ids.admin)];
    await Promise.all([1, 2, 3, 4, 5, 6].map((n) => (n % 2 ? a : b).enviarJugada(jugadaDe(d, n))));
    expect(base.tablas().jugadas).toHaveLength(6);
  });

  it('sin señal todo falla y no se escribe nada', async () => {
    const d = demo();
    const base = montar(d, { enLinea: () => false });
    const datos = base.como(d.ids.managers[0]);
    const antes = base.tablas();
    const id = uuid(8, 1);
    for (const intento of [
      () => datos.registrar('x@prueba.test', 'clave-larga'),
      () => datos.entrar('x@prueba.test', 'clave-larga'),
      () => datos.salir(),
      () => datos.miPerfil(),
      () => datos.listar('equipos'),
      () => datos.insertar('jugadores', { nombre: 'x' }),
      () => datos.actualizar('equipos', id, { nombre: 'x' }),
      () => datos.quitar('miembros', id),
      () => datos.rpc('iniciar_juego', { p_juego: d.ids.juego }),
      () => datos.enviarJugada(jugadaDe(d, 1)),
      () => datos.cambiarJugada(id, { anulada: true }),
      () => datos.jugada(id),
      () => datos.jugadasDeJuego(d.ids.juego),
      () => datos.subirImagen('a/b/c.jpg', new Blob(['x'])),
      () => datos.urlImagen('a/b/c.jpg'),
    ]) {
      await rechaza(intento(), 'sin_senal');
    }
    expect(base.tablas()).toEqual(antes);
    expect(await datos.sesion()).toMatchObject({ usuario_id: d.ids.managers[0] });
    const estado = await new Promise((listo) =>
      datos.escuchar(d.ids.juego, () => undefined, listo),
    );
    expect(estado).toBe('caido');
  });
});

describe('cuentas e imágenes', () => {
  it('registrar, salir y volver a entrar', async () => {
    const datos = montar(demo()).como(null);
    const cambios = [];
    datos.alCambiarSesion((uid) => cambios.push(Boolean(uid)));
    await datos.registrar('nueva@prueba.test', 'clave-larga');
    expect(await datos.miPerfil()).toMatchObject({ nombre: null, miembro: null, liga: null });
    expect(await datos.listar('equipos')).toEqual([]);
    await datos.salir();
    expect(await datos.sesion()).toBeNull();
    await rechaza(datos.registrar('nueva@prueba.test', 'otra'), 'correo_usado');
    await rechaza(datos.entrar('nueva@prueba.test', 'mala'), 'credenciales');
    await datos.entrar('nueva@prueba.test', 'clave-larga');
    expect(cambios).toEqual([true, false, true]);
  });

  it('las fotos se guardan solo en el equipo propio', async () => {
    const d = demo();
    const datos = montar(d).como(d.ids.managers[0]);
    const foto = new Blob(['hola'], { type: 'image/jpeg' });
    const ruta = (i) => `${d.ids.liga}/${d.ids.equipos[i]}/x.jpg`;
    await datos.subirImagen(ruta(0), foto);
    expect(await datos.urlImagen(ruta(0))).toBe('data:image/jpeg;base64,aG9sYQ==');
    await rechaza(datos.subirImagen(ruta(1), foto), 'sin_permiso');
  });
});

/* ---------- Las mismas reglas que Postgres ---------- */

/** Los métodos que escriben, contra la base de verdad de PGlite. */
function dePostgres(db, uid) {
  const correr = async (sql, valores) => {
    try {
      return await como(db, uid, sql, valores);
    } catch (error) {
      throw new ErrorDatos(codigoDeBase(error), error);
    }
  };
  const valor = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
  const datos = {
    async insertar(tabla, fila) {
      const columnas = Object.keys(fila);
      const lugares = columnas.map((_, i) => `$${i + 1}`);
      await correr(
        `insert into ${tabla} (${columnas}) values (${lugares})`,
        Object.values(fila).map(valor),
      );
    },
    async actualizar(tabla, id, cambios) {
      const partes = Object.keys(cambios).map((c, i) => `${c} = $${i + 2}`);
      const { rows } = await correr(`update ${tabla} set ${partes} where id = $1 returning id`, [
        id,
        ...Object.values(cambios).map(valor),
      ]);
      if (!rows.length) throw new ErrorDatos('sin_permiso');
    },
    async quitar(tabla, id) {
      const { rows } = await correr(`delete from ${tabla} where id = $1 returning id`, [id]);
      if (!rows.length) throw new ErrorDatos('sin_permiso');
    },
    async rpc(nombre, argumentos) {
      const partes = Object.keys(argumentos).map((c, i) => `${c} => $${i + 1}`);
      const { rows } = await correr(
        `select ${nombre}(${partes}) as valor`,
        Object.values(argumentos),
      );
      return rows[0].valor;
    },
    cambiarJugada: (id, cambios) => datos.actualizar('jugadas', id, cambios),
    async enviarJugada(fila) {
      const columnas = Object.keys(fila);
      const lugares = columnas.map((_, i) => `$${i + 1}`);
      await correr(
        `insert into jugadas (${columnas}) values (${lugares}) on conflict (id) do nothing`,
        Object.values(fila).map(valor),
      );
    },
  };
  return datos;
}

/** Lo que se compara: todo menos relojes, huellas y los ids que inventa cada backend. */
const INVENTADO = [
  'id',
  'creada',
  'actualizado',
  'cuando',
  'usada',
  'vence',
  'codigo_hash',
  'creada_por',
];
const limpia = (tablas) =>
  Object.fromEntries(
    Object.entries(tablas).map(([tabla, filas]) => [
      tabla,
      filas
        .map((fila) => {
          const queda = Object.entries(fila).filter(([c]) => !INVENTADO.includes(c));
          return JSON.stringify(
            Object.fromEntries(
              queda
                .map(([c, v]) => [c, c === 'pos' ? Number(v) : v])
                .sort(([a], [b]) => (a < b ? -1 : 1)),
            ),
            (_, v) =>
              v && typeof v === 'object' && !Array.isArray(v)
                ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
                : v,
          );
        })
        .sort(),
    ]),
  );

/** Pasos `[quién, método, ...argumentos]`; el resultado esperado lo dicta Postgres. */
function guion(d) {
  const { ids } = d;
  const [v, l, t] = ids.managers;
  const { admin, lector } = ids;
  const [ev, el, et] = ids.equipos;
  const [jv, jl, jt] = ids.jugadores;
  const nuevo = uuid(5, 9);
  const j = (n, resto) => jugadaDe(d, n, resto);
  const orden = (lista) => lista.map((jugador_id) => ({ jugador_id, posicion: 'BD' }));
  const juegoNuevo = {
    id: nuevo,
    liga_id: ids.liga,
    temporada_id: ids.temporada,
    fecha: '2026-12-27',
    visitante_id: ev,
    local_id: et,
  };
  const alineacion = (id, equipo, lado, quienes) => ({
    id,
    juego_id: nuevo,
    equipo_id: equipo,
    lado,
    orden: orden(quienes),
    lanzador_inicial: quienes[0],
  });
  return [
    // Jugadas
    [v, 'enviarJugada', j(1)],
    [v, 'enviarJugada', j(1)],
    [v, 'enviarJugada', j(2, { pos: 1 })],
    [l, 'enviarJugada', j(2)],
    [lector, 'enviarJugada', j(2)],
    [t, 'enviarJugada', j(2)],
    [v, 'enviarJugada', j(2, { media: 1 })],
    [v, 'enviarJugada', j(2, { datos: turno(jl[0]) })],
    [v, 'enviarJugada', j(2, { datos: turno('nadie') })],
    [v, 'enviarJugada', j(2, { datos: turno(jv[1], { outs: 'no es lista' }) })],
    [v, 'enviarJugada', j(2, { datos: turno(jv[1], { sucias: [jl[1]] }) })],
    [v, 'enviarJugada', j(3, { tipo: 'lanzador', datos: { jugador_id: jv[1] } })],
    [l, 'enviarJugada', j(4, { tipo: 'lanzador', equipo_id: el, datos: { jugador_id: jl[1] } })],
    [
      l,
      'enviarJugada',
      j(5, {
        tipo: 'fildeo',
        equipo_id: el,
        datos: {
          jugada_id: uuid(8, 1),
          outs: [{ asisten: [jl[2]], saca: jl[1] }],
          sucias: [jv[0]],
        },
      }),
    ],
    [
      l,
      'enviarJugada',
      j(6, { tipo: 'fildeo', equipo_id: el, datos: { outs: [{ saca: jv[0] }] } }),
    ],
    [admin, 'enviarJugada', j(7, { media: 1, equipo_id: el, datos: turno(jl[0]) })],
    [v, 'enviarJugada', j(8, { tipo: 'cambio', datos: { puesto: 0, sale: jv[0], entra: jv[9] } })],
    [v, 'enviarJugada', j(9, { tipo: 'cambio', datos: { puesto: 0, sale: jv[0], entra: jt[0] } })],
    // Correcciones
    [l, 'cambiarJugada', uuid(8, 1), { anulada: true }],
    [v, 'cambiarJugada', uuid(8, 1), { datos: turno(jv[0], { resultado: 'GO' }) }],
    [v, 'cambiarJugada', uuid(8, 1), { anulada: true }],
    [v, 'cambiarJugada', uuid(8, 1), { anulada: true }],
    [v, 'cambiarJugada', uuid(8, 1), { datos: turno(jl[3]) }],
    [v, 'cambiarJugada', uuid(8, 1), { media: 2 }],
    [admin, 'actualizar', 'jugadores', jv[0], { equipo_id: et }],
    [v, 'cambiarJugada', uuid(8, 1), { anulada: false }],
    // Plantel y equipos
    [v, 'insertar', 'jugadores', { liga_id: ids.liga, equipo_id: ev, nombre: 'Nuevo' }],
    [v, 'insertar', 'jugadores', { liga_id: ids.liga, equipo_id: el, nombre: 'Nuevo' }],
    [v, 'insertar', 'jugadores', { liga_id: ids.liga, equipo_id: ev, nombre: ' ' }],
    [v, 'insertar', 'jugadores', { equipo_id: ev, nombre: 'x', liga_id: ids.liga, activo: false }],
    [v, 'actualizar', 'jugadores', jv[2], { activo: false }],
    [v, 'actualizar', 'jugadores', jv[2], { equipo_id: el }],
    [v, 'actualizar', 'jugadores', jl[2], { activo: false }],
    [v, 'actualizar', 'equipos', ev, { nombre: 'Tigres' }],
    [v, 'actualizar', 'equipos', ev, { archivado: true }],
    [v, 'actualizar', 'equipos', el, { nombre: 'x' }],
    [v, 'insertar', 'equipos', { liga_id: ids.liga, nombre: 'Otro' }],
    [admin, 'insertar', 'equipos', { liga_id: ids.liga, nombre: 'Otro' }],
    [v, 'quitar', 'jugadores', jv[2]],
    // Liga, miembros y temporadas
    [v, 'actualizar', 'ligas', ids.liga, { entradas: 5 }],
    [admin, 'actualizar', 'ligas', ids.liga, { entradas: 5, permite_robos: false }],
    [admin, 'actualizar', 'miembros', uuid(6, 1), { rol: 'lector' }],
    [admin, 'actualizar', 'miembros', uuid(6, 2), { rol: 'manager' }],
    [admin, 'actualizar', 'miembros', uuid(6, 2), { rol: 'manager', equipo_id: et }],
    [v, 'quitar', 'miembros', uuid(6, 2)],
    [admin, 'quitar', 'miembros', uuid(6, 1)],
    [v, 'actualizar', 'perfiles', v, { nombre: 'Pedro' }],
    [v, 'actualizar', 'perfiles', l, { nombre: 'x' }],
    [v, 'insertar', 'temporadas', { liga_id: ids.liga, nombre: 'x' }],
    [admin, 'insertar', 'temporadas', { id: uuid(2, 2), liga_id: ids.liga, nombre: 'Dos' }],
    [v, 'rpc', 'usar_temporada', { p_temporada: uuid(2, 2) }],
    [admin, 'rpc', 'usar_temporada', { p_temporada: uuid(2, 2) }],
    [v, 'rpc', 'crear_invitacion', { p_liga: ids.liga, p_rol: 'lector', p_equipo: null }],
    [admin, 'rpc', 'crear_invitacion', { p_liga: ids.liga, p_rol: 'manager', p_equipo: null }],
    [v, 'rpc', 'canjear_invitacion', { p_codigo: 'nada', p_nombre: 'x' }],
    [admin, 'rpc', 'crear_liga', { p_liga: 'x', p_modalidad: 'lento', p_nombre: 'x' }],
    // Calendario
    [v, 'insertar', 'juegos', juegoNuevo],
    [admin, 'insertar', 'juegos', { ...juegoNuevo, local_id: ev }],
    [admin, 'insertar', 'juegos', { ...juegoNuevo, local_id: null }],
    [admin, 'insertar', 'juegos', { ...juegoNuevo, estado: 'final' }],
    [admin, 'insertar', 'juegos', juegoNuevo],
    [admin, 'actualizar', 'juegos', nuevo, { cancha: 'La Nueva' }],
    [admin, 'actualizar', 'juegos', nuevo, { oficial_visitante: 7, oficial_local: 0 }],
    [admin, 'actualizar', 'juegos', ids.juego, { local_id: et }],
    [v, 'rpc', 'iniciar_juego', { p_juego: nuevo }],
    [v, 'insertar', 'alineaciones', alineacion(uuid(7, 8), ev, 0, [jv[3], jv[4]])],
    [v, 'insertar', 'alineaciones', alineacion(uuid(7, 7), ev, 1, [jv[3]])],
    [t, 'insertar', 'alineaciones', alineacion(uuid(7, 9), et, 1, [jl[3]])],
    [t, 'insertar', 'alineaciones', alineacion(uuid(7, 9), et, 1, [jt[3], jv[0]])],
    [
      v,
      'actualizar',
      'alineaciones',
      uuid(7, 8),
      { orden: orden([jv[5]]), lanzador_inicial: jv[5] },
    ],
    [l, 'actualizar', 'alineaciones', uuid(7, 8), { lanzador_inicial: jv[6] }],
    [v, 'actualizar', 'alineaciones', uuid(7, 1), { lanzador_inicial: jv[6] }],
    [t, 'rpc', 'iniciar_juego', { p_juego: nuevo }],
    [admin, 'insertar', 'anotadores', { juego_id: nuevo, equipo_id: ev, usuario_id: lector }],
    [admin, 'insertar', 'anotadores', { juego_id: nuevo, equipo_id: el, usuario_id: lector }],
    [l, 'rpc', 'reabrir_juego', { p_juego: ids.juego }],
    [t, 'rpc', 'cerrar_juego', { p_juego: ids.juego }],
    [v, 'rpc', 'cerrar_juego', { p_juego: ids.juego, p_ganador: jt[5] }],
    [v, 'rpc', 'cerrar_juego', { p_juego: ids.juego, p_ganador: jv[0], p_perdedor: jl[0] }],
    [v, 'enviarJugada', j(10)],
    [admin, 'enviarJugada', j(10, { datos: turno(jv[1]) })],
    [t, 'rpc', 'iniciar_juego', { p_juego: nuevo }],
    [t, 'rpc', 'iniciar_juego', { p_juego: nuevo }],
    [admin, 'rpc', 'reabrir_juego', { p_juego: ids.juego }],
    [t, 'rpc', 'cerrar_juego', { p_juego: nuevo }],
    [admin, 'rpc', 'reabrir_juego', { p_juego: ids.juego }],
    [v, 'rpc', 'borrar_programados', { p_temporada: ids.temporada, p_juego: null }],
    [admin, 'rpc', 'borrar_programados', { p_temporada: ids.temporada, p_juego: null }],
    [
      admin,
      'insertar',
      'juegos',
      { ...juegoNuevo, id: uuid(5, 10), local_id: null, rival_externo: 'Fuera' },
    ],
    [admin, 'rpc', 'borrar_programados', { p_temporada: ids.temporada, p_juego: uuid(5, 10) }],
  ];
}

const deFuera = (d) => {
  const [v] = d.ids.managers;
  const [jv] = d.ids.jugadores;
  const j = (n, resto) => jugadaDe(d, n, resto);
  return [
    [v, 'enviarJugada', j(1, { media: 1, datos: turno('externo:3') })],
    [v, 'enviarJugada', j(2, { media: 1, datos: turno('externo:11') })],
    [v, 'enviarJugada', j(3, { media: 1, datos: turno(jv[0]) })],
    [v, 'enviarJugada', j(4, { datos: turno('externo:3') })],
    [v, 'enviarJugada', j(5, { media: 1, tipo: 'lanzador', datos: { jugador_id: jv[2] } })],
    [v, 'enviarJugada', j(6, { media: 0, tipo: 'lanzador', datos: { jugador_id: jv[2] } })],
    [v, 'enviarJugada', j(7, { media: 1, tipo: 'fildeo', datos: { sucias: ['externo:1'] } })],
    [v, 'enviarJugada', j(8, { media: 1, tipo: 'fildeo', datos: { error_de: 'externo:1' } })],
    [d.ids.managers[1], 'enviarJugada', j(9, { media: 1, datos: turno('externo:3') })],
  ];
};

describe('mismas reglas que Postgres', () => {
  let db;
  beforeEach(async () => {
    db = await abrirBase();
  });
  afterEach(() => db.close());

  async function comparar(d, pasos) {
    await cargarDemo(db, d);
    const base = montar(d);
    const resultado = async (datos, metodo, argumentos) => {
      try {
        const valor = await datos[metodo](...argumentos);
        return metodo === 'rpc' && typeof valor === 'number' ? valor : 'bien';
      } catch (error) {
        return error.codigo ?? String(error);
      }
    };
    const vistos = new Set();
    for (const [i, [uid, metodo, ...argumentos]] of pasos.entries()) {
      const paso = `paso ${i + 1}: ${metodo} ${JSON.stringify(argumentos)}`;
      const enBase = await resultado(dePostgres(db, uid), metodo, argumentos);
      expect(await resultado(base.como(uid), metodo, argumentos), paso).toBe(enBase);
      vistos.add(enBase);
    }
    const enPostgres = {};
    for (const tabla of Object.keys(d.tablas)) {
      const { rows } = await db.query(`select to_jsonb(x) as fila from (select * from ${tabla}) x`);
      enPostgres[tabla] = rows.map((r) => r.fila);
    }
    // La hora sale de Postgres con segundos.
    for (const juego of enPostgres.juegos) juego.hora &&= juego.hora.slice(0, 5);
    expect(limpia(base.tablas())).toEqual(limpia(enPostgres));
    return vistos;
  }

  it('un guion largo da lo mismo paso a paso y deja las mismas tablas', async () => {
    const d = demo();
    const vistos = await comparar(d, guion(d));
    // El guion tiene que pasar por casi todos los rechazos, no solo por lo que sale bien.
    for (const codigo of [
      'bien',
      'sin_permiso',
      'pos_ocupada',
      'no_es_tu_mitad',
      'jugador_ajeno',
      'juego_no_en_vivo',
      'juego_no_programado',
      'juego_con_jugadas',
      'falta_alineacion',
      'equipo_ocupado',
      'codigo_invalido',
      'ya_hay_liga',
      'desconocido',
    ]) {
      expect(vistos, codigo).toContain(codigo);
    }
  });

  it('también con un rival de fuera', async () => {
    const d = demo((tablas) => {
      Object.assign(tablas.juegos[0], { local_id: null, rival_externo: 'Los de Fuera' });
      tablas.alineaciones.pop();
    });
    await comparar(d, deFuera(d));
  });
});
