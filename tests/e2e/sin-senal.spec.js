import { expect, test } from '@playwright/test';
import { abrirComo, leerBase, sembrar } from './apoyo.js';

const tocar = (page, name) => page.getByRole('button', { name, exact: true }).click();
const ir = (page, name) => page.getByRole('link', { name, exact: true }).click();
const envio = (page) => page.locator('.estado-sinc');
const total = (page, lado) => page.locator(`[data-total="${lado}"]`);

test('un juego entero sin señal: anotar, recargar, mirar la liga y recuperar', async ({
  context,
}) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  const errores = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await tocar(page, 'Jonrón');
  await expect(page.locator('.feed', { hasText: 'Jonrón' })).toBeVisible();
  await expect(envio(page)).toHaveText('Todo guardado');
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await expect(envio(page)).toHaveText('Sin señal');
  await tocar(page, 'Jonrón');
  await tocar(page, 'Sencillo');
  await expect(envio(page)).toHaveText('Sin señal · 2 jugadas por enviar');

  // Cerrar y volver a abrir la app no pierde nada.
  await page.reload();
  await expect(total(page, 0)).toHaveText('2');
  await expect(envio(page)).toHaveText('Sin señal · 2 jugadas por enviar');
  await expect(page.locator('.diamante [data-base="1"]')).toHaveAccessibleName('1ª: Jugador 1-3');

  // Las demás pantallas salen de la copia, con lo pendiente ya sumado.
  await ir(page, 'Liga');
  await expect(page.getByRole('link', { name: /Equipo 1 en Equipo 2/ })).toContainText('2 – 0');
  await ir(page, 'Equipos');
  await expect(page.getByText('Equipo 2').first()).toBeVisible();
  await ir(page, 'Calendario');
  await expect(page.getByRole('link', { name: /Equipo 1 en Equipo 2/ })).toBeVisible();
  await ir(page, 'Stats');
  await expect(page.getByRole('rowheader', { name: 'Jugador 1-2' })).toBeVisible();

  const antes = await leerBase(page);
  expect(antes.tablas.jugadas).toHaveLength(1);
  await context.setOffline(false);
  await expect(envio(page)).toHaveText('Todo guardado');
  const { tablas } = await leerBase(page);
  expect(tablas.jugadas.map((j) => [Number(j.pos), j.datos.resultado])).toEqual([
    [1, 'HR'],
    [2, 'HR'],
    [3, '1B'],
  ]);
  expect(errores).toEqual([]);
});

test('lo que nunca se bajó lo dice, en vez de dar cuentas incompletas', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  // Entra por Ajustes: nunca ha visto las jugadas de ese juego.
  const page = await abrirComo(context, demo.ids.lector, '#/ajustes');
  await expect(envio(page)).toHaveText('Todo guardado');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await ir(page, 'Liga');
  await expect(page.getByText('Falta 1 juego por bajar a este teléfono.')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Posiciones' })).toBeVisible();
});
