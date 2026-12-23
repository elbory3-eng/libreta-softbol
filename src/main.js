import { el } from './nucleo/dom.js';

const MODULOS = import.meta.glob('./pantallas/*.js');

export const PANTALLAS = [
  { ruta: 'liga', modulo: 'liga', titulo: 'Liga', menu: true },
  { ruta: 'ranking', modulo: 'stats', titulo: 'Ranking', menu: true },
  { ruta: 'equipos', modulo: 'equipos', titulo: 'Equipos', menu: true },
  { ruta: 'calendario', modulo: 'calendario', titulo: 'Calendario', menu: true },
  { ruta: 'stats', modulo: 'stats', titulo: 'Stats', menu: true },
  { ruta: 'ajustes', modulo: 'ajustes', titulo: 'Ajustes', menu: true },
  { ruta: 'juego', modulo: 'juego', titulo: 'Juego', menu: false },
  { ruta: 'entrar', modulo: 'entrar', titulo: 'Entrar', menu: false },
  { ruta: 'invitacion', modulo: 'entrar', titulo: 'Invitación', menu: false },
];

const menu = document.getElementById('menu');
const principal = document.getElementById('principal');
let limpiar = null;
let vuelta = 0;

const cargador = (pantalla) => MODULOS[`./pantallas/${pantalla.modulo}.js`];

function leerRuta() {
  const [ruta, ...partes] = location.hash.replace(/^#\/?/, '').split('/');
  return { ruta: ruta || 'liga', partes };
}

function pintarMenu(ruta) {
  menu.replaceChildren(
    ...PANTALLAS.filter((p) => p.menu && cargador(p)).map((p) =>
      el('a', {
        href: `#/${p.ruta}`,
        text: p.titulo,
        'aria-current': p.ruta === ruta ? 'page' : null,
      }),
    ),
  );
}

async function mostrar() {
  const turno = ++vuelta;
  limpiar?.();
  limpiar = null;
  const { ruta, partes } = leerRuta();
  const pantalla = PANTALLAS.find((p) => p.ruta === ruta);
  const cargar = pantalla && cargador(pantalla);
  pintarMenu(ruta);
  if (!cargar) {
    principal.replaceChildren(
      el('p', { class: 'empty', text: 'Esa página no existe.' }),
      el('a', { href: '#/liga', text: 'Volver a la liga' }),
    );
    return;
  }
  const raiz = el('div');
  try {
    const modulo = await cargar();
    if (turno !== vuelta) return;
    principal.replaceChildren(raiz);
    const fin = await modulo.pintar(raiz, { ruta, partes });
    if (typeof fin !== 'function') return;
    if (turno === vuelta) limpiar = fin;
    else fin();
  } catch (error) {
    console.error(error);
    if (turno !== vuelta) return;
    principal.replaceChildren(
      el('p', { class: 'err', role: 'alert', text: 'No se pudo abrir esta pantalla.' }),
      el('button', { class: 'btn', type: 'button', text: 'Reintentar', onclick: mostrar }),
    );
  }
}

document.getElementById('saltar').addEventListener('click', (evento) => {
  evento.preventDefault();
  principal.focus();
});
addEventListener('hashchange', mostrar);
mostrar();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.error(error));
}
