import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCA, crearDatos } from '../../src/datos/memoria.js';
import { ErrorDatos } from '../../src/datos/contrato.js';
import { abrirLibreta, conPendientes, crearCola } from '../../src/sinc/cola.js';
import { conCopias, crearCopias, precargar } from '../../src/sinc/copias.js';
import { abrirJuego } from '../../src/sinc/en-vivo.js';
import { crearSincronizador } from '../../src/sinc/sincronizador.js';
import { ligaDemo, uuid } from '../apoyo/liga-demo.js';
import { almacenFalso, canalFalso } from '../apoyo/navegador-falso.js';

let demo;
let almacen;
let canal;
let db;
let red;
let esperas;
let numero = 0;
const abiertos = [];

beforeEach(async () => {
  demo = ligaDemo({ estado: 'en_vivo' });
  almacen = almacenFalso();
  almacen.setItem(
    MARCA,
    JSON.stringify({ version: 1, usuarios: demo.usuarios, tablas: demo.tablas, imagenes: {} }),
  );
  canal = canalFalso();
  numero += 1;
  db = await abrirLibreta(`libreta-${numero}`);
  red = { hay: true };
  esperas = [];
});
afterEach(() => {
  while (abiertos.length) abiertos.pop()();
  db.close();
  vi.restoreAllMocks();
});

const tablas = () => JSON.parse(almacen.getItem(MARCA)).tablas;
const cambiarBase = (fn) => {
  const base = JSON.parse(almacen.getItem(MARCA));
  fn(base.tablas);
  almacen.setItem(MARCA, JSON.stringify(base));
};

function datosDe(uid) {
  const sesion = almacenFalso();
  sesion.setItem(`${MARCA}:sesion`, uid);
  return crearDatos({ almacen, sesion, canal, enLinea: () => red.hay });
}

/** Un teléfono: datos, cola y sincronizador. `esperar` queda en la mano de la prueba. */
async function telefono(
  uid = demo.ids.managers[0],
  { datos = datosDe(uid), base = db, ...o } = {},
) {
  const cola = crearCola(base);
  const sinc = crearSincronizador({
    datos,
    cola,
    usuarioId: uid,
    esperar: (ms) => new Promise((listo) => esperas.push({ ms, listo })),
    ...o,
  });
  await sinc.iniciar();
  abiertos.push(() => sinc.detener());
  return { datos, cola, sinc };
}

const fila = (n, resto) => ({
  id: uuid(8, n),
  juego_id: demo.ids.juego,
  equipo_id: demo.ids.equipos[0],
  media: 0,
  pos: n,
  tipo: 'turno',
  datos: {
    resultado: 'K',
    bateador_id: demo.ids.jugadores[0][n % 10],
    movs: [[0, 0]],
    impulsadas: 0,
  },
  ...resto,
});
const insertar = (n, resto) => ({ op: 'insertar', fila: fila(n, resto) });
const cambiar = (n, cambios) => ({
  op: 'cambiar',
  id: uuid(8, n),
  juego_id: demo.ids.juego,
  cambios,
});
const enBase = () => tablas().jugadas.map((j) => [j.id, j.pos]);
const quieto = (sinc) => vi.waitFor(() => expect(sinc.estado().situacion).toBe('guardado'));

describe('envío', () => {
  it('20 jugadas seguidas con el servidor lento llegan todas, en orden y sin repetir', async () => {
    almacen.setItem(`${MARCA}:demora`, '3');
    const { sinc } = await telefono();
    for (let n = 1; n <= 20; n += 1) await sinc.agregar(insertar(n));
    await quieto(sinc);
    expect(enBase()).toEqual(Array.from({ length: 20 }, (_, i) => [uuid(8, i + 1), i + 1]));
  });

  it('si se guardó pero la respuesta se perdió, cuenta como enviada', async () => {
    const datos = datosDe(demo.ids.managers[0]);
    const enviar = datos.enviarJugada;
    let veces = 0;
    datos.enviarJugada = async (f) => {
      await enviar(f);
      veces += 1;
      if (veces === 1) throw new ErrorDatos('sin_senal');
    };
    const { sinc } = await telefono(undefined, { datos });
    await sinc.agregar(insertar(1));
    await vi.waitFor(() => expect(esperas).toHaveLength(1));
    expect(sinc.estado()).toMatchObject({ situacion: 'sin-senal', pendientes: 1 });
    esperas[0].listo();
    await quieto(sinc);
    expect(enBase()).toHaveLength(1);

    // Igual si entre medio el juego se cerró: el rechazo no la da por perdida.
    veces = 0;
    await sinc.agregar(insertar(2));
    await vi.waitFor(() => expect(esperas).toHaveLength(2));
    cambiarBase((t) => (t.juegos[0].estado = 'final'));
    esperas[1].listo();
    await quieto(sinc);
    expect(enBase()).toHaveLength(2);
  });

  it('sin señal la cola queda en el disco y sale sola al volver, aunque se cierre la app', async () => {
    red.hay = false;
    const primero = await telefono();
    await primero.sinc.agregar(insertar(1));
    await primero.sinc.agregar(insertar(2));
    await vi.waitFor(() => expect(primero.sinc.estado().situacion).toBe('sin-senal'));
    primero.sinc.detener();
    expect(await primero.cola.todas(demo.ids.managers[0])).toHaveLength(2);

    const { sinc } = await telefono();
    expect(sinc.estado().pendientes).toBe(2);
    await vi.waitFor(() => expect(esperas.length).toBeGreaterThan(0));
    red.hay = true;
    esperas.at(-1).listo();
    await quieto(sinc);
    expect(enBase()).toHaveLength(2);
  });

  it('espera 1, 2, 4, 8, 16 y luego 30 segundos', async () => {
    red.hay = false;
    const { sinc } = await telefono();
    await sinc.agregar(insertar(1));
    for (let i = 1; i <= 7; i += 1) {
      await vi.waitFor(() => expect(esperas).toHaveLength(i));
      esperas[i - 1].listo();
    }
    await vi.waitFor(() => expect(esperas).toHaveLength(8));
    expect(esperas.map((e) => e.ms / 1000)).toEqual([1, 2, 4, 8, 16, 30, 30, 30]);
  });

  it('cada persona ve solo su cola en el mismo teléfono', async () => {
    red.hay = false;
    const { sinc } = await telefono();
    await sinc.agregar(insertar(1));
    const otra = await telefono(demo.ids.managers[1]);
    expect(otra.sinc.estado()).toEqual({ situacion: 'guardado', pendientes: 0, rechazadas: [] });
  });
});

describe('rechazos', () => {
  it('si otro teléfono ya anotó en ese lugar, queda en rechazadas', async () => {
    await datosDe(demo.ids.admin).enviarJugada(fila(9, { pos: 1 }));
    const { sinc } = await telefono();
    await sinc.agregar(insertar(1));
    await vi.waitFor(() => expect(sinc.estado().rechazadas).toHaveLength(1));
    const [rechazada] = sinc.estado().rechazadas;
    expect(rechazada).toMatchObject({ codigo: 'pos_ocupada', op: insertar(1) });
    expect(sinc.estado().situacion).toBe('rechazadas');

    // La persona ya vio el choque: «Reintentar» la pone después.
    await sinc.reintentar(rechazada.clave);
    await quieto(sinc);
    expect(enBase()).toEqual([
      [uuid(8, 9), 1],
      [uuid(8, 1), 2],
    ]);
  });

  it('si el lugar lo ocupa una mía, toma el siguiente y corre las de atrás', async () => {
    const { sinc } = await telefono();
    await sinc.agregar(insertar(1));
    await quieto(sinc);
    red.hay = false;
    await sinc.agregar(insertar(2, { pos: 1 }));
    await sinc.agregar(insertar(3, { pos: 2 }));
    red.hay = true;
    await sinc.vaciar();
    await quieto(sinc);
    expect(enBase()).toEqual([
      [uuid(8, 1), 1],
      [uuid(8, 2), 2],
      [uuid(8, 3), 3],
    ]);
  });

  it('una que faltó no se va al final cuando su hueco está ocupado', async () => {
    const { sinc } = await telefono();
    for (const [n, pos] of [
      [1, 1],
      [2, 2],
      [3, 1.5],
      [4, 1.5],
    ]) {
      await sinc.agregar(insertar(n, { pos }));
    }
    await quieto(sinc);
    expect(enBase().at(-1)).toEqual([uuid(8, 4), 1.75]);
  });

  it('una rechazada no frena la próxima, y se guarda al reabrir el juego', async () => {
    const { sinc } = await telefono();
    cambiarBase((t) => (t.juegos[0].estado = 'final'));
    await sinc.agregar(insertar(1));
    await sinc.agregar(insertar(2));
    await vi.waitFor(() => expect(sinc.estado().rechazadas).toHaveLength(2));
    expect(sinc.estado().rechazadas[0].codigo).toBe('juego_no_en_vivo');
    cambiarBase((t) => (t.juegos[0].estado = 'en_vivo'));
    for (const { clave } of sinc.estado().rechazadas) await sinc.reintentar(clave);
    await quieto(sinc);
    expect(enBase()).toHaveLength(2);
  });

  it('un cambio sobre una rechazada la espera en vez de fallar por su cuenta', async () => {
    const { sinc } = await telefono();
    cambiarBase((t) => (t.juegos[0].estado = 'final'));
    red.hay = false;
    await sinc.agregar(insertar(1));
    await sinc.agregar(cambiar(1, { anulada: true }));
    red.hay = true;
    await sinc.vaciar();
    expect(sinc.estado()).toMatchObject({ pendientes: 0, rechazadas: [{ op: insertar(1) }] });
    cambiarBase((t) => (t.juegos[0].estado = 'en_vivo'));
    await sinc.reintentar(sinc.estado().rechazadas[0].clave);
    await quieto(sinc);
    expect(tablas().jugadas).toMatchObject([{ anulada: true }]);

    // Descartarla se lleva también lo que dependía de ella.
    cambiarBase((t) => (t.juegos[0].estado = 'final'));
    red.hay = false;
    await sinc.agregar(insertar(2));
    await sinc.agregar(cambiar(2, { anulada: true }));
    red.hay = true;
    await sinc.vaciar();
    await sinc.descartar(sinc.estado().rechazadas[0].clave);
    expect(sinc.estado()).toEqual({ situacion: 'guardado', pendientes: 0, rechazadas: [] });
    expect(await db.getAll('cola')).toEqual([]);
  });

  it('un cambio sin permiso queda a la vista; uno que ya estaba hecho, no', async () => {
    await datosDe(demo.ids.managers[0]).enviarJugada(fila(1));
    const { sinc } = await telefono(demo.ids.managers[1]);
    await sinc.agregar(cambiar(1, { anulada: false }));
    await quieto(sinc);
    await sinc.agregar(cambiar(1, { anulada: true }));
    await vi.waitFor(() => expect(sinc.estado().rechazadas).toHaveLength(1));
    expect(sinc.estado().rechazadas[0].codigo).toBe('sin_permiso');
    expect(tablas().jugadas[0].anulada).toBe(false);
  });

  it('sin sesión la cola se detiene y no se da nada por rechazado', async () => {
    const datos = datosDe(demo.ids.managers[0]);
    datos.enviarJugada = async () => {
      throw new ErrorDatos('desconocido');
    };
    const { sinc } = await telefono(undefined, { datos });
    await sinc.agregar(insertar(1));
    await vi.waitFor(() => expect(esperas).toHaveLength(1));
    expect(sinc.estado()).toEqual({ situacion: 'pendiente', pendientes: 1, rechazadas: [] });
  });
});

it('`conPendientes` agrega lo que falta, aplica los cambios y deja fuera lo rechazado', () => {
  const servidor = [fila(1), fila(2)];
  const vista = conPendientes(servidor, [
    insertar(2),
    insertar(3),
    { ...insertar(4), codigo: 'pos_ocupada' },
    cambiar(1, { anulada: true }),
    cambiar(3, { anulada: true }),
    cambiar(4, { anulada: true }),
  ]);
  expect(vista.map((f) => [f.id, f.anulada, f.local])).toEqual([
    [uuid(8, 1), true, undefined],
    [uuid(8, 2), undefined, undefined],
    [uuid(8, 3), true, true],
  ]);
  expect(servidor[0].anulada).toBeUndefined();
});

describe('copias', () => {
  const conCopia = (uid = demo.ids.managers[0], extra) => {
    const senales = [];
    const datos = conCopias({
      datos: datosDe(uid),
      copias: crearCopias(db),
      usuarioId: uid,
      alSenal: (hay) => senales.push(hay),
      ...extra,
    });
    return { datos, senales };
  };
  const sinSenal = (promesa) => expect(promesa).rejects.toMatchObject({ codigo: 'sin_senal' });

  it('sin señal dan lo último de esa persona, nunca de otra, y nada tras borrar', async () => {
    const { datos, senales } = conCopia();
    const perfil = await datos.miPerfil();
    await precargar(datos, perfil);
    const equipos = await datos.listar('equipos', { liga_id: demo.ids.liga }, ['nombre']);
    await datos.jugadasDeJuego(demo.ids.juego);
    red.hay = false;
    expect(await datos.miPerfil()).toEqual(perfil);
    expect(await datos.listar('equipos', { liga_id: demo.ids.liga }, ['nombre'])).toEqual(equipos);
    expect(await datos.listar('equipos', { id: demo.ids.equipos[1] })).toHaveLength(1);
    expect(await datos.listar('juegos', { id: demo.ids.juego })).toHaveLength(1);
    expect(await datos.jugadasDeJuego(demo.ids.juego)).toEqual([]);
    expect(senales.at(-1)).toBe(false);

    await sinSenal(datos.listar('alineaciones', { juego_id: demo.ids.juego }));
    await sinSenal(datos.listar('miembros'));
    await sinSenal(conCopia(demo.ids.managers[1]).datos.miPerfil());

    await crearCopias(db).borrar(demo.ids.managers[0]);
    await sinSenal(datos.miPerfil());
    await sinSenal(datos.listar('equipos', { liga_id: demo.ids.liga }));
  });

  it('borrar las copias de una persona no toca las de otra', async () => {
    const a = conCopia(demo.ids.managers[0]);
    const b = conCopia(demo.ids.managers[1]);
    await a.datos.miPerfil();
    await b.datos.miPerfil();
    await crearCopias(db).borrar(demo.ids.managers[0]);
    red.hay = false;
    expect(await b.datos.miPerfil()).toMatchObject({ usuario_id: demo.ids.managers[1] });
  });

  it('una lectura cambia en la copia solo lo que cumple su filtro', async () => {
    const { datos } = conCopia();
    const de = (i) => ({ equipo_id: demo.ids.equipos[i] });
    await Promise.all([datos.listar('jugadores', de(0)), datos.listar('jugadores', de(1))]);
    cambiarBase((t) => {
      t.jugadores = t.jugadores.filter((j) => j.numero !== '3');
    });
    await datos.listar('jugadores', de(0));
    red.hay = false;
    expect(await datos.listar('jugadores', de(0))).toHaveLength(9);
    expect(await datos.listar('jugadores', de(1))).toHaveLength(10);
  });

  it('un error que no es de señal no cae en la copia', async () => {
    const datos = datosDe(demo.ids.managers[0]);
    const { datos: conC } = conCopia(undefined, { datos });
    await conC.miPerfil();
    datos.miPerfil = async () => {
      throw new ErrorDatos('desconocido');
    };
    await expect(conC.miPerfil()).rejects.toMatchObject({ codigo: 'desconocido' });
  });

  it('un juego cerrado se pide otra vez solo si cambió', async () => {
    await datosDe(demo.ids.managers[0]).enviarJugada(fila(1));
    cambiarBase((t) => (t.juegos[0].estado = 'final'));
    const datos = datosDe(demo.ids.managers[0]);
    const pedir = vi.spyOn(datos, 'jugadasDeJuego');
    const { datos: conC } = conCopia(undefined, { datos });
    const leer = async () => {
      await conC.listar('juegos', { id: demo.ids.juego });
      return conC.jugadasDeJuego(demo.ids.juego);
    };
    await leer();
    expect(await leer()).toHaveLength(1);
    expect(pedir).toHaveBeenCalledTimes(1);
    await datosDe(demo.ids.admin).cambiarJugada(uuid(8, 1), { anulada: true });
    expect(await leer()).toMatchObject([{ anulada: true }]);
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});

describe('juego abierto', () => {
  async function abrir(uid = demo.ids.managers[0]) {
    const copias = crearCopias(db);
    const { sinc, datos } = await telefono(uid, { copias });
    const vistas = [];
    const juego = abrirJuego({
      datos: conCopias({ datos, copias, usuarioId: uid }),
      sinc,
      juegoId: demo.ids.juego,
      alCambiar: (vista) => vistas.push(vista),
    });
    abiertos.push(() => juego.cerrar());
    await vi.waitFor(() => expect(vistas.length).toBeGreaterThan(0));
    return { sinc, datos, juego, vistas, ultima: () => vistas.at(-1) };
  }

  it('una jugada propia se ve al momento y nunca parpadea al enviarse', async () => {
    almacen.setItem(`${MARCA}:demora`, '20');
    const { sinc, vistas, ultima, juego } = await abrir();
    const desde = vistas.length;
    await sinc.agregar(insertar(1));
    expect(ultima().jugadas).toMatchObject([{ id: uuid(8, 1), local: true }]);
    await quieto(sinc);
    await juego.refrescar();
    expect(ultima().jugadas[0].local).toBeUndefined();
    const conElla = vistas.slice(desde).map((v) => v.jugadas.length);
    expect(new Set(conElla)).toEqual(new Set([1]));
  });

  it('lo pendiente de otro juego no se mete en este', async () => {
    const { sinc, ultima } = await abrir();
    red.hay = false;
    const deOtro = insertar(1);
    deOtro.fila = { ...deOtro.fila, juego_id: uuid(5, 99) };
    await sinc.agregar(deOtro);
    await sinc.agregar(insertar(2));
    expect(ultima().jugadas.map((j) => j.id)).toEqual([uuid(8, 2)]);
  });

  it('una enviada justo antes de perder la señal sigue ahí sin red', async () => {
    const { sinc, juego, ultima } = await abrir();
    await sinc.agregar(insertar(1));
    await quieto(sinc);
    red.hay = false;
    await juego.refrescar();
    expect(ultima().jugadas).toHaveLength(1);
    expect(ultima()).toMatchObject({ error: null, juego: { id: demo.ids.juego } });
  });

  it('la jugada del rival llega sola', async () => {
    const { ultima } = await abrir(demo.ids.managers[1]);
    await datosDe(demo.ids.managers[0]).enviarJugada(fila(1));
    await vi.waitFor(() => expect(ultima().jugadas).toHaveLength(1), { timeout: 3000 });
  });

  it('un juego que nunca se abrió dice que no hay señal', async () => {
    red.hay = false;
    const { ultima } = await abrir();
    expect(ultima()).toMatchObject({ juego: null, error: 'sin_senal' });
  });
});
