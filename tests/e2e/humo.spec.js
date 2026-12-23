import { expect, test } from '@playwright/test';

const SERVIDORES = {
  producción: 'http://127.0.0.1:4173',
  prueba: 'http://127.0.0.1:4174',
};

for (const [nombre, base] of Object.entries(SERVIDORES)) {
  test(`la versión de ${nombre} abre y se puede instalar`, async ({ page }) => {
    const errores = [];
    page.on('pageerror', (error) => errores.push(error.message));
    await page.goto(base);
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
      'Diamante 7 · Sóftbol',
    );
    const activo = await page.evaluate(async () => {
      const registro = await navigator.serviceWorker.ready;
      return Boolean(registro.active);
    });
    expect(activo).toBe(true);
    const manifiesto = await page.evaluate(async () => {
      const enlace = document.querySelector('link[rel="manifest"]');
      return (await fetch(enlace.href)).json();
    });
    expect(manifiesto.short_name).toBe('Diamante 7');
    expect(errores).toEqual([]);
  });
}

test('una dirección que no existe lo dice', async ({ page }) => {
  await page.goto('/#/no-existe');
  await expect(page.getByText('Esa página no existe.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volver a la liga' })).toBeVisible();
});

test('cabe en 320 px de ancho', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});
