import { el } from '../nucleo/dom.js';
import { elegirTema, temaElegido } from '../nucleo/tema.js';
import {
  aviso,
  boton,
  botonSeguro,
  campo,
  casilla,
  entrada,
  formulario,
  lista,
  mensajeDe,
  reclamar,
  selector,
} from './piezas.js';

const ROLES = [
  ['manager', 'Manager de un equipo'],
  ['lector', 'Solo mirar'],
  ['admin', 'Administrador'],
];
const NOMBRE_ROL = { admin: 'Administrador', manager: 'Manager', lector: 'Solo mirar' };
const NUMERO = { type: 'number', inputmode: 'numeric', required: true };

const seccion = (titulo, ...hijos) =>
  el('section', { class: 'card list', 'aria-label': titulo }, [
    el('h2', { text: titulo }),
    ...hijos,
  ]);

/* ---------- Reglas ---------- */

function filaNocaut({ carreras, entrada: desde } = {}) {
  const diferencia = entrada({ ...NUMERO, min: 1, max: 99, value: carreras });
  const inning = entrada({ ...NUMERO, min: 1, max: 9, value: desde });
  const nodo = el('div', { class: 'row' }, [
    campo('Ventaja de carreras', diferencia),
    campo('Desde la entrada', inning),
    boton('Quitar', () => nodo.remove(), 'ghost', { 'aria-label': 'Quitar este nocaut' }),
  ]);
  nodo.leer = () => ({ carreras: Number(diferencia.value), entrada: Number(inning.value) });
  return nodo;
}

function reglas(ctx) {
  const { liga } = ctx.perfil;
  const nombre = entrada({ required: true, maxlength: 80, value: liga.nombre });
  const modalidad = selector(
    [
      ['lento', 'Lanzamiento lento (10 jugadores)'],
      ['rapido', 'Lanzamiento rápido (9 jugadores)'],
    ],
    liga.modalidad,
  );
  const entradas = entrada({ ...NUMERO, min: 3, max: 9, value: liga.entradas });
  const robos = casilla('Se permite robar bases', liga.permite_robos);
  const nocauts = el('div', { class: 'list' }, liga.nocaut.map(filaNocaut));
  const listo = aviso('nota');
  return seccion(
    'Reglas de la liga',
    el('p', { class: 'note', text: 'Un juego ya empezado sigue con las reglas que tenía.' }),
    formulario({
      hijos: [
        campo('Nombre de la liga', nombre),
        campo('Modalidad', modalidad),
        campo('Entradas por juego', entradas),
        robos.nodo,
        el('h3', { text: 'Nocaut' }),
        nocauts,
        el('div', { class: 'row' }, [
          boton('Agregar nocaut', () => nocauts.append(filaNocaut()), 'ghost'),
        ]),
        listo.nodo,
      ],
      texto: 'Guardar reglas',
      async alEnviar() {
        listo.decir('');
        await ctx.datos.actualizar('ligas', liga.id, {
          nombre: nombre.value.trim(),
          modalidad: modalidad.value,
          entradas: Number(entradas.value),
          permite_robos: robos.control.checked,
          nocaut: [...nocauts.children].map((fila) => fila.leer()),
        });
        listo.decir('Reglas guardadas.');
        await ctx.recargar();
      },
    }),
  );
}

/* ---------- Invitaciones ---------- */

function rolYEquipo(equipos, { rol = 'manager', equipo_id = null } = {}) {
  const queRol = selector(ROLES, rol);
  const queEquipo = selector(
    equipos.map((e) => [e.id, e.nombre]),
    equipo_id,
  );
  const campoEquipo = campo('Equipo', queEquipo);
  const ajustar = () => {
    campoEquipo.hidden = queRol.value !== 'manager';
  };
  queRol.addEventListener('change', ajustar);
  ajustar();
  return {
    nodos: [campo('Qué puede hacer', queRol), campoEquipo],
    leer() {
      if (queRol.value !== 'manager') return { rol: queRol.value, equipo_id: null };
      if (!queEquipo.value) reclamar('Primero crea el equipo de ese manager.');
      return { rol: 'manager', equipo_id: queEquipo.value };
    },
  };
}

function enlaceListo(enlace) {
  const caja = entrada({ value: enlace, readonly: true });
  const nota = aviso('nota');
  const compartir = async () => {
    const mensaje = { title: 'Diamante 7 · Sóftbol', text: 'Entra a la liga aquí:', url: enlace };
    try {
      if (navigator.share) return await navigator.share(mensaje);
      await navigator.clipboard.writeText(enlace);
      nota.decir('Enlace copiado.');
    } catch (error) {
      // Cerrar la ventana de compartir no es un error.
      if (error.name === 'AbortError') return;
      caja.select();
      nota.decir('Mantén el dedo sobre el enlace para copiarlo.');
    }
  };
  return el('div', { class: 'banner list' }, [
    el('p', { text: 'Sirve una sola vez y vence en 14 días.' }),
    campo('Enlace de invitación', caja),
    el('div', { class: 'row' }, [
      boton(navigator.share ? 'Compartir' : 'Copiar enlace', compartir),
    ]),
    nota.nodo,
  ]);
}

function invitar(ctx, equipos) {
  const quien = rolYEquipo(equipos);
  const salida = el('div');
  return seccion(
    'Invitar',
    formulario({
      hijos: quien.nodos,
      texto: 'Crear enlace',
      async alEnviar() {
        const { rol, equipo_id } = quien.leer();
        const codigo = await ctx.datos.rpc('crear_invitacion', {
          p_liga: ctx.perfil.liga.id,
          p_rol: rol,
          p_equipo: equipo_id,
        });
        const enlace = `${location.origin}${location.pathname}#/invitacion/${codigo}`;
        salida.replaceChildren(enlaceListo(enlace));
      },
    }),
    salida,
  );
}

/* ---------- Miembros ---------- */

function filaMiembro(ctx, { miembro, nombre, equipos, refrescar }) {
  const equipo = equipos.find((e) => e.id === miembro.equipo_id);
  const soyYo = miembro.usuario_id === ctx.perfil.usuario_id;
  const falla = aviso();
  const quien = rolYEquipo(equipos, miembro);
  const quitar = async () => {
    try {
      await ctx.datos.quitar('miembros', miembro.id);
      refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  const detalle = [NOMBRE_ROL[miembro.rol], equipo?.nombre, soyYo ? 'tú' : null];
  return el('details', { class: 'card' }, [
    el('summary', { text: `${nombre} · ${detalle.filter(Boolean).join(' · ')}` }),
    soyYo
      ? el('p', { class: 'note', text: 'Tu propio permiso lo cambia otro administrador.' })
      : formulario({
          hijos: quien.nodos,
          texto: 'Guardar',
          async alEnviar() {
            await ctx.datos.actualizar('miembros', miembro.id, quien.leer());
            refrescar();
          },
          extras: [botonSeguro('Quitar de la liga', quitar)],
        }),
    falla.nodo,
  ]);
}

function miembros(ctx, equipos) {
  const filtro = { liga_id: ctx.perfil.liga.id };
  const bloque = lista({
    async cargar() {
      const [filas, perfiles] = await Promise.all([
        ctx.datos.listar('miembros', filtro),
        ctx.datos.listar('perfiles', {}, ['nombre']),
      ]);
      return perfiles.flatMap((perfil) => {
        const miembro = filas.find((m) => m.usuario_id === perfil.id);
        return miembro ? [{ miembro, nombre: perfil.nombre }] : [];
      });
    },
    pintar: (filas) =>
      filas.map((fila) =>
        filaMiembro(ctx, { ...fila, equipos, refrescar: () => bloque.refrescar() }),
      ),
  });
  return seccion('Miembros', bloque.nodo);
}

/* ---------- Para todos ---------- */

function apariencia() {
  const opciones = [
    ['dark', 'Oscuro'],
    ['light', 'Claro, para el sol'],
    ['auto', 'Como el teléfono'],
  ];
  const control = selector(opciones, temaElegido());
  control.addEventListener('change', () => elegirTema(control.value));
  return seccion('Apariencia', campo('Colores', control));
}

function cuenta(ctx) {
  const falla = aviso();
  const salir = async () => {
    try {
      await ctx.salir();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  const sinEnviar = () => {
    const { pendientes, rechazadas } = ctx.sinc.estado();
    return pendientes + rechazadas.length;
  };
  const seguro = botonSeguro('Salir', salir, {
    pregunta() {
      const n = sinEnviar();
      const cuantas = n === 1 ? 'Queda 1 jugada' : `Quedan ${n} jugadas`;
      return `${cuantas} sin guardar. Toca otra vez para salir`;
    },
  });
  const directo = boton('Salir', salir, 'danger');
  const elegir = () => {
    seguro.hidden = !sinEnviar();
    directo.hidden = !seguro.hidden;
  };
  elegir();
  const { nombre, miembro } = ctx.perfil;
  const nodo = seccion(
    'Tu cuenta',
    el('p', { text: `${nombre} · ${NOMBRE_ROL[miembro.rol]}` }),
    falla.nodo,
    el('div', { class: 'row' }, [directo, seguro]),
  );
  return { nodo, soltar: ctx.sinc.escuchar(elegir) };
}

export function pintar(raiz, ctx) {
  const propia = cuenta(ctx);
  raiz.classList.add('list');
  if (ctx.perfil.miembro.rol === 'admin') {
    const deAdmin = lista({
      cargar: async () => ({
        equipos: (
          await ctx.datos.listar('equipos', { liga_id: ctx.perfil.liga.id }, ['nombre'])
        ).filter((equipo) => !equipo.archivado),
      }),
      pintar: ({ equipos }) => [reglas(ctx), invitar(ctx, equipos), miembros(ctx, equipos)],
    });
    raiz.append(deAdmin.nodo);
  }
  raiz.append(apariencia(), propia.nodo);
  return propia.soltar;
}
