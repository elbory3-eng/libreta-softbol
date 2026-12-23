import { expect, test } from '@playwright/test';
import { abrirComo, sembrar } from './apoyo.js';

const tocar = (page, name) => page.getByRole('button', { name, exact: true }).click();

/** Botones, enlaces y campos visibles sin nombre, y cuántos títulos de nivel 1 hay. */
function revisarNombres() {
  const nombre = (nodo) => {
    const dado = nodo.getAttribute('aria-label') ?? '';
    const etiquetas = [...(nodo.labels ?? [])].map((l) => l.textContent).join(' ');
    const propio = nodo.matches('input, select, textarea') ? '' : nodo.textContent;
    return `${dado}${etiquetas}${propio}`.trim();
  };
  const sinNombre = [...document.querySelectorAll('button, a, input, select, textarea, dialog')]
    .filter((n) => n.checkVisibility())
    .filter((n) => (n.matches('dialog') ? !n.ariaLabel && !n.ariaLabelledByElements : !nombre(n)))
    .map((n) => `${n.tagName} ${n.className} ${n.id}`);
  const titulos = [...document.querySelectorAll('h1, [role=heading][aria-level="1"]')];
  const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
  return {
    sinNombre,
    nivel1: titulos.filter((n) => n.checkVisibility()).length,
    idsRepetidos: ids.filter((id, i) => ids.indexOf(id) !== i),
  };
}

/** Textos visibles con menos de 4.5 a 1 contra el fondo que tienen detrás. */
function revisarContraste() {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (color) => {
    lienzo.clearRect(0, 0, 1, 1);
    lienzo.fillStyle = color;
    lienzo.fillRect(0, 0, 1, 1);
    return [...lienzo.getImageData(0, 0, 1, 1).data];
  };
  const luz = ([r, g, b]) =>
    [r, g, b]
      .map((c) => c / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((suma, c, i) => suma + c * [0.2126, 0.7152, 0.0722][i], 0);
  const fondo = (nodo) => {
    for (let n = nodo; n; n = n.parentElement) {
      const color = rgba(getComputedStyle(n).backgroundColor);
      if (color[3] === 255) return color;
    }
    return [255, 255, 255];
  };
  const vistos = new Set();
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const malos = [];
  while (textos.nextNode()) {
    const nodo = textos.currentNode.parentElement;
    if (!textos.currentNode.textContent.trim() || vistos.has(nodo)) continue;
    vistos.add(nodo);
    // Lo apagado no se lee para actuar: la norma lo deja fuera.
    if (!nodo.checkVisibility() || nodo.closest(':disabled, script, style')) continue;
    const [a, b] = [luz(rgba(getComputedStyle(nodo).color)), luz(fondo(nodo))];
    const contraste = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (contraste < 4.5)
      malos.push(
        `${contraste.toFixed(2)} ${nodo.tagName}.${nodo.className} ${nodo.textContent.slice(0, 60)}`,
      );
  }
  return { malos, mirados: vistos.size };
}

async function revisar(page, donde) {
  const nombres = await page.evaluate(revisarNombres);
  expect(nombres, donde).toEqual({ sinNombre: [], nivel1: 1, idsRepetidos: [] });
  for (const tema of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), tema);
    const { malos, mirados } = await page.evaluate(revisarContraste);
    expect(malos, `${donde}, ${tema}`).toEqual([]);
    expect(mirados, donde).toBeGreaterThan(5);
  }
}

test('la revisión de contraste sí encuentra un texto flojo', async ({ page }) => {
  await page.goto('/#/entrar');
  await page.evaluate(() => {
    const malo = document.createElement('p');
    malo.textContent = 'gris flojo';
    malo.style.color = '#777777';
    const mudo = document.createElement('button');
    document.getElementById('principal').append(malo, mudo);
  });
  expect((await page.evaluate(revisarContraste)).malos).toHaveLength(1);
  expect((await page.evaluate(revisarNombres)).sinNombre).toHaveLength(1);
});

test('nombres, título y contraste en cada pantalla', async ({ context, page }) => {
  await page.goto('/#/entrar');
  await expect(page.getByLabel('Correo')).toBeVisible();
  await revisar(page, 'entrar');

  const demo = await sembrar(context, { estado: 'en_vivo', jugadores: 12 });
  const dentro = await abrirComo(context, demo.ids.admin, `#/juego/${demo.ids.juego}`);
  await tocar(dentro, 'Jonrón');
  await tocar(dentro, 'Ponche');
  await tocar(dentro, 'Deshacer');
  await tocar(dentro, 'Sencillo');
  await expect(dentro.locator('.feed')).toHaveCount(3);
  await revisar(dentro, 'juego');
  await tocar(dentro, 'Doble');
  await revisar(dentro, 'hoja del turno');
  await dentro.keyboard.press('Escape');
  await dentro.locator('.feed').getByRole('button', { name: 'Corregir' }).first().click();
  await revisar(dentro, 'hoja de corregir');
  await dentro.keyboard.press('Escape');
  await tocar(dentro, 'Cerrar juego');
  await revisar(dentro, 'hoja de cerrar');
  await dentro.keyboard.press('Escape');

  for (const ruta of ['Liga', 'Ranking', 'Equipos', 'Calendario', 'Stats', 'Ajustes']) {
    await dentro.getByRole('link', { name: ruta, exact: true }).click();
    await expect(dentro.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await expect(dentro.getByText('Cargando…')).toHaveCount(0);
    await revisar(dentro, ruta);
  }
});

test('la alineación antes de empezar también cumple', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  await expect(page.getByRole('list', { name: 'Orden al bate' })).toBeVisible();
  await revisar(page, 'alineación');
});

test('resultados y bases miden 48 px o más a 390', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  await tocar(page, 'Sencillo');
  await expect(page.locator('.diamante [data-base="1"]')).toBeEnabled();
  const medidas = await page.locator('.quick button, .diamante button').evaluateAll((nodos) =>
    nodos
      .filter((n) => n.checkVisibility())
      .map((n) => n.getBoundingClientRect())
      .map(({ width, height }) => Math.min(width, height)),
  );
  expect(medidas.length).toBeGreaterThan(8);
  expect(Math.min(...medidas)).toBeGreaterThanOrEqual(48);
});

test('una hoja se usa con el teclado y devuelve el foco', async ({ context }) => {
  const demo = await sembrar(context, { estado: 'en_vivo' });
  const page = await abrirComo(context, demo.ids.managers[0], `#/juego/${demo.ids.juego}`);
  await tocar(page, 'Sencillo');
  await expect(page.locator('.diamante [data-base="1"]')).toBeEnabled();
  for (const nombre of ['Doble', 'Cambiar bateador', 'Corregir', 'Cerrar juego']) {
    const boton = page.getByRole('button', { name: nombre, exact: true });
    await boton.focus();
    await page.keyboard.press('Enter');
    const hoja = page.getByRole('dialog');
    await expect(hoja).toBeVisible();
    expect(await hoja.evaluate((n) => n.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(hoja).toHaveCount(0);
    await expect(boton).toBeFocused();
  }
  // También al guardar: se sigue en el mismo sitio.
  const doble = page.getByRole('button', { name: 'Doble', exact: true });
  await doble.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Guardar', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(doble).toBeFocused();
});
