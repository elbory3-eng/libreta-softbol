import { expect, test } from '@playwright/test';
import { uuid } from '../apoyo/liga-demo.js';
import { abrirComo, leerBase, sembrar } from './apoyo.js';

/** PNG hecho en el navegador, para no guardar archivos de prueba. */
async function imagenPng(page, ancho, alto) {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const lienzo = document.createElement('canvas');
      lienzo.width = w;
      lienzo.height = h;
      const dibujo = lienzo.getContext('2d');
      dibujo.fillStyle = 'rgb(200, 40, 40)';
      dibujo.fillRect(w / 4, 0, w / 2, h);
      return lienzo.toDataURL('image/png').split(',')[1];
    },
    [ancho, alto],
  );
  return { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

const medir = (page, src) =>
  page.evaluate(async (direccion) => {
    const imagen = new Image();
    imagen.src = direccion;
    await imagen.decode();
    return [imagen.naturalWidth, imagen.naturalHeight];
  }, src);

test('un manager agrega un jugador y sigue ahí al recargar', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], `#/equipos/${demo.ids.equipos[0]}`);
  await page.getByRole('button', { name: 'Agregar jugador' }).click();
  const hoja = page.getByRole('dialog', { name: 'Agregar jugador' });
  await hoja.getByLabel('Nombre').fill('Recién Llegado');
  await hoja.getByLabel('Número').fill('77');
  await hoja.getByLabel('Posición').selectOption('CC');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(hoja).toHaveCount(0);
  const fila = page.getByRole('listitem', { name: 'Recién Llegado' });
  await expect(fila).toContainText('#77 · CC');
  await page.reload();
  await expect(fila).toContainText('#77 · CC');
});

test('archivar conserva la fila y sus jugadas, y ofrece reactivar', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/equipos/${demo.ids.equipos[0]}`);
  const jugador_id = demo.ids.jugadores[0][0];
  await page.evaluate(
    ([clave, fila]) => {
      const base = JSON.parse(localStorage.getItem(clave));
      base.tablas.jugadas.push(fila);
      localStorage.setItem(clave, JSON.stringify(base));
    },
    [
      'BACKEND_DE_PRUEBA_EN_MEMORIA',
      {
        id: uuid(8, 1),
        juego_id: demo.ids.juego,
        equipo_id: demo.ids.equipos[0],
        media: 0,
        pos: 1,
        tipo: 'turno',
        datos: { resultado: 'K', bateador_id: jugador_id, movs: [[0, 0]], impulsadas: 0 },
        anulada: false,
      },
    ],
  );
  const fila = page.getByRole('listitem', { name: 'Jugador 1-1', exact: true });
  await fila.getByRole('button', { name: 'Archivar' }).click();
  await fila.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  const archivados = page.getByRole('list', { name: 'Archivados' });
  await expect(archivados.getByRole('button', { name: 'Reactivar' })).toBeVisible();
  const { tablas } = await leerBase(page);
  expect(tablas.jugadores.find((j) => j.id === jugador_id)).toMatchObject({ activo: false });
  expect(tablas.jugadas).toHaveLength(1);

  await archivados.getByRole('button', { name: 'Reactivar' }).click();
  await expect(archivados).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Plantel' })).toContainText('Jugador 1-1');
});

test('un manager no puede tocar otro equipo, y su equipo no lo archiva', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/equipos');
  await expect(page.getByRole('button', { name: 'Agregar equipo' })).toHaveCount(0);
  await page.getByRole('link', { name: /Equipo 2/ }).click();
  await expect(page.getByRole('listitem', { name: 'Jugador 2-1', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);

  await page.getByRole('link', { name: '‹ Equipos' }).click();
  await page.getByRole('link', { name: /Equipo 1/ }).click();
  await page.getByRole('button', { name: 'Editar equipo' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Archivar equipo' })).toHaveCount(0);
});

test('una foto grande queda en un JPEG de 160 por 160', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], `#/equipos/${demo.ids.equipos[0]}`);
  const jugador = page.getByRole('listitem', { name: 'Jugador 1-1', exact: true });
  const editar = jugador.getByRole('button', { name: 'Editar a Jugador 1-1' });
  await editar.click();
  await page.getByLabel('Foto').setInputFiles(await imagenPng(page, 1600, 900));
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(jugador.locator('img.av')).toBeVisible();
  await expect(editar).toBeFocused();

  const { tablas, imagenes } = await leerBase(page);
  const { foto_ruta } = tablas.jugadores.find((j) => j.nombre === 'Jugador 1-1');
  expect(foto_ruta).toMatch(new RegExp(`^${demo.ids.liga}/${demo.ids.equipos[0]}/.+\\.jpg$`));
  expect(imagenes[foto_ruta]).toMatch(/^data:image\/jpeg;base64,/);
  expect(await medir(page, imagenes[foto_ruta])).toEqual([160, 160]);
});

test('el logo conserva su forma en un PNG de 128 px', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.admin, `#/equipos/${demo.ids.equipos[0]}`);
  await page.getByRole('button', { name: 'Editar equipo' }).click();
  await page.getByLabel('Logo').setInputFiles(await imagenPng(page, 640, 320));
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('img.logo')).toBeVisible();
  const { tablas, imagenes } = await leerBase(page);
  const logo = imagenes[tablas.equipos[0].logo_ruta];
  expect(logo).toMatch(/^data:image\/png/);
  expect(await medir(page, logo)).toEqual([128, 64]);
});

test('un archivo que no es imagen se dice y no guarda nada', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], `#/equipos/${demo.ids.equipos[0]}`);
  await expect(page.getByRole('button', { name: 'Agregar jugador' })).toBeVisible();
  const antes = await leerBase(page);
  await page.getByRole('button', { name: 'Agregar jugador' }).click();
  await page.getByLabel('Nombre').fill('Con Archivo Malo');
  for (const mimeType of ['text/plain', 'image/png']) {
    await page.getByLabel('Foto').setInputFiles({
      name: 'nota.png',
      mimeType,
      buffer: Buffer.from('esto no es una foto'),
    });
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('alert')).toHaveText('Ese archivo no es una foto.');
  }
  expect(await leerBase(page)).toEqual(antes);
});

test('el administrador crea y archiva equipos', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.admin, '#/equipos');
  await page.getByLabel('Nombre del equipo').fill('Los Nuevos');
  await page.getByRole('button', { name: 'Agregar equipo' }).click();
  await expect(page.getByRole('heading', { name: 'Los Nuevos' })).toBeVisible();
  await expect(page.getByText('Todavía no hay jugadores. Agrega el primero.')).toBeVisible();
  await page.getByRole('button', { name: 'Editar equipo' }).click();
  await page.getByRole('button', { name: 'Archivar equipo' }).click();
  await page.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await expect(page.getByText('ARCHIVADO')).toBeVisible();
  await page.getByRole('link', { name: '‹ Equipos' }).click();
  await expect(page.getByRole('heading', { name: 'Archivados' })).toBeVisible();
});
