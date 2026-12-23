import { el } from '../nucleo/dom.js';
import { boton, campo, entrada, formulario, selector } from './piezas.js';

/** Entrar o registrarse, con un botón para pasar de uno a otro. */
function acceso(raiz, ctx, registrando) {
  const correo = entrada({ type: 'email', autocomplete: 'email', required: true });
  const clave = entrada({
    type: 'password',
    autocomplete: registrando ? 'new-password' : 'current-password',
    required: true,
    minlength: registrando ? 6 : null,
  });
  const titulo = registrando ? 'Crear mi cuenta' : 'Entrar';
  raiz.replaceChildren(
    el('h2', { text: titulo }),
    el('p', {
      class: 'banner',
      text: 'Te invitaron a la liga. Crea tu cuenta, o entra si ya tienes una.',
      hidden: ctx.ruta !== 'invitacion',
    }),
    formulario({
      hijos: [campo('Correo', correo), campo('Clave', clave)],
      texto: titulo,
      // Al quedar la sesión abierta, main.js vuelve a pintar esta ruta.
      alEnviar: () =>
        ctx.datos[registrando ? 'registrar' : 'entrar'](correo.value.trim(), clave.value),
      extras: [
        boton(
          registrando ? 'Ya tengo cuenta' : 'Crear mi cuenta',
          () => acceso(raiz, ctx, !registrando),
          'ghost',
        ),
      ],
    }),
  );
}

function crearLiga(raiz, ctx) {
  const liga = entrada({ required: true, maxlength: 80 });
  const nombre = entrada({ required: true, maxlength: 80, value: ctx.perfil.nombre });
  const modalidad = selector(
    [
      ['lento', 'Lanzamiento lento (10 jugadores)'],
      ['rapido', 'Lanzamiento rápido (9 jugadores)'],
    ],
    'lento',
  );
  raiz.replaceChildren(
    el('h2', { text: 'Crear la liga' }),
    formulario({
      hijos: [
        campo('Nombre de la liga', liga),
        campo('Modalidad', modalidad),
        campo('Tu nombre', nombre),
      ],
      texto: 'Crear la liga',
      async alEnviar() {
        await ctx.datos.rpc('crear_liga', {
          p_liga: liga.value.trim(),
          p_modalidad: modalidad.value,
          p_nombre: nombre.value.trim(),
        });
        await ctx.recargar('#/equipos');
      },
      extras: [boton('Volver', () => sinLiga(raiz, ctx), 'ghost')],
    }),
  );
}

function sinLiga(raiz, ctx) {
  const codigo = entrada({ required: true, value: ctx.partes[0] ?? '', spellcheck: 'false' });
  const nombre = entrada({ required: true, maxlength: 80, value: ctx.perfil.nombre });
  raiz.replaceChildren(
    el('h2', { text: 'Entrar a la liga' }),
    el('p', {
      class: 'sub',
      text: 'Escribe el código que te mandó el administrador, o abre su enlace en este teléfono.',
    }),
    formulario({
      hijos: [campo('Código de invitación', codigo), campo('Tu nombre', nombre)],
      texto: 'Entrar a la liga',
      async alEnviar() {
        await ctx.datos.rpc('canjear_invitacion', {
          p_codigo: codigo.value.trim().split('/').at(-1),
          p_nombre: nombre.value.trim(),
        });
        await ctx.recargar('#/liga');
      },
    }),
    el('h3', { text: '¿Eres quien organiza?' }),
    el('div', { class: 'row' }, [
      boton('Crear la liga', () => crearLiga(raiz, ctx), 'ghost'),
      boton('Salir', ctx.salir, 'ghost'),
    ]),
  );
}

export function pintar(raiz, ctx) {
  if (!ctx.perfil) return acceso(raiz, ctx, ctx.ruta === 'invitacion');
  if (!ctx.perfil.liga) return sinLiga(raiz, ctx);
  raiz.append(
    el('p', { class: 'empty', text: 'Ya estás en la liga.' }),
    el('a', { href: '#/liga', text: 'Ver la liga' }),
  );
}
