import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { abrirBase, cargarDemo, como } from './apoyo-bd.js';

let db;
let ids;
let n;

/** Abre una base con la liga de prueba; `cambiar` ajusta las tablas antes de cargarlas. */
async function empezar(cambiar = () => undefined, opciones = {}) {
  await db?.close();
  const demo = ligaDemo({ equipos: 3, estado: 'en_vivo', ...opciones });
  ids = demo.ids;
  cambiar(demo.tablas, demo);
  db = await abrirBase();
  await cargarDemo(db, demo);
}

beforeEach(async () => {
  n = 0;
  await empezar();
});
afterEach(async () => {
  await db.close();
  db = null;
});

const visita = () => ids.managers[0];
const local = () => ids.managers[1];
const deVisita = (i) => ids.jugadores[0][i];
const deLocal = (i) => ids.jugadores[1][i];
const TERCERO = 2;

const turno = (bateador_id, resto) => ({
  resultado: 'K',
  bateador_id,
  movs: [[0, 0]],
  impulsadas: 0,
  ...resto,
});

async function anotar(quien, { equipo = 0, media = 0, tipo = 'turno', datos, pos }) {
  n += 1;
  const id = uuid(8, n);
  await como(
    db,
    quien,
    `insert into jugadas (id, juego_id, equipo_id, media, pos, tipo, datos)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, ids.juego, ids.equipos[equipo], media, pos ?? n, tipo, JSON.stringify(datos ?? {})],
  );
  return id;
}

const todas = async (tabla) => (await db.query(`select * from ${tabla} order by 1`)).rows;
const falla = (promesa, message) => expect(promesa).rejects.toMatchObject({ message });
const negado = (promesa) => expect(promesa).rejects.toMatchObject({ code: '42501' });
const afectadas = async (...args) => (await como(db, ...args)).affectedRows;

describe('quién anota qué', () => {
  it('cada manager anota su bateo y su defensa', async () => {
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    await anotar(local(), {
      equipo: 1,
      tipo: 'fildeo',
      datos: { jugada_id: id, outs: [{ asisten: [deLocal(3)], saca: deLocal(1) }] },
    });
    await anotar(local(), { equipo: 1, tipo: 'lanzador', datos: { jugador_id: deLocal(4) } });
    await anotar(local(), { equipo: 1, media: 1, datos: turno(deLocal(0)) });
    const filas = await todas('jugadas');
    expect(filas).toHaveLength(4);
    expect(filas[0]).toMatchObject({ creada_por: visita(), liga_id: ids.liga, anulada: false });
  });

  it('la mitad ajena se rechaza', async () => {
    await falla(anotar(visita(), { media: 1, datos: turno(deVisita(0)) }), 'no_es_tu_mitad');
    await falla(anotar(visita(), { media: 1, tipo: 'fin_media' }), 'no_es_tu_mitad');
    await falla(
      anotar(visita(), { tipo: 'lanzador', datos: { jugador_id: deVisita(1) } }),
      'no_es_tu_mitad',
    );
    await falla(
      anotar(local(), { equipo: 1, tipo: 'corredor', datos: { jugador_id: deLocal(1) } }),
      'no_es_tu_mitad',
    );
  });

  it('rival, lector, otro equipo, extraño y anónimo no escriben nada', async () => {
    const extrano = uuid(9, 900);
    await db.query('insert into auth.users (id) values ($1)', [extrano]);
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    const antes = await todas('jugadas');
    for (const quien of [local(), ids.lector, ids.managers[TERCERO], extrano, null]) {
      await negado(anotar(quien, { datos: turno(deVisita(1)) }));
      await negado(como(db, quien, 'delete from jugadas where id = $1', [id]));
    }
    for (const quien of [local(), ids.lector, ids.managers[TERCERO], extrano]) {
      expect(await afectadas(quien, 'update jugadas set anulada = true where id = $1', [id])).toBe(
        0,
      );
    }
    await negado(como(db, null, 'update jugadas set anulada = true where id = $1', [id]));
    expect(await todas('jugadas')).toEqual(antes);

    // Ni el extraño ni el anónimo ven una sola fila de la liga.
    for (const tabla of ['ligas', 'equipos', 'jugadores', 'juegos', 'jugadas', 'miembros']) {
      expect((await como(db, extrano, `select * from ${tabla}`)).rows).toEqual([]);
      await negado(como(db, null, `select * from ${tabla}`));
    }
    expect((await como(db, ids.lector, 'select * from jugadas')).rows).toHaveLength(1);
  });

  it('el administrador anota por los dos y el suplente solo donde lo autorizan', async () => {
    await anotar(ids.admin, { datos: turno(deVisita(0)) });
    await anotar(ids.admin, { equipo: 1, media: 1, datos: turno(deLocal(0)) });
    await negado(
      como(
        db,
        visita(),
        'insert into anotadores (juego_id, equipo_id, usuario_id) values ($1, $2, $3)',
        [ids.juego, ids.equipos[0], ids.lector],
      ),
    );
    await como(
      db,
      ids.admin,
      'insert into anotadores (juego_id, equipo_id, usuario_id) values ($1, $2, $3)',
      [ids.juego, ids.equipos[0], ids.lector],
    );
    await anotar(ids.lector, { datos: turno(deVisita(1)) });
    await negado(anotar(ids.lector, { equipo: 1, media: 1, datos: turno(deLocal(1)) }));
  });

  it('nadie escoge autor, liga, lugar ni estado a mano', async () => {
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    for (const cambio of [
      'creada_por = null',
      'media = 2',
      'pos = 9',
      "tipo = 'fin_media'",
      `equipo_id = '${ids.equipos[1]}'`,
    ]) {
      await negado(como(db, visita(), `update jugadas set ${cambio} where id = $1`, [id]));
    }
    for (const cambio of ["estado = 'final'", 'reglas = null', 'lanzador_ganador = null']) {
      await negado(como(db, ids.admin, `update juegos set ${cambio} where id = $1`, [ids.juego]));
    }
    expect(
      await afectadas(visita(), 'update juegos set oficial_visitante = 9, oficial_local = 0', []),
    ).toBe(0);
  });

  it('con el juego programado no se anota; final, solo el administrador', async () => {
    await db.query("update juegos set estado = 'programado'");
    await falla(anotar(visita(), { datos: turno(deVisita(0)) }), 'juego_no_en_vivo');
    await db.query("update juegos set estado = 'final'");
    await falla(anotar(visita(), { datos: turno(deVisita(0)) }), 'juego_no_en_vivo');
    await anotar(ids.admin, { datos: turno(deVisita(0)) });
  });
});

describe('jugadores ajenos', () => {
  it('se rechazan en cualquier clave que lleve un jugador', async () => {
    const bien = turno(deVisita(0));
    const enTurno = [
      turno(deLocal(0)),
      turno(ids.jugadores[TERCERO][0]),
      turno('no-es-un-uuid'),
      { ...bien, error_de: deLocal(1) },
    ];
    for (const datos of enTurno) await falla(anotar(visita(), { datos }), 'jugador_ajeno');
    await falla(
      anotar(visita(), { tipo: 'corredor', datos: { accion: 'SB', jugador_id: deLocal(0) } }),
      'jugador_ajeno',
    );
    const cambio = { puesto: 0, sale: deVisita(0), entra: deVisita(9) };
    for (const datos of [
      { ...cambio, sale: deLocal(0) },
      { ...cambio, entra: deLocal(0) },
    ]) {
      await falla(anotar(visita(), { tipo: 'cambio', datos }), 'jugador_ajeno');
    }
    for (const datos of [
      { error_de: deVisita(1) },
      { outs: [{ asisten: [], saca: deVisita(1) }] },
      { outs: [{ asisten: [deLocal(1), deVisita(1)], saca: deLocal(1) }] },
      { outs: [{ asisten: 'nadie', saca: deLocal(1) }] },
      { outs: 'no es lista' },
      { outs: ['no es objeto'] },
      { sucias: [deLocal(1)] },
      { sucias: 'no es lista' },
    ]) {
      const intento = anotar(local(), { equipo: 1, tipo: 'fildeo', datos });
      await falla(intento, 'jugador_ajeno');
    }
    expect(await todas('jugadas')).toEqual([]);
    await anotar(local(), { equipo: 1, tipo: 'fildeo', datos: { sucias: [deVisita(3)] } });
  });

  it('en la alineación tampoco entran', async () => {
    const orden = (id) => JSON.stringify([{ jugador_id: id, posicion: 'P' }]);
    const guardar = (id, lanzador) =>
      como(
        db,
        visita(),
        'update alineaciones set orden = $1, lanzador_inicial = $2 where juego_id = $3 and lado = 0',
        [orden(id), lanzador, ids.juego],
      );
    await falla(guardar(deLocal(0), deVisita(0)), 'jugador_ajeno');
    await falla(guardar(deVisita(0), deLocal(0)), 'jugador_ajeno');
    await guardar(deVisita(4), deVisita(4));
    expect(
      await afectadas(visita(), 'update alineaciones set lanzador_inicial = lanzador_inicial', []),
    ).toBe(1);
    await anotar(visita(), { datos: turno(deVisita(4)) });
    await falla(guardar(deVisita(5), deVisita(5)), 'juego_con_jugadas');
  });
});

describe('correcciones', () => {
  it('corregir y anular dejan rastro, aunque el jugador ya sea de otro equipo', async () => {
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    // Lo pasan a otro equipo, y después alguien borra su puesto en la alineación.
    await db.query('update jugadores set equipo_id = $1 where id = $2', [
      ids.equipos[TERCERO],
      deVisita(0),
    ]);
    const nuevos = turno(deVisita(0), { resultado: 'GO' });
    await como(db, visita(), 'update jugadas set datos = $1 where id = $2', [
      JSON.stringify(nuevos),
      id,
    ]);
    await como(db, ids.admin, 'update jugadas set anulada = true where id = $1', [id]);
    const rastro = await todas('jugadas_historial');
    expect(rastro).toHaveLength(2);
    expect(rastro[0]).toMatchObject({ por: visita(), anulada_antes: false });
    expect(rastro[0].datos_antes.resultado).toBe('K');
    expect(rastro[1]).toMatchObject({ por: ids.admin, anulada_antes: false });
    expect(rastro[1].datos_antes.resultado).toBe('GO');
    await negado(como(db, ids.admin, 'delete from jugadas_historial'));
    await negado(como(db, ids.admin, "update jugadas_historial set datos_antes = '{}'"));
  });

  it('guardar lo mismo no ensucia el historial y siempre avisa que el juego cambió', async () => {
    const antes = (await todas('juegos'))[0].actualizado;
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    await como(db, visita(), 'update jugadas set datos = datos where id = $1', [id]);
    expect(await todas('jugadas_historial')).toEqual([]);
    expect((await todas('juegos'))[0].actualizado > antes).toBe(true);
  });

  it('se sigue leyendo el nombre de quien anotó y ya no es miembro', async () => {
    const nombres = async (quien) =>
      (await como(db, quien, 'select nombre from perfiles where id = $1', [visita()])).rows;
    const id = await anotar(local(), { equipo: 1, media: 1, datos: turno(deLocal(0)) });
    await como(db, ids.admin, 'delete from miembros where usuario_id = $1', [visita()]);
    expect(await nombres(local())).toEqual([]);
    await db.query(
      `insert into jugadas_historial (jugada_id, liga_id, juego_id, datos_antes, anulada_antes, por)
       values ($1, $2, $3, '{}', false, $4)`,
      [id, ids.liga, ids.juego, visita()],
    );
    expect(await nombres(local())).toEqual([{ nombre: 'Manager 1' }]);
  });
});

describe('plantel, liga y miembros', () => {
  it('el manager cuida solo su equipo; nadie borra jugadores', async () => {
    const crear = (quien, equipo) =>
      como(
        db,
        quien,
        "insert into jugadores (liga_id, equipo_id, nombre) values ($1, $2, 'Nuevo')",
        [ids.liga, ids.equipos[equipo]],
      );
    await crear(visita(), 0);
    await negado(crear(visita(), 1));
    await negado(crear(ids.lector, 0));
    const pasar = 'update jugadores set equipo_id = $1 where id = $2';
    await negado(como(db, visita(), pasar, [ids.equipos[1], deVisita(0)]));
    expect(await afectadas(visita(), pasar, [ids.equipos[0], deLocal(0)])).toBe(0);
    await negado(como(db, ids.admin, 'delete from jugadores'));
    await negado(como(db, ids.admin, 'delete from equipos'));
  });

  it('un manager cambia el nombre de su equipo, pero no lo archiva', async () => {
    const id = [ids.equipos[0]];
    await como(db, visita(), "update equipos set nombre = 'Tigres' where id = $1", id);
    const archivar = 'update equipos set archivado = true where id = $1';
    await falla(como(db, visita(), archivar, id), 'sin_permiso');
    await como(db, ids.admin, archivar, id);
  });

  it('solo el administrador toca reglas y miembros, y nunca a sí mismo', async () => {
    const reglas = 'update ligas set entradas = 5';
    expect(await afectadas(visita(), reglas, [])).toBe(0);
    expect(await afectadas(ids.admin, reglas, [])).toBe(1);
    const ascender = "update miembros set rol = 'admin', equipo_id = null where usuario_id = $1";
    expect(await afectadas(visita(), ascender, [visita()])).toBe(0);
    expect(
      await afectadas(ids.admin, 'delete from miembros where usuario_id = $1', [ids.admin]),
    ).toBe(0);
    expect(await afectadas(ids.admin, ascender, [visita()])).toBe(1);
  });

  it('las invitaciones se leen por columnas y sin la huella', async () => {
    const sql =
      'select id, liga_id, rol, equipo_id, vence, usada_por, usada, creada from invitaciones';
    await como(db, ids.admin, "select crear_invitacion($1, 'lector', null)", [ids.liga]);
    expect((await como(db, ids.admin, sql)).rows).toHaveLength(1);
    expect((await como(db, visita(), sql)).rows).toEqual([]);
    await negado(como(db, ids.admin, 'select * from invitaciones'));
    await negado(como(db, ids.admin, 'select codigo_hash from invitaciones'));
  });

  it('cada quien sube fotos solo de su equipo', async () => {
    const subir = (quien, equipo) =>
      como(db, quien, "insert into storage.objects (bucket_id, name) values ('imagenes', $1)", [
        `${ids.liga}/${ids.equipos[equipo]}/${quien}.jpg`,
      ]);
    await subir(visita(), 0);
    await negado(subir(visita(), 1));
    await negado(subir(ids.lector, 0));
    expect((await como(db, ids.lector, 'select name from storage.objects')).rows).toHaveLength(1);
  });
});

describe('rival de fuera', () => {
  beforeEach(() =>
    empezar((tablas) => {
      Object.assign(tablas.juegos[0], { local_id: null, rival_externo: 'Los de Fuera' });
      tablas.alineaciones.pop();
    }),
  );

  it('el manager anota las dos mitades, con jugadores de relleno solo en la del rival', async () => {
    await anotar(visita(), { datos: turno(deVisita(0)) });
    const id = await anotar(visita(), { media: 1, datos: turno('externo:3') });
    await anotar(visita(), {
      media: 1,
      tipo: 'corredor',
      datos: { accion: 'SB', jugador_id: 'externo:10', desde: 1 },
    });
    await anotar(visita(), {
      media: 1,
      tipo: 'fildeo',
      datos: { jugada_id: id, error_de: deVisita(2), sucias: ['externo:3'] },
    });
    await anotar(visita(), { media: 1, tipo: 'lanzador', datos: { jugador_id: deVisita(5) } });
    for (const intento of [
      { datos: turno('externo:3') },
      { media: 1, datos: turno('externo:11') },
      { media: 1, datos: turno(deVisita(0)) },
      { media: 1, tipo: 'fildeo', datos: { error_de: 'externo:3' } },
      { media: 1, tipo: 'fildeo', datos: { sucias: [deVisita(1)] } },
    ]) {
      await falla(anotar(visita(), intento), 'jugador_ajeno');
    }
    await falla(
      anotar(visita(), { tipo: 'lanzador', datos: { jugador_id: deVisita(5) } }),
      'no_es_tu_mitad',
    );
    await negado(anotar(local(), { equipo: 1, media: 1, datos: turno(deLocal(0)) }));
  });
});

describe('lo que leen las pantallas', () => {
  const leer = (quien, sql, params) => como(db, quien, sql, params).then((r) => r.rows);

  it('manager, lector y admin ven quién cambió una jugada, las alineaciones y los nombres', async () => {
    const id = await anotar(visita(), { datos: turno(deVisita(0)) });
    await como(db, visita(), 'update jugadas set anulada = true where id = $1', [id]);
    for (const quien of [local(), ids.lector, ids.admin]) {
      for (const [columna, valor] of [
        ['juego_id', ids.juego],
        ['jugada_id', id],
      ]) {
        const cambios = await leer(
          quien,
          `select * from jugadas_historial where ${columna} = $1 order by cuando, id`,
          [valor],
        );
        expect(cambios).toMatchObject([{ jugada_id: id, por: visita(), anulada_antes: false }]);
      }
      const suyas = await leer(quien, 'select * from alineaciones where liga_id = $1 order by id', [
        ids.liga,
      ]);
      expect(suyas).toHaveLength(2);
      const nombres = await leer(quien, 'select * from perfiles order by id');
      expect(nombres.map((p) => p.id)).toEqual(expect.arrayContaining([visita(), local()]));
    }
  });
});
