import { ligaDemo } from '../apoyo/liga-demo.js';

/** Misma cadena que `MARCA` en src/datos/memoria.js. */
export const MARCA = 'BACKEND_DE_PRUEBA_EN_MEMORIA';

/** Deja la liga de prueba en el localStorage que comparten todas las páginas del contexto. */
export async function sembrar(context, opciones) {
  const demo = ligaDemo(opciones);
  const valor = JSON.stringify({
    version: 1,
    usuarios: demo.usuarios,
    tablas: demo.tablas,
    imagenes: {},
  });
  await context.addInitScript(
    ([clave, texto]) => {
      if (!localStorage.getItem(clave)) localStorage.setItem(clave, texto);
    },
    [MARCA, valor],
  );
  return demo;
}

/** Abre una página nueva con la sesión de ese usuario (la sesión vive en sessionStorage). */
export async function abrirComo(context, usuarioId, ruta = '#/liga') {
  const page = await context.newPage();
  await page.addInitScript(
    ([clave, id]) => {
      if (!sessionStorage.getItem(clave)) sessionStorage.setItem(clave, id);
    },
    [`${MARCA}:sesion`, usuarioId],
  );
  await page.goto(`/${ruta}`);
  return page;
}

/** Lee la base de prueba completa. */
export async function leerBase(page) {
  return page.evaluate((clave) => JSON.parse(localStorage.getItem(clave) ?? 'null'), MARCA);
}

/** Atrasa cada escritura del backend de prueba para imitar una señal lenta. */
export async function ponerDemora(page, ms) {
  await page.evaluate(
    ([clave, valor]) => localStorage.setItem(clave, valor),
    [`${MARCA}:demora`, String(ms)],
  );
}
