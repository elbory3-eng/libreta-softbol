import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const MIGRACIONES = new URL('../../supabase/migrations/', import.meta.url);

/** Base nueva en memoria. `hasta` limita las migraciones, por ejemplo '0001'. */
export async function abrirBase({ hasta = '9999' } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(new URL('./preludio.sql', import.meta.url), 'utf8'));
  const archivos = readdirSync(MIGRACIONES)
    .filter((nombre) => nombre.endsWith('.sql') && nombre.slice(0, 4) <= hasta)
    .sort();
  for (const nombre of archivos) {
    await db.exec(readFileSync(new URL(nombre, MIGRACIONES), 'utf8'));
  }
  return db;
}

/** Carga la liga de prueba saltándose los permisos. */
export async function cargarDemo(db, demo) {
  for (const { id, correo } of demo.usuarios) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, correo]);
  }
  for (const [tabla, filas] of Object.entries(demo.tablas)) {
    if (!filas.length) continue;
    const columnas = Object.keys(filas[0]).join(', ');
    await db.query(
      `insert into public.${tabla} (${columnas}) select ${columnas}
       from jsonb_populate_recordset(null::public.${tabla}, $1::text::jsonb)`,
      [JSON.stringify(filas)],
    );
  }
}

/** Corre una consulta como esa persona (rol authenticated) o, con null, como anon. */
export async function como(db, usuarioId, sql, parametros = []) {
  return db.transaction(async (tx) => {
    const claims = usuarioId ? JSON.stringify({ sub: usuarioId, role: 'authenticated' }) : '';
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.exec(`set local role ${usuarioId ? 'authenticated' : 'anon'}`);
    return tx.query(sql, parametros);
  });
}
