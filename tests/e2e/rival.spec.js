import { expect, test } from '@playwright/test';
import { abrirComo, leerBase, sembrar } from './apoyo.js';

const boton = (page, name) => page.getByRole('button', { name, exact: true });
const tocar = (page, name) => boton(page, name).click();
const guardado = (page) => expect(page.locator('.estado-sinc')).toHaveText('Todo guardado');
const total = (page, lado) => page.locator(`[data-total="${lado}"]`);
const relato = (page) => page.getByRole('region', { name: 'Relato' });
const renglon = (page, texto) => page.locator('.feed', { hasText: texto });
const anotar = (page) => page.getByRole('region', { name: 'Anotar' });

/** Una página por manager, con el juego en vivo. */
async function dosPaginas(context, opciones) {
  const demo = await sembrar(context, { estado: 'en_vivo', ...opciones });
  const ruta = `#/juego/${demo.ids.juego}`;
  const visita = await abrirComo(context, demo.ids.managers[0], ruta);
  const local = await abrirComo(context, demo.ids.managers[1], ruta);
  await expect(anotar(visita)).toBeVisible();
  await expect(relato(local)).toBeVisible();
  return { demo, ruta, visita, local };
}

const poncharTres = async (page) => {
  for (let i = 1; i <= 3; i += 1) {
    await tocar(page, 'Ponche');
    await expect(page.locator('.feed:not(.anulada)', { hasText: 'Ponche' })).toHaveCount(i);
  }
};

test('la jugada sale en la página del rival con quién la anotó', async ({ context }) => {
  const { visita, local } = await dosPaginas(context);
  await tocar(visita, 'Sencillo');
  await expect(renglon(local, 'Jugador 1-1: Sencillo')).toContainText('Anotó Manager 1');
  await expect(local.locator('.diamante [data-base="1"]')).toHaveAccessibleName('1ª: Jugador 1-1');
});

test('el rival no puede tocar la mitad ajena', async ({ context }) => {
  const { visita, local, demo, ruta } = await dosPaginas(context);
  await tocar(visita, 'Sencillo');
  await expect(renglon(local, 'Sencillo')).toBeVisible();
  await expect(anotar(local)).toBeHidden();
  for (const nombre of ['Sencillo', 'Deshacer', 'Corregir', 'Terminar mitad']) {
    await expect(boton(local, nombre)).toHaveCount(0);
  }
  await expect(local.locator('.diamante [data-base="1"]')).toBeDisabled();

  const lector = await abrirComo(context, demo.ids.lector, ruta);
  await expect(renglon(lector, 'Sencillo')).toBeVisible();
  await expect(lector.getByText('Solo lo estás viendo')).toBeVisible();
  await expect(lector.getByRole('main').getByRole('button', { disabled: false })).toHaveCount(0);
});

test('corregir una entrada anterior recalcula las dos páginas', async ({ context }) => {
  const { visita, local } = await dosPaginas(context);
  await tocar(visita, 'Jonrón');
  await expect(total(visita, 0)).toHaveText('1');
  await poncharTres(visita);
  await tocar(local, 'Ponche');
  await expect(renglon(visita, 'Jugador 2-1: Ponche')).toBeVisible();

  await renglon(visita, 'Jonrón').getByRole('button', { name: 'Corregir' }).click();
  const hoja = visita.getByRole('dialog', { name: 'Corregir jugada' });
  await hoja.getByLabel('Resultado').selectOption('2B');
  await hoja.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(hoja).toHaveCount(0);
  for (const page of [visita, local]) {
    await expect(total(page, 0)).toHaveText('0');
    await expect(renglon(page, 'Jugador 1-1: Doble')).toContainText('Cambió Manager 1');
  }
  await renglon(visita, 'Doble').getByRole('button', { name: 'Corregir' }).click();
  await expect(visita.getByRole('list', { name: 'Historial' })).toContainText(
    'La cambió Manager 1. Antes: Jugador 1-1: Jonrón',
  );
});

test('anular, restaurar y agregar una que faltó', async ({ context }) => {
  const { visita } = await dosPaginas(context);
  await tocar(visita, 'Jonrón');
  await tocar(visita, 'Ponche');
  await expect(renglon(visita, 'Ponche')).toBeVisible();
  await renglon(visita, 'Jonrón').getByRole('button', { name: 'Corregir' }).click();
  await tocar(visita, 'Anular');
  await expect(total(visita, 0)).toHaveText('0');
  await visita.locator('.feed.anulada').getByRole('button', { name: 'Corregir' }).click();
  await tocar(visita, 'Restaurar');
  await expect(total(visita, 0)).toHaveText('1');

  await renglon(visita, 'Ponche').getByRole('button', { name: 'Corregir' }).click();
  await tocar(visita, 'Agregar una que faltó');
  const hoja = visita.getByRole('dialog', { name: 'Agregar una que faltó' });
  await hoja.getByLabel('Resultado').selectOption('HR');
  await hoja.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(total(visita, 0)).toHaveText('2');
  await guardado(visita);
  const { tablas } = await leerBase(visita);
  expect(tablas.jugadas.map((j) => Number(j.pos)).sort()).toEqual([1, 1.5, 2]);
});

test('la defensa cambia lanzador y detalla el out, el error y la carrera sucia', async ({
  context,
}) => {
  const { visita, local, demo } = await dosPaginas(context, { jugadores: 12 });
  const panel = local.getByRole('region', { name: 'Defensa' });
  await expect(panel).toContainText('Lanza Jugador 2-1');
  await tocar(visita, 'Jonrón');
  await expect(renglon(local, 'Jonrón')).toBeVisible();
  await panel.getByRole('button', { name: 'Detalle de la última jugada' }).click();
  await local.getByLabel('Jugador 1-1').check();
  await tocar(local, 'Guardar detalle');
  await expect(local.getByRole('dialog')).toHaveCount(0);

  await panel.getByRole('button', { name: 'Cambiar lanzador' }).click();
  await local.getByLabel('Lanza ahora').selectOption({ label: '#5 Jugador 2-5' });
  await tocar(local, 'Guardar lanzador');
  await expect(panel).toContainText('Lanza Jugador 2-5');
  await expect(visita.getByText('Lanzando: Jugador 2-5')).toBeVisible();

  await tocar(visita, 'Rola de out');
  await renglon(local, 'Rola de out').getByRole('button', { name: 'Defensa' }).click();
  await local.getByLabel('Lo sacó').selectOption({ label: 'Jugador 2-3' });
  await local.getByLabel('Asistió', { exact: true }).selectOption({ label: 'Jugador 2-6' });
  await tocar(local, 'Guardar detalle');
  await expect(local.getByRole('dialog')).toHaveCount(0);
  await guardado(local);

  const { tablas } = await leerBase(local);
  const fildeos = tablas.jugadas.filter((j) => j.tipo === 'fildeo').map((j) => j.datos);
  expect(fildeos[0]).toMatchObject({ sucias: [demo.ids.jugadores[0][0]], outs: [] });
  expect(fildeos[1].outs).toEqual([
    { saca: demo.ids.jugadores[1][2], asisten: [demo.ids.jugadores[1][5]] },
  ]);
  // Abrirlo otra vez cambia el mismo, no agrega otro.
  await renglon(local, 'Rola de out').getByRole('button', { name: 'Defensa' }).click();
  await expect(local.getByLabel('Lo sacó')).toHaveValue(demo.ids.jugadores[1][2]);
  await local.getByLabel('Error de').selectOption({ label: 'Jugador 2-4' });
  await tocar(local, 'Guardar detalle');
  await expect(renglon(visita, 'Error de Jugador 2-4')).toBeVisible();
  await guardado(local);
  expect((await leerBase(local)).tablas.jugadas.filter((j) => j.tipo === 'fildeo')).toHaveLength(2);
});

test('si el rival se quedó sin señal, se puede empezar la mitad propia', async ({ context }) => {
  const { visita, local } = await dosPaginas(context);
  await tocar(visita, 'Ponche');
  await expect(renglon(local, 'Ponche')).toBeVisible();
  await tocar(local, 'Empezar nuestra mitad');
  await tocar(local, '¿Ya terminó la del otro? Toca otra vez');
  await expect(anotar(local)).toContainText('Baja 1ª · Batea Jugador 2-1');
  await tocar(local, 'Jonrón');
  await expect(total(local, 1)).toHaveText('1');
  await expect(local.getByText('Faltan jugadas de Equipo 1 por llegar')).toBeVisible();
  await expect(anotar(local)).toContainText('Baja 1ª · Batea Jugador 2-2');
  await guardado(local);
  expect((await leerBase(local)).tablas.jugadas.map((j) => j.media)).toEqual([0, 1]);

  // El que estaba atrás termina su mitad y todo cuadra solo.
  await expect(anotar(visita)).toContainText('Alta 1ª · Batea Jugador 1-2');
  await tocar(visita, 'Jonrón');
  await expect(total(visita, 0)).toHaveText('1');
  await tocar(visita, 'Ponche');
  await expect(renglon(visita, 'Jugador 1-3: Ponche')).toBeVisible();
  await tocar(visita, 'Ponche');
  await expect(local.getByText('Faltan jugadas de')).toHaveCount(0);
  await expect(total(local, 0)).toHaveText('1');
  await expect(anotar(local)).toContainText('Baja 1ª · Batea Jugador 2-2');
});

test('cerrar avisa lo que falta; solo el administrador reabre', async ({ context }) => {
  const { visita, local, demo, ruta } = await dosPaginas(context);
  await tocar(visita, 'Ponche');
  await expect(renglon(local, 'Ponche')).toBeVisible();
  await tocar(local, 'Empezar nuestra mitad');
  await tocar(local, '¿Ya terminó la del otro? Toca otra vez');
  await tocar(local, 'Jonrón');
  await expect(local.getByText('Faltan jugadas de Equipo 1 por llegar')).toBeVisible();
  await tocar(local, 'Cerrar juego');
  const hoja = local.getByRole('dialog', { name: 'Cerrar juego' });
  await expect(hoja).toContainText('Faltan jugadas de Equipo 1 por llegar.');
  await expect(hoja).toContainText('Con el juego cerrado ya no entran.');
  await tocar(local, 'Cerrar');

  // Con algo sin enviar en este teléfono también se dice.
  await context.setOffline(true);
  await tocar(local, 'Jonrón');
  await tocar(local, 'Cerrar juego');
  await expect(hoja).toContainText('En este teléfono queda 1 jugada sin guardar.');
  await context.setOffline(false);
  await guardado(local);
  await expect(hoja).not.toContainText('sin guardar');
  await hoja.getByLabel('Lanzador ganador').selectOption({ label: 'Jugador 2-1' });
  await tocar(local, 'Cerrar el juego');
  await tocar(local, 'Faltan jugadas. ¿Cerrar así? Toca otra vez');
  for (const page of [visita, local]) {
    await expect(page.getByText('FINAL')).toBeVisible();
    await expect(boton(page, 'Reabrir')).toHaveCount(0);
    await expect(boton(page, 'Corregir')).toHaveCount(0);
    await expect(anotar(page)).toBeHidden();
  }
  const admin = await abrirComo(context, demo.ids.admin, ruta);
  await tocar(admin, 'Reabrir');
  await tocar(admin, '¿Seguro? Toca otra vez');
  await expect(anotar(visita)).toBeVisible();
  const { tablas } = await leerBase(admin);
  expect(tablas.juegos[0].lanzador_ganador).toBe(demo.ids.jugadores[1][0]);
});

test('el marcador oficial se ve con su motivo y sigue al recargar', async ({ context }) => {
  const { visita, demo, ruta } = await dosPaginas(context);
  const admin = await abrirComo(context, demo.ids.admin, ruta);
  await tocar(admin, 'Marcador oficial');
  const hoja = admin.getByRole('dialog');
  await hoja.getByLabel('Equipo 1').fill('0');
  await hoja.getByLabel('Equipo 2').fill('7');
  await hoja.getByLabel('Motivo').fill('No se presentó');
  await tocar(admin, 'Guardar marcador');
  await expect(visita.getByText('Oficial: No se presentó')).toBeVisible();
  await admin.reload();
  await expect(total(admin, 1)).toHaveText('7');
  await expect(admin.getByText('Oficial: No se presentó')).toBeVisible();
  await tocar(admin, 'Marcador oficial');
  await tocar(admin, 'Quitar el oficial');
  await expect(total(admin, 1)).toHaveText('0');
});

test('un suplente autorizado anota por ese equipo', async ({ context }) => {
  const { demo, ruta } = await dosPaginas(context);
  const admin = await abrirComo(context, demo.ids.admin, ruta);
  await tocar(admin, 'Suplentes');
  await admin.getByLabel('Persona').selectOption({ label: 'Lector Prueba' });
  await tocar(admin, 'Autorizar');
  await expect(admin.getByText('Lector Prueba anota por Equipo 1')).toBeVisible();
  const lector = await abrirComo(context, demo.ids.lector, ruta);
  await tocar(lector, 'Sencillo');
  await expect(renglon(lector, 'Sencillo')).toContainText('Anotó Lector Prueba');
  await guardado(lector);
});

test('deshacer una jugada que el servidor rechazó no deja nada colgado', async ({ context }) => {
  const { visita, demo, ruta } = await dosPaginas(context);
  await tocar(visita, 'Jonrón');
  // Primero que se vea: el «Todo guardado» de antes del toque no cuenta.
  await expect(total(visita, 0)).toHaveText('1');
  await guardado(visita);
  await context.setOffline(true);
  await tocar(visita, 'Jonrón');
  await expect(total(visita, 0)).toHaveText('2');
  // Mientras no tenía señal, el administrador cerró el juego.
  await visita.evaluate(() => {
    const clave = Object.keys(localStorage).find((k) => localStorage[k].includes('"tablas"'));
    const datos = JSON.parse(localStorage.getItem(clave));
    datos.tablas.juegos[0].estado = 'final';
    localStorage.setItem(clave, JSON.stringify(datos));
  });
  await tocar(visita, 'Deshacer');
  await context.setOffline(false);
  await expect(visita.getByText('No se pudo guardar').first()).toBeVisible();
  await expect(visita.getByText('FINAL')).toBeVisible();
  await expect(total(visita, 0)).toHaveText('1');
  await expect(boton(visita, 'Deshacer')).toHaveCount(0);
  const admin = await abrirComo(context, demo.ids.admin, ruta);
  await expect(total(admin, 0)).toHaveText('1');
});
