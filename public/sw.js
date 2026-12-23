/* Service worker de Diamante 7. Solo toca archivos propios: nunca Supabase ni otras páginas. */
const CACHE = 'libreta-v2';
const BASICOS = ['./', './manifest.webmanifest', './icono.svg', './logo.svg'];
const ESPERA_RED_MS = 4000;
// Un servidor que responde `Vary: Origin` haría que los módulos guardados no se encontraran.
const SIN_VARY = { ignoreVary: true };

async function precargar() {
  const cache = await caches.open(CACHE);
  const respuesta = await fetch('./manifiesto-archivos.json', { cache: 'no-store' });
  const manifiesto = await respuesta.json();
  const archivos = new Set();
  for (const entrada of Object.values(manifiesto)) {
    for (const nombre of [entrada.file, ...(entrada.css ?? []), ...(entrada.assets ?? [])]) {
      archivos.add(`./${nombre}`);
    }
  }
  const faltan = [];
  for (const archivo of archivos) {
    if (!(await cache.match(archivo, SIN_VARY))) faltan.push(archivo);
  }
  await cache.addAll([...BASICOS, ...faltan]);
}

async function navegar(event) {
  const red = fetch(event.request);
  red.catch(() => undefined);
  const limite = new Promise((_, rechazar) => {
    setTimeout(() => rechazar(new Error('red lenta')), ESPERA_RED_MS);
  });
  try {
    const respuesta = await Promise.race([red, limite]);
    event.waitUntil(precargar().catch(() => undefined));
    return respuesta;
  } catch {
    return (await caches.match('./', SIN_VARY)) ?? red;
  }
}

async function deCacheORed(request) {
  const guardada = await caches.match(request, SIN_VARY);
  if (guardada) return guardada;
  const respuesta = await fetch(request);
  if (respuesta.ok && request.url.includes('/assets/')) {
    const cache = await caches.open(CACHE);
    await cache.put(request, respuesta.clone());
  }
  return respuesta;
}

self.addEventListener('install', (event) => {
  event.waitUntil(precargar().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nombres) =>
        Promise.all(nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/manifiesto-archivos.json')) return;
  event.respondWith(request.mode === 'navigate' ? navegar(event) : deCacheORed(request));
});
