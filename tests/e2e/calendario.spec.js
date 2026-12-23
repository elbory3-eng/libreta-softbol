import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { uuid } from '../apoyo/liga-demo.js';
import { MARCA, abrirComo, leerBase, sembrar } from './apoyo.js';

const cambiarBase = (page, fn, dato) =>
  page.evaluate(
    ([clave, cuerpo, valor]) => {
      const base = JSON.parse(localStorage.getItem(clave));
      new Function('t', 'valor', cuerpo)(base.tablas, valor);
      localStorage.setItem(clave, JSON.stringify(base));
    },
    [MARCA, fn, dato],
  );

test('de noche en Santo Domingo se propone la fecha de hoy', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.admin, '#/calendario');
  await page.clock.setFixedTime(new Date('2026-12-24T00:30:00Z'));
  await page.getByRole('button', { name: 'Agregar juego' }).click();
  await expect(page.getByLabel('Fecha')).toHaveValue('2026-12-23');
});

test('el administrador crea, edita y borra un juego', async ({ context }) => {
  const demo = await sembrar(context, { equipos: 3 });
  const page = await abrirComo(context, demo.ids.admin, '#/calendario');
  await page.getByRole('button', { name: 'Agregar juego' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Fecha').fill('2027-01-10');
  await hoja.getByLabel('Hora').fill('16:30');
  await hoja.getByLabel('Visitante').selectOption({ label: 'Equipo 3' });
  await hoja.getByLabel('Local').selectOption({ label: 'Equipo 3' });
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja.getByRole('alert')).toHaveText('Un equipo no puede jugar contra sí mismo.');
  await hoja.getByLabel('Local').selectOption({ label: 'Rival fuera de la liga' });
  await hoja.getByLabel('Nombre del rival').fill('Los Vecinos');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja).toHaveCount(0);
  const nuevo = page.getByRole('group', { name: 'Equipo 3 en Los Vecinos' });
  await expect(nuevo).toContainText('16:30');
  await expect(page.getByRole('heading', { name: 'domingo 10/01/2027' })).toBeVisible();

  // Cambiar los equipos avisa antes: se pierden las alineaciones del juego.
  await page.getByRole('button', { name: 'Editar Equipo 1 en Equipo 2' }).click();
  await hoja.getByLabel('Local').selectOption({ label: 'Equipo 3' });
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja.getByText(/se borran las alineaciones/)).toBeVisible();
  expect((await leerBase(page)).tablas.alineaciones).toHaveLength(2);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('group', { name: 'Equipo 1 en Equipo 3' })).toBeVisible();
  expect((await leerBase(page)).tablas.alineaciones).toHaveLength(0);

  await nuevo.getByRole('button', { name: 'Borrar' }).click();
  await nuevo.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await expect(nuevo).toHaveCount(0);
  await page.getByRole('link', { name: /Equipo 1 en Equipo 3/ }).click();
  await expect(page).toHaveURL(new RegExp(`#/juego/${demo.ids.juego}$`));
});

test('genera la temporada con vista previa y sin repetir parejas', async ({ context }) => {
  const demo = await sembrar(context, { equipos: 4 });
  const page = await abrirComo(context, demo.ids.admin, '#/calendario');
  await page.getByRole('button', { name: 'Nueva temporada' }).click();
  await page.getByLabel('Nombre de la temporada').fill('Verano');
  await page.getByRole('button', { name: 'Crear temporada' }).click();
  await expect(page.getByLabel('Temporada', { exact: true })).toContainText('Verano (actual)');
  await expect(page.getByText('No hay juegos programados.')).toBeVisible();

  await page.getByRole('button', { name: 'Generar temporada' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Primera fecha').fill('2027-01-01');
  await hoja.getByLabel('Dom').uncheck();
  await expect(hoja.getByRole('status').first()).toContainText('Elige al menos un día');
  await hoja.getByLabel('Sáb').check();
  await expect(hoja).toContainText('6 juegos en 3 jornadas, hasta el sábado 16/01/2027');
  await hoja.getByRole('button', { name: 'Crear juegos' }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page.getByRole('group')).toHaveCount(6);

  const { tablas } = await leerBase(page);
  const verano = tablas.temporadas.find((t) => t.nombre === 'Verano');
  const nuevos = tablas.juegos.filter((j) => j.temporada_id === verano.id);
  const parejas = nuevos.map((j) => [j.visitante_id, j.local_id].sort().join());
  expect(new Set(parejas).size).toBe(6);

  // La anterior sigue ahí.
  await page
    .getByLabel('Temporada', { exact: true })
    .selectOption({ label: 'Temporada de prueba' });
  await expect(page.getByRole('group', { name: 'Equipo 1 en Equipo 2' })).toBeVisible();
});

test('borrar los juegos sin jugar conserva los que tienen jugadas', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.admin, '#/calendario');
  await cambiarBase(
    page,
    `const [uno] = t.juegos;
     t.juegos.push(
       { ...uno, id: valor.final, estado: 'final' },
       { ...uno, id: valor.conJugadas },
       { ...uno, id: valor.vacio });
     t.jugadas.push({ id: valor.jugada, juego_id: valor.conJugadas, media: 0, pos: 1 });`,
    { final: uuid(5, 2), conJugadas: uuid(5, 3), vacio: uuid(5, 4), jugada: uuid(8, 1) },
  );
  await page.reload();
  await expect(page.getByRole('group')).toHaveCount(3);
  await page.getByRole('button', { name: 'Borrar los juegos sin jugar' }).click();
  await page.getByRole('button', { name: /Toca otra vez/ }).click();
  await expect(page.getByRole('group')).toHaveCount(1);
  const { tablas } = await leerBase(page);
  expect(tablas.juegos.map((j) => j.id)).toEqual([uuid(5, 2), uuid(5, 3)]);
});

test('exporta el calendario en PDF y en PNG', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.lector, '#/calendario');
  // Sin «Compartir» del sistema, el archivo se descarga.
  await page.evaluate(() => {
    navigator.canShare = () => false;
  });
  const bajar = async (nombre) => {
    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: nombre }).click(),
    ]);
    return { nombre: descarga.suggestedFilename(), bytes: await readFile(await descarga.path()) };
  };
  const pdf = await bajar('Compartir PDF');
  expect(pdf.nombre).toBe('calendario.pdf');
  expect(pdf.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  // La tabla de objetos apunta de verdad a cada objeto.
  const texto = pdf.bytes.toString('latin1');
  const tabla = Number(texto.match(/startxref\n(\d+)/)[1]);
  const lugares = [...texto.slice(tabla).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  expect(lugares).toHaveLength(5);
  lugares.forEach((lugar, i) => expect(texto.slice(lugar)).toMatch(new RegExp(`^${i + 1} 0 obj`)));

  const png = await bajar('Compartir imagen');
  expect([...png.bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(png.bytes.readUInt32BE(16)).toBe(1080);
});

test('un manager ve los juegos sin botones para cambiarlos', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/calendario');
  await expect(page.getByRole('link', { name: /Equipo 1 en Equipo 2/ })).toBeVisible();
  for (const nombre of [/Agregar/, /Generar/, /Borrar/, /Editar/, /Nueva temporada/]) {
    await expect(page.getByRole('button', { name: nombre })).toHaveCount(0);
  }
  await page.getByLabel('Equipo', { exact: true }).selectOption({ label: 'Equipo 2' });
  await expect(page.getByRole('link', { name: /Equipo 1 en Equipo 2/ })).toBeVisible();
});
