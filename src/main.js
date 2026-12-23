import { crearDatos } from 'backend-elegido';
import { el } from './nucleo/dom.js';
import { aplicarTema } from './nucleo/tema.js';
import { boton, listaRechazadas, mensajeDe } from './pantallas/piezas.js';
import { abrirLibreta, crearCola } from './sinc/cola.js';
import { conCopias, crearCopias, precargar } from './sinc/copias.js';
import { crearSincronizador } from './sinc/sincronizador.js';

const MODULOS = import.meta.glob([
  './pantallas/*.js',
  '!./pantallas/{piezas,calendario-admin,temporada-vista}.js',
]);

export const PANTALLAS = [
  { ruta: 'liga', modulo: 'liga', titulo: 'Liga', menu: true },
  { ruta: 'ranking', modulo: 'stats', titulo: 'Ranking', menu: true },
  { ruta: 'equipos', modulo: 'equipos', titulo: 'Equipos', menu: true },
  { ruta: 'calendario', modulo: 'calendario', titulo: 'Calendario', menu: true },
  { ruta: 'stats', modulo: 'stats', titulo: 'Stats', menu: true },
  { ruta: 'ajustes', modulo: 'ajustes', titulo: 'Ajustes', menu: true },
  { ruta: 'juego', modulo: 'juego', titulo: 'Juego', menu: false },
  { ruta: 'entrar', modulo: 'entrar', titulo: 'Entrar', menu: false, publica: true },
  { ruta: 'invitacion', modulo: 'entrar', titulo: 'Invitación', menu: false, publica: true },
];

const menu = document.getElementById('menu');
const principal = document.getElementById('principal');
const envio = el('p', { class: 'estado-sinc', role: 'status', hidden: true });
const rechazos = el('div');
menu.after(envio, rechazos);

const base = crearDatos();
const libreta = abrirLibreta();

/** Lo de la persona que está dentro: `{usuarioId, datos, sinc, copias, perfil, haySenal}`. */
let sesion = null;
let limpiar = null;
let vuelta = 0;
let rechazadasVistas = '';

const cargador = (pantalla) => MODULOS[`./pantallas/${pantalla.modulo}.js`];
const ir = (ruta) => {
  if (location.hash === ruta) mostrar();
  else location.hash = ruta;
};

function leerRuta() {
  const [ruta, ...partes] = location.hash.replace(/^#\/?/, '').split('/');
  return { ruta: ruta || 'liga', partes };
}

/* ---------- Estado del envío ---------- */

function textoDeEnvio({ situacion, pendientes }, haySenal) {
  if (situacion === 'rechazadas') return ['rechazadas', 'No se pudo guardar'];
  const cuantas = `${pendientes} ${pendientes === 1 ? 'jugada' : 'jugadas'} por enviar`;
  if (!haySenal || situacion === 'sin-senal') {
    return ['sin-senal', pendientes ? `Sin señal · ${cuantas}` : 'Sin señal'];
  }
  return pendientes ? ['pendiente', cuantas] : ['guardado', 'Todo guardado'];
}

async function pintarRechazadas({ sinc, datos, perfil }, rechazadas) {
  const vistas = rechazadas.map((r) => `${r.clave}:${r.codigo}`).join();
  if (vistas === rechazadasVistas) return;
  rechazadasVistas = vistas;
  if (!vistas) return rechazos.replaceChildren();
  rechazos.replaceChildren(listaRechazadas({ sinc }));
  // Los nombres salen de la copia; si no hay, se queda «Jugador».
  const jugadores = await datos.listar('jugadores', { liga_id: perfil?.liga?.id }).catch(() => []);
  if (vistas !== rechazadasVistas || !jugadores.length) return;
  const nombres = new Map(jugadores.map((j) => [j.id, j.nombre]));
  rechazos.replaceChildren(listaRechazadas({ sinc, nombre: (id) => nombres.get(id) ?? 'Jugador' }));
}

function pintarEnvio() {
  const visible = Boolean(sesion?.perfil?.liga);
  envio.hidden = !visible;
  if (!visible) {
    rechazadasVistas = '';
    rechazos.replaceChildren();
    return;
  }
  const estado = sesion.sinc.estado();
  const [clave, texto] = textoDeEnvio(estado, sesion.haySenal && navigator.onLine);
  envio.dataset.estado = clave;
  if (envio.textContent !== texto) envio.textContent = texto;
  pintarRechazadas(sesion, estado.rechazadas);
}

/* ---------- Sesión ---------- */

function soltarSesion() {
  sesion?.sinc.detener();
  sesion = null;
  pintarEnvio();
}

/** Deja `sesion` al día con quien entró. Devuelve null si no hay nadie. */
async function abrirSesion() {
  const guardada = await base.sesion();
  if (sesion?.usuarioId === guardada?.usuario_id && sesion) return sesion;
  soltarSesion();
  if (!guardada) return null;
  const usuarioId = guardada.usuario_id;
  const db = await libreta;
  const copias = crearCopias(db);
  const nueva = { usuarioId, copias, perfil: null, haySenal: true };
  nueva.datos = conCopias({
    datos: base,
    copias,
    usuarioId,
    alSenal(hay) {
      nueva.haySenal = hay;
      pintarEnvio();
    },
  });
  nueva.sinc = crearSincronizador({
    datos: base,
    cola: crearCola(db),
    usuarioId,
    copias,
    alCambiar: pintarEnvio,
  });
  nueva.sinc.escuchar((op) => {
    // Si una jugada llegó, hay señal.
    if (op) nueva.haySenal = true;
    pintarEnvio();
  });
  if (sesion) return sesion;
  sesion = nueva;
  await nueva.sinc.iniciar();
  return nueva;
}

async function traerPerfil(actual) {
  actual.perfil = await actual.datos.miPerfil();
  pintarEnvio();
  precargar(actual.datos, actual.perfil).catch((error) => {
    if (error.codigo !== 'sin_senal') console.error(error);
  });
}

async function salir() {
  const { copias, usuarioId } = sesion;
  await base.salir();
  await copias.borrar(usuarioId);
  ir('#/entrar');
}

/** Vuelve a leer el perfil, por ejemplo tras canjear un código o cambiar las reglas. */
async function recargar(ruta) {
  await traerPerfil(sesion);
  if (ruta) ir(ruta);
}

/* ---------- Pantallas ---------- */

function pintarMenu(ruta) {
  menu.hidden = !sesion?.perfil?.liga;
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

function decir(texto, ...hijos) {
  principal.replaceChildren(el('p', { class: 'empty', text: texto }), ...hijos);
}

/** Pone la pantalla de esta ruta. `sigue()` es falso si mientras tanto se abrió otra. */
async function montar(pantalla, { ruta, partes }, sigue) {
  const actual = await abrirSesion();
  if (actual && !actual.perfil) await traerPerfil(actual);
  if (!sigue()) return;
  pintarMenu(ruta);
  const enLiga = Boolean(actual?.perfil?.liga);
  if (!enLiga && !pantalla.publica) return ir('#/entrar');
  if (enLiga && ruta === 'entrar') return ir('#/liga');
  const raiz = el('div');
  const modulo = await cargador(pantalla)();
  if (!sigue()) return;
  principal.replaceChildren(raiz);
  const ctx = {
    ruta,
    partes,
    datos: actual?.datos ?? base,
    perfil: actual?.perfil ?? null,
    sinc: actual?.sinc ?? null,
    ir,
    salir,
    recargar,
  };
  const fin = await modulo.pintar(raiz, ctx);
  if (typeof fin !== 'function') return;
  if (sigue()) limpiar = fin;
  else fin();
}

async function mostrar() {
  const turno = ++vuelta;
  limpiar?.();
  limpiar = null;
  const destino = leerRuta();
  const pantalla = PANTALLAS.find((p) => p.ruta === destino.ruta);
  if (!pantalla || !cargador(pantalla)) {
    pintarMenu(destino.ruta);
    decir('Esa página no existe.', el('a', { href: '#/liga', text: 'Volver a la liga' }));
    return;
  }
  if (!base.estaConfigurado()) {
    pintarMenu(destino.ruta);
    decir('Falta configurar la conexión con la base.');
    return;
  }
  if (!principal.childElementCount) decir('Cargando…');
  try {
    await montar(pantalla, destino, () => turno === vuelta);
  } catch (error) {
    if (turno !== vuelta) return;
    principal.replaceChildren(
      el('p', { class: 'err', role: 'alert', text: mensajeDe(error) }),
      boton('Reintentar', mostrar),
    );
  }
}

aplicarTema();
document.getElementById('saltar').addEventListener('click', (evento) => {
  evento.preventDefault();
  principal.focus();
});
addEventListener('hashchange', mostrar);
addEventListener('online', () => {
  if (sesion) sesion.haySenal = true;
  pintarEnvio();
});
// Con mala señal el teléfono no siempre avisa que volvió: mientras diga «Sin señal», se pregunta.
setInterval(() => {
  if (sesion?.perfil && !sesion.haySenal && document.visibilityState === 'visible') {
    sesion.datos.miPerfil().catch(() => undefined);
  }
}, 15000);
addEventListener('offline', pintarEnvio);
base.alCambiarSesion((usuarioId) => {
  if (usuarioId !== (sesion?.usuarioId ?? null)) mostrar();
});
mostrar();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.error(error));
}
