import { expect, test } from '@playwright/test';
import { uuid } from '../apoyo/liga-demo.js';
import { MARCA, abrirComo, leerBase, sembrar } from './apoyo.js';

const llenarAcceso = async (page, correo, clave) => {
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Clave').fill(clave);
};

/** Escribe en la cola del teléfono una jugada que la base ya rechazó. */
async function sembrarRechazada(page, entrada) {
  await page.evaluate(
    (fila) =>
      new Promise((listo, falla) => {
        const abrir = indexedDB.open('libreta');
        abrir.onerror = () => falla(abrir.error);
        abrir.onsuccess = () => {
          const db = abrir.result;
          const tx = db.transaction('cola', 'readwrite');
          tx.objectStore('cola').add(fila);
          tx.oncomplete = () => {
            db.close();
            listo();
          };
        };
      }),
    entrada,
  );
  await page.reload();
}

const jugadaRechazada = (demo, codigo = 'juego_no_en_vivo') => ({
  op: 'insertar',
  usuario_id: demo.ids.managers[0],
  codigo,
  fila: {
    id: uuid(8, 1),
    juego_id: demo.ids.juego,
    equipo_id: demo.ids.equipos[0],
    media: 0,
    pos: 1,
    tipo: 'turno',
    datos: {
      resultado: 'K',
      bateador_id: demo.ids.jugadores[0][0],
      movs: [[0, 0]],
      impulsadas: 0,
    },
  },
});

test('una persona nueva entra con el enlace que creó el administrador', async ({ context }) => {
  const demo = await sembrar(context);
  const admin = await abrirComo(context, demo.ids.admin, '#/ajustes');
  await admin.getByRole('region', { name: 'Invitar' }).getByLabel('Equipo').selectOption({
    label: 'Equipo 2',
  });
  await admin.getByRole('button', { name: 'Crear enlace' }).click();
  const enlace = await admin.getByLabel('Enlace de invitación').inputValue();
  expect(enlace).toContain('#/invitacion/');

  const nueva = await context.newPage();
  await nueva.goto(enlace);
  await llenarAcceso(nueva, 'nueva@prueba.test', 'clave-nueva');
  await nueva.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await nueva.getByLabel('Tu nombre').fill('Persona Nueva');
  await nueva.getByRole('button', { name: 'Entrar a la liga' }).click();
  await expect(nueva).toHaveURL(/#\/liga$/);
  await expect(nueva.getByRole('navigation')).toBeVisible();

  const { tablas } = await leerBase(nueva);
  const perfil = tablas.perfiles.find((p) => p.nombre === 'Persona Nueva');
  expect(tablas.miembros.find((m) => m.usuario_id === perfil.id)).toMatchObject({
    rol: 'manager',
    equipo_id: demo.ids.equipos[1],
  });
});

test('sin invitación solo se pide un código', async ({ context }) => {
  await sembrar(context);
  const page = await context.newPage();
  await page.goto('/#/liga');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await llenarAcceso(page, 'sola@prueba.test', 'clave-larga');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByLabel('Código de invitación')).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByText('Equipo 1')).toHaveCount(0);

  // Ni escribiendo la dirección a mano.
  await page.goto('/#/ajustes');
  await expect(page.getByLabel('Código de invitación')).toBeVisible();

  await page.getByLabel('Código de invitación').fill('inventado');
  await page.getByLabel('Tu nombre').fill('Sola');
  await page.getByRole('button', { name: 'Entrar a la liga' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Ese código no sirve. Pide otro al administrador.',
  );

  await page.getByRole('button', { name: 'Crear la liga' }).click();
  await page.getByLabel('Nombre de la liga').fill('Otra liga');
  await page.getByLabel('Tu nombre').fill('Sola');
  await page.getByRole('button', { name: 'Crear la liga' }).click();
  await expect(page.getByRole('alert')).toHaveText('La liga ya existe; pide una invitación.');
});

test('la primera persona crea la liga y queda de administradora', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await llenarAcceso(page, 'primera@prueba.test', 'clave-larga');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await page.getByRole('button', { name: 'Crear la liga' }).click();
  await page.getByLabel('Nombre de la liga').fill('Liga Nueva');
  await page.getByLabel('Tu nombre').fill('Primera');
  await page.getByRole('button', { name: 'Crear la liga' }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.goto('/#/ajustes');
  await expect(page.getByRole('region', { name: 'Reglas de la liga' })).toBeVisible();
});

test('la clave incorrecta se dice en una alerta', async ({ context }) => {
  await sembrar(context);
  const page = await context.newPage();
  await page.goto('/#/entrar');
  await llenarAcceso(page, 'persona1@prueba.test', 'otra-clave');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Correo o clave incorrectos.');
  await page.getByLabel('Clave').fill('clave-de-prueba');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/#\/liga$/);
  await expect(page.getByRole('status')).toHaveText('Todo guardado');
});

test('un manager no ve lo del administrador', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/ajustes');
  await expect(page.getByRole('region', { name: 'Tu cuenta' })).toBeVisible();
  for (const nombre of ['Reglas de la liga', 'Invitar', 'Miembros']) {
    await expect(page.getByRole('region', { name: nombre })).toHaveCount(0);
  }
  await page.getByLabel('Colores').selectOption('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('el administrador cambia reglas y miembros', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.admin, '#/ajustes');
  const reglas = page.getByRole('region', { name: 'Reglas de la liga' });
  await reglas.getByLabel('Entradas por juego').fill('5');
  await reglas.getByLabel('Se permite robar bases').uncheck();
  await reglas.getByRole('button', { name: 'Quitar este nocaut' }).first().click();
  await reglas.getByRole('button', { name: 'Guardar reglas' }).click();
  await expect(reglas.getByText('Reglas guardadas.')).toBeVisible();

  const miembros = page.getByRole('region', { name: 'Miembros' });
  await miembros.getByText('Lector Prueba').click();
  const lector = miembros.locator('details', { hasText: 'Lector Prueba' });
  await lector.getByRole('button', { name: 'Quitar de la liga' }).click();
  await lector.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await expect(miembros.getByText('Lector Prueba')).toHaveCount(0);

  const { tablas } = await leerBase(page);
  expect(tablas.ligas[0]).toMatchObject({
    entradas: 5,
    permite_robos: false,
    nocaut: [{ carreras: 10, entrada: 5 }],
  });
  expect(tablas.miembros.some((m) => m.usuario_id === demo.ids.lector)).toBe(false);
});

test('una jugada rechazada se ve, se reintenta y se descarta', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/ajustes');
  await expect(page.getByRole('status')).toHaveText('Todo guardado');
  await sembrarRechazada(page, jugadaRechazada(demo));

  const rechazos = page.getByRole('region', { name: 'No se pudo guardar' });
  await expect(rechazos).toContainText('Alta 1ª · Jugador 1-1: Ponche');
  await expect(rechazos).toContainText('El juego no está en vivo.');

  // Reintentar con el juego todavía sin empezar la deja donde estaba.
  await rechazos.getByRole('button', { name: 'Reintentar' }).click();
  await expect(rechazos).toContainText('El juego no está en vivo.');

  // «Salir» avisa antes: un solo toque no sale.
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  const seguro = page.getByRole('button', { name: /Queda 1 jugada sin guardar/ });
  await expect(seguro).toBeVisible();

  await rechazos.getByRole('button', { name: 'Descartar' }).click();
  await rechazos.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await expect(rechazos).toHaveCount(0);
  await expect(page.locator('.estado-sinc')).toHaveText('Todo guardado');
});

test('al salir se borran las copias y se conserva la cola', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/ajustes');
  await expect(page.getByRole('status')).toHaveText('Todo guardado');
  await sembrarRechazada(page, jugadaRechazada(demo));
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await page.getByRole('button', { name: /Queda 1 jugada sin guardar/ }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();

  const guardado = await page.evaluate(
    () =>
      new Promise((listo) => {
        const abrir = indexedDB.open('libreta');
        abrir.onsuccess = () => {
          const tx = abrir.result.transaction(['cola', 'copias']);
          const cola = tx.objectStore('cola').count();
          const copias = tx.objectStore('copias').count();
          tx.oncomplete = () => listo({ cola: cola.result, copias: copias.result });
        };
      }),
  );
  expect(guardado).toEqual({ cola: 1, copias: 0 });
  expect(await page.evaluate((clave) => sessionStorage.getItem(clave), `${MARCA}:sesion`)).toBe(
    null,
  );
});

test('sin señal abre con lo guardado y no deja salir', async ({ context }) => {
  const demo = await sembrar(context);
  const page = await abrirComo(context, demo.ids.managers[0], '#/ajustes');
  await expect(page.getByRole('status')).toHaveText('Todo guardado');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Tu cuenta' })).toBeVisible();
  await expect(page.locator('.estado-sinc')).toHaveText('Sin señal');
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Sin señal. Intenta otra vez cuando vuelva.');
  await context.setOffline(false);
});
