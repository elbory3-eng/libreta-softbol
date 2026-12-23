import { afterEach, beforeEach, expect, it } from 'vitest';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { abrirBase, cargarDemo } from './apoyo-bd.js';

let db;
let demo;
beforeEach(async () => {
  // Siempre solo la primera migración: aquí se prueba el esquema, no los permisos.
  db = await abrirBase({ hasta: '0001' });
  demo = ligaDemo();
  await cargarDemo(db, demo);
});
afterEach(() => db.close());

const falla = (promesa, detalle) => expect(promesa).rejects.toMatchObject(detalle);

it('crea todas las tablas', async () => {
  const { rows } = await db.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  expect(rows.map((r) => r.table_name)).toEqual([
    'alineaciones',
    'anotadores',
    'equipos',
    'invitaciones',
    'juegos',
    'jugadas',
    'jugadas_historial',
    'jugadores',
    'ligas',
    'miembros',
    'perfiles',
    'temporadas',
  ]);
});

it('no acepta dos jugadas en el mismo lugar', async () => {
  const { ids } = demo;
  const guardar = (n, pos) =>
    db.query(
      `insert into jugadas (id, liga_id, juego_id, equipo_id, media, pos, tipo)
       values ($1, $2, $3, $4, 0, $5, 'fin_media')`,
      [uuid(8, n), ids.liga, ids.juego, ids.equipos[0], pos],
    );
  await guardar(1, 1);
  await guardar(2, 1.5);
  await falla(guardar(3, 1), { code: '23505', constraint: 'jugadas_pos_unica' });
});

it('no mezcla equipos de otra liga', async () => {
  const otraLiga = uuid(1, 2);
  const deFuera = uuid(3, 99);
  await db.query("insert into ligas (id, nombre) values ($1, 'Otra')", [otraLiga]);
  await db.query("insert into equipos (id, liga_id, nombre) values ($1, $2, 'Ajeno')", [
    deFuera,
    otraLiga,
  ]);
  await falla(
    db.query(
      `insert into juegos (liga_id, temporada_id, fecha, visitante_id, local_id)
       values ($1, $2, '2026-12-27', $3, $4)`,
      [demo.ids.liga, demo.ids.temporada, demo.ids.equipos[0], deFuera],
    ),
    { code: '23503' },
  );
});

it('una sola temporada actual por liga', async () => {
  await falla(
    db.query("insert into temporadas (liga_id, nombre, actual) values ($1, 'Otra', true)", [
      demo.ids.liga,
    ]),
    { code: '23505', constraint: 'temporadas_una_actual' },
  );
});

it('el marcador oficial exige motivo y los dos números', async () => {
  const poner = (v, l, motivo) =>
    db.query(
      'update juegos set oficial_visitante = $1, oficial_local = $2, motivo_oficial = $3 where id = $4',
      [v, l, motivo, demo.ids.juego],
    );
  await falla(poner(7, 0, null), { code: '23514', constraint: 'juegos_oficial' });
  await falla(poner(7, 0, '  '), { constraint: 'juegos_oficial' });
  await falla(poner(7, null, 'No se presentó'), { constraint: 'juegos_oficial' });
  await poner(7, 0, 'No se presentó');
});
