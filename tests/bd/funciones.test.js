import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { abrirBase, cargarDemo, como } from './apoyo-bd.js';

let db;
let ids;
const NUEVA = uuid(9, 901);
const OTRO_JUEGO = uuid(5, 2);

beforeEach(async () => {
  const demo = ligaDemo({ equipos: 3 });
  ids = demo.ids;
  // Un segundo juego programado, del equipo 1 contra el 3.
  demo.tablas.juegos.push({
    ...demo.tablas.juegos[0],
    id: OTRO_JUEGO,
    local_id: ids.equipos[2],
  });
  db = await abrirBase();
  await cargarDemo(db, demo);
  await db.query('insert into auth.users (id) values ($1)', [NUEVA]);
});
afterEach(() => db.close());

const rpc = async (quien, llamada, parametros = []) =>
  (await como(db, quien, `select ${llamada} as valor`, parametros)).rows[0].valor;
const falla = (promesa, message) => expect(promesa).rejects.toMatchObject({ message });
const juego = async (id = ids.juego) =>
  (await db.query('select * from juegos where id = $1', [id])).rows[0];

const iniciar = (quien, id = ids.juego) => rpc(quien, 'iniciar_juego($1)', [id]);
const cerrar = (quien, ...lanzadores) =>
  rpc(quien, 'cerrar_juego($1, $2, $3)', [ids.juego, lanzadores[0] ?? null, lanzadores[1] ?? null]);
const reabrir = (quien, id = ids.juego) => rpc(quien, 'reabrir_juego($1)', [id]);

const anotar = (id = uuid(8, 1)) =>
  db
    .query(`select set_config('request.jwt.claims', $1, false)`, [
      JSON.stringify({ sub: ids.admin }),
    ])
    .then(() =>
      db.query(
        `insert into jugadas (id, juego_id, equipo_id, media, pos, tipo) values ($1, $2, $3, 0, 1, 'fin_media')`,
        [id, ids.juego, ids.equipos[0]],
      ),
    );

describe('entrar a la liga', () => {
  const invitar = (rol, equipo = null) =>
    rpc(ids.admin, 'crear_invitacion($1, $2, $3)', [ids.liga, rol, equipo]);
  const canjear = (quien, codigo) => rpc(quien, "canjear_invitacion($1, 'Persona')", [codigo]);

  it('un código sirve una sola vez y da el rol que dice', async () => {
    const codigo = await invitar('manager', ids.equipos[2]);
    expect(codigo).toMatch(/^[0-9a-f]{32}$/);
    const guardada = (await db.query('select codigo_hash from invitaciones')).rows[0];
    expect(guardada.codigo_hash).not.toContain(codigo);
    expect(await canjear(NUEVA, codigo)).toBe(ids.liga);
    const { rows } = await db.query('select rol, equipo_id from miembros where usuario_id = $1', [
      NUEVA,
    ]);
    expect(rows).toEqual([{ rol: 'manager', equipo_id: ids.equipos[2] }]);
    const otra = uuid(9, 902);
    await db.query('insert into auth.users (id) values ($1)', [otra]);
    await falla(canjear(otra, codigo), 'codigo_invalido');
  });

  it('vencido, inventado o de quien ya está adentro no sirve', async () => {
    const codigo = await invitar('lector');
    await falla(canjear(ids.lector, codigo), 'ya_es_miembro');
    await db.query("update invitaciones set vence = now() - interval '1 minute'");
    await falla(canjear(NUEVA, codigo), 'codigo_invalido');
    await falla(canjear(NUEVA, 'inventado'), 'codigo_invalido');
  });

  it('solo el administrador invita; con equipo solo si es manager', async () => {
    await falla(
      rpc(ids.managers[0], "crear_invitacion($1, 'admin', null)", [ids.liga]),
      'sin_permiso',
    );
    await expect(invitar('manager')).rejects.toMatchObject({ code: '23514' });
  });

  it('la liga se crea una sola vez', async () => {
    const crear = (quien) => rpc(quien, "crear_liga('Mi Liga', 'rapido', 'Ana')");
    await falla(crear(NUEVA), 'ya_hay_liga');
    const vacia = await abrirBase();
    await vacia.query('insert into auth.users (id) values ($1)', [NUEVA]);
    await como(vacia, NUEVA, "select crear_liga('Mi Liga', 'rapido', 'Ana')");
    const { rows } = await vacia.query(
      'select l.modalidad, m.rol, t.actual from ligas l, miembros m, temporadas t',
    );
    expect(rows).toEqual([{ modalidad: 'rapido', rol: 'admin', actual: true }]);
    await vacia.close();
  });
});

describe('vida de un juego', () => {
  it('empieza con las dos alineaciones y copia las reglas de la liga', async () => {
    await falla(iniciar(ids.lector), 'sin_permiso');
    await falla(iniciar(ids.managers[2]), 'sin_permiso');
    await iniciar(ids.managers[1]);
    expect(await juego()).toMatchObject({
      estado: 'en_vivo',
      reglas: { modalidad: 'lento', permite_robos: true, entradas: 7 },
    });
    await db.query('update ligas set entradas = 5');
    expect((await juego()).reglas.entradas).toBe(7);
    await falla(iniciar(ids.managers[0]), 'juego_no_programado');
  });

  it('cambiar los equipos borra lo preparado y vuelve a pedir alineación', async () => {
    await como(
      db,
      ids.admin,
      'insert into anotadores (juego_id, equipo_id, usuario_id) values ($1, $2, $3)',
      [ids.juego, ids.equipos[0], ids.lector],
    );
    const cambiar = 'update juegos set local_id = $1 where id = $2';
    await como(db, ids.admin, cambiar, [ids.equipos[2], ids.juego]);
    expect((await db.query('select 1 from alineaciones')).rows).toEqual([]);
    expect((await db.query('select 1 from anotadores')).rows).toEqual([]);
    const guardar = (lado, equipo) =>
      como(
        db,
        ids.managers[equipo],
        `insert into alineaciones (juego_id, equipo_id, lado, orden, lanzador_inicial)
         values ($1, $2, $3, $4, $5)`,
        [
          ids.juego,
          ids.equipos[equipo],
          lado,
          JSON.stringify([{ jugador_id: ids.jugadores[equipo][0], posicion: 'P' }]),
          ids.jugadores[equipo][0],
        ],
      );
    await falla(iniciar(ids.admin), 'falta_alineacion');
    await guardar(0, 0);
    await falla(iniciar(ids.admin), 'falta_alineacion');
    await guardar(1, 2);
    await iniciar(ids.admin);
    await falla(como(db, ids.admin, cambiar, [ids.equipos[1], ids.juego]), 'juego_no_programado');
  });

  it('cerrar acepta solo lanzadores del juego', async () => {
    await iniciar(ids.admin);
    await falla(cerrar(ids.managers[2]), 'sin_permiso');
    await falla(cerrar(ids.managers[0], ids.jugadores[2][0]), 'jugador_ajeno');
    await falla(cerrar(ids.managers[0], null, ids.jugadores[2][0]), 'jugador_ajeno');
    await cerrar(ids.managers[0], ids.jugadores[0][0], ids.jugadores[1][0]);
    expect(await juego()).toMatchObject({
      estado: 'final',
      lanzador_ganador: ids.jugadores[0][0],
      lanzador_perdedor: ids.jugadores[1][0],
    });
    await falla(cerrar(ids.managers[0]), 'juego_no_en_vivo');
  });

  it('un equipo no tiene dos juegos en vivo, tampoco al reabrir', async () => {
    await iniciar(ids.admin);
    await db.query(
      `insert into alineaciones (liga_id, juego_id, equipo_id, lado, orden, lanzador_inicial)
       select liga_id, $1, equipo_id, lado, orden, lanzador_inicial from alineaciones where lado = 0`,
      [OTRO_JUEGO],
    );
    await db.query(
      `insert into alineaciones (juego_id, equipo_id, lado, orden, lanzador_inicial)
       values ($1, $2, 1, $3, $4)`,
      [
        OTRO_JUEGO,
        ids.equipos[2],
        JSON.stringify([{ jugador_id: ids.jugadores[2][0] }]),
        ids.jugadores[2][0],
      ],
    );
    await falla(iniciar(ids.admin, OTRO_JUEGO), 'equipo_ocupado');
    await cerrar(ids.admin);
    await iniciar(ids.admin, OTRO_JUEGO);
    await falla(reabrir(ids.admin), 'equipo_ocupado');
    await falla(reabrir(ids.managers[0]), 'sin_permiso');
    await falla(reabrir(ids.admin, OTRO_JUEGO), 'juego_no_final');
  });

  it('el marcador oficial sobrevive a cerrar y reabrir', async () => {
    await iniciar(ids.admin);
    await como(
      db,
      ids.admin,
      `update juegos set oficial_visitante = 7, oficial_local = 0, motivo_oficial = 'Forfeit'
       where id = $1`,
      [ids.juego],
    );
    await cerrar(ids.managers[0]);
    await reabrir(ids.admin);
    expect(await juego()).toMatchObject({
      estado: 'en_vivo',
      oficial_visitante: 7,
      oficial_local: 0,
      motivo_oficial: 'Forfeit',
    });
  });
});

describe('temporadas', () => {
  it('borrar los programados respeta todo juego con jugadas', async () => {
    const borrar = (quien, uno = null) =>
      rpc(quien, 'borrar_programados($1, $2)', [ids.temporada, uno]);
    await falla(borrar(ids.managers[0]), 'sin_permiso');
    await iniciar(ids.admin);
    await anotar();
    // Aunque alguien lo devuelva a programado a mano, lo anotado no se pierde.
    await db.query("update juegos set estado = 'programado' where id = $1", [ids.juego]);
    expect(await borrar(ids.admin, ids.juego)).toBe(0);
    expect(await borrar(ids.admin)).toBe(1);
    expect(await juego()).toBeTruthy();
    expect(await juego(OTRO_JUEGO)).toBeUndefined();
  });

  it('una sola temporada queda como actual', async () => {
    const nueva = uuid(2, 2);
    await como(db, ids.admin, "insert into temporadas (id, liga_id, nombre) values ($1, $2, 'B')", [
      nueva,
      ids.liga,
    ]);
    await falla(rpc(ids.managers[0], 'usar_temporada($1)', [nueva]), 'sin_permiso');
    await rpc(ids.admin, 'usar_temporada($1)', [nueva]);
    const { rows } = await db.query('select id from temporadas where actual');
    expect(rows).toEqual([{ id: nueva }]);
  });
});

it('las funciones internas no se pueden llamar', async () => {
  for (const llamada of [
    `juega_en('${ids.juego}', '${ids.equipos[0]}', 'x')`,
    `exigir_equipos_libres('${ids.juego}', '${ids.equipos[0]}', '${ids.equipos[1]}')`,
  ]) {
    await expect(rpc(ids.admin, llamada)).rejects.toMatchObject({ code: '42501' });
  }
  for (const llamada of ["crear_liga('a', 'lento', 'b')", `es_miembro('${ids.liga}')`]) {
    await expect(rpc(null, llamada)).rejects.toMatchObject({ code: '42501' });
  }
});
