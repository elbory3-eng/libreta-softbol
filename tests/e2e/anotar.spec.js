import { expect, test } from '@playwright/test';
import { MARCA, abrirComo, leerBase, ponerDemora, sembrar } from './apoyo.js';

const abrir = (context, demo, usuario) =>
  abrirComo(context, usuario ?? demo.ids.managers[0], `#/juego/${demo.ids.juego}`);

const boton = (page, name) => page.getByRole('button', { name, exact: true });
const tocar = (page, name) => boton(page, name).click();
const guardado = (page) => expect(page.locator('.estado-sinc')).toHaveText('Todo guardado');
const total = (page, lado) => page.locator(`[data-total="${lado}"]`);
const base = (page, n) => page.locator(`.diamante [data-base="${n}"]`);
const jugadas = async (page) => (await leerBase(page)).tablas.jugadas;
const destino = (page, quien, donde) =>
  page.getByRole('dialog').getByRole('group', { name: quien }).getByRole('button', { name: donde });

test('un sencillo con las bases vacías se guarda con un solo toque', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await expect(page.getByRole('heading', { name: 'Alta 1ª · Batea Jugador 1-1' })).toBeVisible();
  await tocar(page, 'Sencillo');
  await expect(base(page, 1)).toHaveAccessibleName('1ª: Jugador 1-1');
  await expect(page.getByRole('heading', { name: 'Alta 1ª · Batea Jugador 1-2' })).toBeVisible();
  await guardado(page);
  expect(await jugadas(page)).toMatchObject([
    {
      media: 0,
      pos: 1,
      tipo: 'turno',
      datos: { resultado: '1B', bateador_id: demo.ids.jugadores[0][0], movs: [[0, 1]] },
    },
  ]);
});

test('un jonrón con corredor suma 2 carreras y 2 impulsadas', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await tocar(page, 'Sencillo');
  await expect(base(page, 1)).toBeEnabled();
  await tocar(page, 'Jonrón');
  await expect(page.getByLabel('Carreras impulsadas')).toHaveValue('2');
  await tocar(page, 'Guardar');
  await expect(total(page, 0)).toHaveText('2');
  await expect(page.getByRole('region', { name: 'Relato' })).toContainText(
    'Jugador 1-2: Jonrón. Anotan: Jugador 1-1, Jugador 1-2 (2 CI)',
  );
  await guardado(page);
});

test('cinco toques seguidos con el servidor lento y tres veces Deshacer', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await expect(boton(page, 'Jonrón')).toBeEnabled();
  await ponerDemora(page, 500);
  // Sin esperar nada entre toques, como quien anota de prisa.
  await page.evaluate(() => {
    const tocarlo = (texto) =>
      [...document.querySelectorAll('.quick button')].find((b) => b.textContent === texto).click();
    ['Jonrón', 'Ponche', 'Jonrón', 'Elevado de out', 'Jonrón'].forEach(tocarlo);
  });
  await expect(page.locator('.feed:not(.anulada)')).toHaveCount(5);
  await expect(page.locator('.estado-sinc')).toContainText('por enviar');
  for (let i = 0; i < 3; i += 1) await tocar(page, 'Deshacer');
  await expect(page.locator('.feed:not(.anulada)')).toHaveCount(2);
  await guardado(page);

  const filas = (await jugadas(page)).sort((a, b) => a.pos - b.pos);
  expect(filas.map((j) => [j.pos, j.datos.resultado, j.anulada])).toEqual([
    [1, 'HR', false],
    [2, 'K', false],
    [3, 'HR', true],
    [4, 'FO', true],
    [5, 'HR', true],
  ]);
  const bateadores = filas.map((j) => demo.ids.jugadores[0].indexOf(j.datos.bateador_id));
  expect(bateadores).toEqual([0, 1, 2, 3, 4]);
  const anuladas = page.locator('.feed.anulada');
  await expect(anuladas).toHaveCount(3);
  await expect(anuladas.first()).toHaveCSS('text-decoration-line', 'line-through');
  await expect(total(page, 0)).toHaveText('1');
});

test('un toque de más después del tercer out no cae en la mitad del otro', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await expect(boton(page, 'Ponche')).toBeEnabled();
  await page.evaluate(() => {
    const ponche = [...document.querySelectorAll('.quick button')].find(
      (b) => b.textContent === 'Ponche',
    );
    for (let i = 0; i < 5; i += 1) ponche.click();
  });
  await expect(page.getByRole('region', { name: 'Anotar' })).toBeHidden();
  await guardado(page);
  expect(await jugadas(page)).toHaveLength(3);
  // El último out se puede deshacer aunque ya bateen los otros.
  await tocar(page, 'Deshacer');
  await expect(page.getByRole('heading', { name: 'Alta 1ª · Batea Jugador 1-3' })).toBeVisible();
});

test('recargar sin señal devuelve el juego y deja seguir anotando', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await tocar(page, 'Jonrón');
  await expect(total(page, 0)).toHaveText('1');
  await guardado(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(total(page, 0)).toHaveText('1');
  await expect(page.locator('.estado-sinc')).toHaveText('Sin señal');
  await tocar(page, 'Jonrón');
  await tocar(page, 'Ponche');
  await tocar(page, 'Deshacer');
  await expect(total(page, 0)).toHaveText('2');
  await expect(page.locator('.estado-sinc')).toHaveText('Sin señal · 3 jugadas por enviar');
  await page.reload();
  await expect(total(page, 0)).toHaveText('2');
  await context.setOffline(false);
  await guardado(page);
  expect((await jugadas(page)).map((j) => j.anulada)).toEqual([false, false, true]);
});

test('dos corredores en la misma base apagan Guardar', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await tocar(page, 'Sencillo');
  await expect(base(page, 1)).toBeEnabled();
  await tocar(page, 'Doble');
  await destino(page, 'Jugador 1-1, en 1ª', '2ª').click();
  await expect(page.getByRole('alert')).toHaveText(
    'Dos corredores no pueden quedar en la misma base.',
  );
  await expect(boton(page, 'Guardar')).toBeDisabled();
  await destino(page, 'Jugador 1-1, en 1ª', 'Anota').click();
  await expect(boton(page, 'Guardar')).toBeEnabled();
  // Las impulsadas siguen a los movimientos mientras nadie las toque.
  await expect(page.getByLabel('Carreras impulsadas')).toHaveValue('1');
  await tocar(page, 'Guardar');
  await expect(total(page, 0)).toHaveText('1');
  await expect(base(page, 2)).toHaveAccessibleName('2ª: Jugador 1-2');
});

test('un corredor avanza, roba o es out; sin robos no se ofrecen', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await tocar(page, 'Sencillo');
  await base(page, 1).click();
  await tocar(page, 'Se roba 2ª');
  await expect(base(page, 2)).toHaveAccessibleName('2ª: Jugador 1-1');
  await base(page, 2).click();
  await tocar(page, 'Atrapado robando');
  await expect(page.getByRole('img', { name: '1 out' })).toBeVisible();

  await page.evaluate((clave) => {
    const datos = JSON.parse(localStorage.getItem(clave));
    datos.tablas.juegos[0].reglas.permite_robos = false;
    localStorage.setItem(clave, JSON.stringify(datos));
  }, MARCA);
  await page.reload();
  await tocar(page, 'Sencillo');
  await base(page, 1).click();
  await expect(boton(page, 'Avanza a 2ª')).toBeVisible();
  await expect(page.getByRole('button', { name: /rob/i })).toHaveCount(0);
});

test('lo que llega del otro teléfono no cierra la hoja', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await tocar(page, 'Sencillo');
  await expect(base(page, 1)).toBeEnabled();
  await guardado(page);
  await tocar(page, 'Doble');
  await destino(page, 'Jugador 1-1, en 1ª', 'Anota').click();
  const otra = await abrir(context, demo, demo.ids.admin);
  await expect(boton(otra, 'Deshacer')).toBeVisible();
  await tocar(otra, 'Deshacer');
  // La página de atrás recibe el cambio con la hoja todavía abierta.
  await expect(page.locator('.feed.anulada')).toHaveCount(1);
  await expect(page.getByRole('dialog')).toBeVisible();
  await tocar(page, 'Guardar');
  await expect(page.getByRole('alert')).toContainText('El juego cambió mientras anotabas.');
  expect(await jugadas(page)).toHaveLength(1);
});

test('cambiar bateador: otro del orden, o uno de la banca', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo', jugadores: 12 });
  await context.addInitScript((clave) => {
    const datos = JSON.parse(localStorage.getItem(clave));
    if (datos.recortada) return;
    datos.recortada = true;
    for (const a of datos.tablas.alineaciones) a.orden = a.orden.slice(0, 10);
    localStorage.setItem(clave, JSON.stringify(datos));
  }, MARCA);
  const page = await abrir(context, demo);
  await tocar(page, 'Cambiar bateador');
  await page.getByLabel('Batea ahora').selectOption({ label: '3. Jugador 1-3' });
  await tocar(page, 'Usar este bateador');
  await expect(page.getByRole('heading', { name: /Batea Jugador 1-3/ })).toBeVisible();
  await tocar(page, 'Ponche');
  await expect(page.getByRole('heading', { name: /Batea Jugador 1-4/ })).toBeVisible();

  await tocar(page, 'Cambiar bateador');
  await tocar(page, 'Entra uno de la banca');
  await page.getByLabel('Entra', { exact: true }).selectOption({ label: '#12 Jugador 1-12' });
  await tocar(page, 'Guardar cambio');
  await expect(page.getByRole('heading', { name: /Batea Jugador 1-12/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Relato' })).toContainText(
    'Cambio: entra Jugador 1-12 por Jugador 1-4',
  );
});

test('contra un rival de fuera se anotan las dos mitades', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  await context.addInitScript((clave) => {
    const datos = JSON.parse(localStorage.getItem(clave));
    Object.assign(datos.tablas.juegos[0], { local_id: null, rival_externo: 'Los Vecinos' });
    datos.tablas.alineaciones = datos.tablas.alineaciones.filter((a) => a.lado === 0);
    localStorage.setItem(clave, JSON.stringify(datos));
  }, MARCA);
  const page = await abrir(context, demo);
  await tocar(page, 'Terminar mitad');
  await tocar(page, '¿Terminar sin 3 outs? Toca otra vez');
  await expect(page.getByRole('heading', { name: 'La baja del rival · Baja 1ª' })).toBeVisible();
  await tocar(page, 'Jonrón');
  await expect(total(page, 1)).toHaveText('1');
  await expect(page.getByRole('region', { name: 'Relato' })).toContainText('Rival 1: Jonrón');
  await guardado(page);
});

test('cada manager pone su alineación y se empieza el juego', async ({ context }) => {
  const demo = await sembrar(context);
  await context.addInitScript((clave) => {
    const datos = JSON.parse(localStorage.getItem(clave));
    if (datos.vacia) return;
    datos.vacia = true;
    datos.tablas.alineaciones = [];
    localStorage.setItem(clave, JSON.stringify(datos));
  }, MARCA);
  const visita = await abrir(context, demo);
  const suya = visita.getByRole('list', { name: 'Orden al bate' });
  await expect(suya.getByRole('listitem')).toHaveCount(10);
  await expect(visita.getByText('Todavía no la han puesto.')).toBeVisible();
  await tocar(visita, 'Bajar al bateador 1');
  await expect(visita.getByText('Hay cambios sin guardar.')).toBeVisible();

  // Que el otro guarde la suya no borra lo que este lleva a medias.
  const local = await abrir(context, demo, demo.ids.managers[1]);
  await tocar(local, 'Guardar alineación');
  await expect(local.getByText('Alineación guardada.')).toBeVisible();
  await expect(visita.getByText('Todavía no la han puesto.')).toHaveCount(0);
  const primero = visita.getByLabel('Bateador 1', { exact: true });
  await expect(primero).toHaveValue(demo.ids.jugadores[0][1]);

  await tocar(visita, 'Empezar juego');
  await expect(visita.getByRole('alert')).toHaveText('Falta la alineación de un equipo.');
  await tocar(visita, 'Guardar alineación');
  await expect(visita.getByText('Alineación guardada.')).toBeVisible();
  await tocar(visita, 'Empezar juego');
  await expect(visita.getByRole('heading', { name: /Batea Jugador 1-2/ })).toBeVisible();
  await expect(local.getByText('EN VIVO')).toBeVisible();
  const { tablas } = await leerBase(visita);
  expect(tablas.alineaciones[1]).toMatchObject({
    lado: 0,
    lanzador_inicial: demo.ids.jugadores[0][0],
  });
  expect(new Set(tablas.alineaciones[1].orden.map((o) => o.posicion)).size).toBe(10);
});

test('todo lo tocable al anotar mide 48 px o más y cabe en 320', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrir(context, demo);
  await page.setViewportSize({ width: 320, height: 640 });
  await tocar(page, 'Sencillo');
  await expect(base(page, 1)).toBeEnabled();
  const medir = (selector) =>
    page.locator(selector).evaluateAll((nodos) =>
      nodos
        .filter((n) => n.checkVisibility())
        .map((n) => [n.textContent, n.getBoundingClientRect()])
        .filter(([, r]) => r.width < 48 || r.height < 48)
        .map(([texto, r]) => `${texto} ${r.width}x${r.height}`),
    );
  expect(await medir('.juego button')).toEqual([]);
  await tocar(page, 'Sencillo');
  expect(await medir('dialog button')).toEqual([]);
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});
