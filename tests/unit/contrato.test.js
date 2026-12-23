import { afterEach, describe, expect, it, vi } from 'vitest';
import { CODIGOS, ErrorDatos, METODOS, codigoDeBase, ordenadas } from '../../src/datos/contrato.js';
import { crearDatos as deMemoria } from '../../src/datos/memoria.js';
import { crearDatos as deSupabase } from '../../src/datos/supabase.js';
import { almacenFalso, canalFalso } from '../apoyo/navegador-falso.js';

afterEach(() => vi.unstubAllGlobals());

const memoria = () =>
  deMemoria({ almacen: almacenFalso(), sesion: almacenFalso(), canal: canalFalso() });

const URL_FALSA = 'http://127.0.0.1:9';
const USUARIO = { usuario_id: 'u1', correo: 'ana@prueba.test' };

/** Supabase con la identidad guardada y una sesión que vence en `segundos`. */
function supabase({ segundos = 3600, enLinea = () => true, responder }) {
  const almacen = almacenFalso();
  almacen.setItem('libreta:identidad', JSON.stringify(USUARIO));
  almacen.setItem(
    'sb-127-auth-token',
    JSON.stringify({
      access_token: 'a.b.c',
      refresh_token: 'renovar',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.round(Date.now() / 1000) + segundos,
      user: { id: USUARIO.usuario_id, email: USUARIO.correo },
    }),
  );
  const peticiones = [];
  vi.stubGlobal('fetch', async (url, opciones) => {
    peticiones.push(String(url));
    return responder(String(url), opciones);
  });
  return {
    datos: deSupabase({ url: URL_FALSA, clave: 'publica', almacen, enLinea }),
    peticiones,
    almacen,
  };
}
const json = (cuerpo, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const codigo = (nombre) => expect.objectContaining({ codigo: nombre });

describe('los dos backends', () => {
  it('tienen todos los métodos', () => {
    for (const datos of [memoria(), deSupabase({ almacen: almacenFalso() })]) {
      expect(Object.keys(datos).sort()).toEqual([...METODOS].sort());
      for (const metodo of METODOS) expect(datos[metodo], metodo).toBeTypeOf('function');
    }
  });

  it('sin variables, Supabase dice que no está configurado y no lanza', () => {
    const datos = deSupabase({ url: '', clave: '', almacen: almacenFalso() });
    expect(datos.estaConfigurado()).toBe(false);
    expect(memoria().estaConfigurado()).toBe(true);
  });

  it('sin red dan la sesión guardada y no piden nada', async () => {
    const { datos, peticiones } = supabase({ segundos: -3600, enLinea: () => false });
    expect(await datos.sesion()).toEqual(USUARIO);
    await expect(datos.miPerfil()).rejects.toEqual(codigo('sin_senal'));
    expect(peticiones).toEqual([]);

    const sesion = almacenFalso();
    const almacen = almacenFalso();
    const local = deMemoria({ almacen, sesion, canal: canalFalso() });
    await local.registrar('ana@prueba.test', 'clave-de-prueba');
    const apagado = deMemoria({ almacen, sesion, canal: canalFalso(), enLinea: () => false });
    expect(await apagado.sesion()).toMatchObject({ correo: 'ana@prueba.test' });
    expect(peticiones).toEqual([]);
  });
});

describe('supabase', () => {
  const jugada = {
    id: 'j',
    juego_id: 'g',
    equipo_id: 'e',
    media: 0,
    pos: 1,
    tipo: 'turno',
    datos: {},
  };

  it('con el permiso vencido y sin red falla con `sin_senal` y no manda la jugada', async () => {
    const { datos, peticiones } = supabase({
      segundos: -3600,
      responder: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expect(datos.enviarJugada(jugada)).rejects.toEqual(codigo('sin_senal'));
    expect(peticiones.every((url) => url.includes('/auth/'))).toBe(true);
    expect(await datos.sesion()).toEqual(USUARIO);
  });

  it('si el servidor dice que la sesión ya no vale, se olvida la identidad y avisa', async () => {
    const { datos, peticiones } = supabase({
      segundos: -3600,
      responder: () => json({ code: 'refresh_token_not_found', message: 'no' }, 400),
    });
    const avisos = [];
    datos.alCambiarSesion((uid) => avisos.push(uid));
    // No es `sin_permiso`: así la cola se detiene en vez de dar la jugada por rechazada.
    await expect(datos.enviarJugada(jugada)).rejects.toEqual(codigo('desconocido'));
    expect(await datos.sesion()).toBeNull();
    expect(avisos).toEqual([null]);
    expect(peticiones.some((url) => url.includes('/rest/'))).toBe(false);
  });

  it('traduce lo que responde la base', async () => {
    let respuesta;
    const { datos, peticiones } = supabase({ responder: () => respuesta() });
    const casos = [
      [() => json({ code: 'P0001', message: 'juego_no_en_vivo' }, 400), 'juego_no_en_vivo'],
      [() => json({ code: '42501', message: 'permission denied' }, 403), 'sin_permiso'],
      [() => json({ code: '23505', message: 'viola "jugadas_pos_unica"' }, 409), 'pos_ocupada'],
      [() => json({ message: 'se cayó' }, 500), 'desconocido'],
      [
        () => {
          throw new TypeError('Failed to fetch');
        },
        'sin_senal',
      ],
    ];
    for (const [responder, esperado] of casos) {
      respuesta = responder;
      await expect(datos.enviarJugada(jugada)).rejects.toEqual(codigo(esperado));
    }
    respuesta = () => json([]);
    await expect(datos.actualizar('equipos', 'e', { nombre: 'x' })).rejects.toEqual(
      codigo('sin_permiso'),
    );
    respuesta = () => new Response(null, { status: 201 });
    await datos.enviarJugada(jugada);
    expect(peticiones.at(-1)).toContain('on_conflict=id');
  });

  it('lee por páginas hasta agotar', async () => {
    const filas = Array.from({ length: 1300 }, (_, i) => ({ id: i }));
    const { datos } = supabase({
      responder: (url) => {
        const p = new URL(url).searchParams;
        const desde = Number(p.get('offset'));
        return json(filas.slice(desde, desde + Number(p.get('limit'))));
      },
    });
    expect(await datos.listar('jugadas', { juego_id: 'g' }, ['media', 'pos'])).toHaveLength(1300);
  });
});

it('todo código tiene texto y los desconocidos caen en uno general', () => {
  expect(new ErrorDatos('pos_ocupada').message).toBe(CODIGOS.pos_ocupada);
  expect(new ErrorDatos('inventado').codigo).toBe('desconocido');
  expect(codigoDeBase({ code: '23514', message: 'algo' })).toBe('desconocido');
});

it('el orden pone los vacíos al final y desempata por id', () => {
  const filas = [
    { id: 'c', hora: null },
    { id: 'b', hora: '10:00' },
    { id: 'a', hora: '10:00' },
  ];
  expect(ordenadas(filas, ['hora']).map((f) => f.id)).toEqual(['a', 'b', 'c']);
});
