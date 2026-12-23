import { expect, test } from '@playwright/test';
import { MARCA, abrirComo, sembrar } from './apoyo.js';

const boton = (page, name) => page.getByRole('button', { name, exact: true });
const tocar = (page, name) => boton(page, name).click();
const fila = (page, tabla, nombre) =>
  page
    .getByRole('table', { name: tabla })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: nombre }) });

/** Cambia la base de prueba antes de abrir la app, una sola vez. */
const cambiarBase = (context, fn, dato) =>
  context.addInitScript(
    `(() => {
      const base = JSON.parse(localStorage.getItem(${JSON.stringify(MARCA)}));
      if (base.cambiada) return;
      base.cambiada = true;
      (${fn})(base.tablas, ${JSON.stringify(dato ?? null)});
      localStorage.setItem(${JSON.stringify(MARCA)}, JSON.stringify(base));
    })()`,
  );

test('al cerrar un juego sale solo en posiciones y líderes', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  await tocar(page, 'Jonrón');
  await tocar(page, 'Ponche');
  await expect(page.locator('.feed', { hasText: 'Ponche' })).toBeVisible();
  await expect(page.locator('.estado-sinc')).toHaveText('Todo guardado');

  await page.getByRole('link', { name: 'Liga', exact: true }).click();
  const vivo = page.getByRole('link', { name: /Equipo 1 en Equipo 2/ });
  await expect(vivo).toContainText('1 – 0');
  await expect(vivo).toContainText('Alta 1ª · 1 out');
  await expect(fila(page, 'Posiciones', 'Equipo 1')).toContainText('—');

  await vivo.click();
  await tocar(page, 'Cerrar juego');
  await tocar(page, 'Cerrar el juego');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Toca otra vez/ })
    .click();
  await expect(page.getByText('FINAL')).toBeVisible();

  await page.getByRole('link', { name: 'Liga', exact: true }).click();
  await expect(fila(page, 'Posiciones', 'Equipo 1').getByRole('cell')).toHaveText([
    '1',
    '1',
    '0',
    '0',
    '1',
    '0',
    '+1',
    '1.000',
  ]);
  await expect(page.getByRole('region', { name: 'Jonrones' })).toContainText('Jugador 1-1');
  // El calendario también enseña cómo quedó.
  await page.getByRole('link', { name: 'Calendario', exact: true }).click();
  await expect(page.getByRole('link', { name: /Equipo 1 en Equipo 2/ })).toContainText('1 – 0');
});

test('sin turnos suficientes no sale en el ranking de AVG, pero sí en Stats', async ({
  context,
}) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  // Vuelta completa al orden: el primero llega a 2 turnos y los demás se quedan en 1.
  for (let i = 1; i <= 11; i += 1) {
    await tocar(page, 'Jonrón');
    await expect(page.locator('.feed', { hasText: 'Jonrón' })).toHaveCount(i);
  }
  await page.getByRole('link', { name: 'Ranking', exact: true }).click();
  const ranking = page.getByRole('table', { name: 'Ranking de Promedio (AVG)' });
  await expect(ranking.getByRole('rowheader')).toHaveCount(1);
  await expect(ranking.getByRole('rowheader')).toContainText('Jugador 1-1');
  await expect(page.getByText('Mínimo para salir aquí: 1.5 turnos por juego')).toContainText(
    'Con 1 juego: 2 turnos.',
  );
  await page.getByLabel('Categoría').selectOption('HR');
  await expect(page.getByRole('rowheader')).toHaveCount(10);

  await page.getByRole('link', { name: 'Stats', exact: true }).click();
  await expect(fila(page, 'Bateo', 'Jugador 1-5')).toContainText('1.000');
  // Quien no ha bateado enseña una raya, no un cero ni NaN.
  await expect(fila(page, 'Bateo', 'Jugador 2-3')).toContainText('—');

  const columna = page.getByRole('columnheader', { name: 'HR' });
  await tocar(page, 'HR');
  await expect(columna).toHaveAttribute('aria-sort', 'descending');
  await expect(boton(page, 'HR')).toBeFocused();
  await expect(page.getByRole('rowheader').first()).toHaveText('Jugador 1-1');
  await tocar(page, 'HR');
  await expect(columna).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByRole('rowheader').first()).toHaveText(/Jugador 2-/);

  await page.getByLabel('Tabla').selectOption('pitcheo');
  await expect(fila(page, 'Pitcheo', 'Jugador 2-1')).toContainText('11');
  await page.getByLabel('Equipo').selectOption({ label: 'Equipo 1' });
  await expect(fila(page, 'Pitcheo', 'Jugador 2-1')).toHaveCount(0);
});

test('una temporada sin juegos lo dice y no enseña ningún NaN', async ({ context }) => {
  const demo = await sembrar(context);
  await cambiarBase(context, 'function (t) { t.juegos = []; t.alineaciones = []; }');
  const page = await abrirComo(context, demo.ids.lector);
  await expect(page.getByText('No hay juegos programados.')).toBeVisible();
  await expect(page.getByText('Todavía no hay números.')).toBeVisible();
  const principal = page.getByRole('main');
  await expect(principal).not.toContainText(/NaN|undefined|null/);
  await page.getByRole('link', { name: 'Ranking', exact: true }).click();
  await expect(page.getByText('Todavía no hay jugadores con datos')).toBeVisible();
  await expect(principal).not.toContainText(/NaN|undefined|null/);
  await page.getByRole('link', { name: 'Stats', exact: true }).click();
  await expect(page.getByText('Todavía no hay números.')).toBeVisible();
  await expect(principal).not.toContainText(/NaN|undefined|null/);
});

test('el oficial cambia las posiciones y no los promedios', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  await tocar(page, 'Jonrón');
  await expect(page.locator('.feed', { hasText: 'Jonrón' })).toBeVisible();
  await expect(page.locator('.estado-sinc')).toHaveText('Todo guardado');
  await page.evaluate((clave) => {
    const base = JSON.parse(localStorage.getItem(clave));
    Object.assign(base.tablas.juegos[0], {
      estado: 'final',
      oficial_visitante: 0,
      oficial_local: 7,
      motivo_oficial: 'No se presentó',
    });
    localStorage.setItem(clave, JSON.stringify(base));
  }, MARCA);
  await page.getByRole('link', { name: 'Liga', exact: true }).click();
  await expect(page.getByRole('rowheader').first()).toHaveText('Equipo 2');
  await expect(fila(page, 'Posiciones', 'Equipo 2')).toContainText('+7');
  await expect(page.getByRole('region', { name: 'Jonrones' })).toContainText('Jugador 1-1');
});

test('las tablas caben en 320: se corren de lado sin mover la página', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.lector);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const ruta of ['Liga', 'Stats', 'Ranking']) {
    await page.getByRole('link', { name: ruta, exact: true }).click();
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
  }
});
