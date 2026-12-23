import { el } from '../nucleo/dom.js';
import { prepararFoto, prepararLogo, rutaNueva } from '../nucleo/imagenes.js';
import { POSICIONES } from '../nucleo/posiciones.js';
import {
  avatar,
  aviso,
  boton,
  botonSeguro,
  campo,
  entrada,
  formulario,
  hoja,
  lista,
  mensajeDe,
  selector,
} from './piezas.js';

const selectorDeFoto = () => entrada({ type: 'file', accept: 'image/*' });
const traerImagen = (ctx, ruta) => (ruta ? () => ctx.datos.urlImagen(ruta) : undefined);
const imagenDe = (ctx, nombre, ruta, opciones) =>
  avatar(nombre, { traer: traerImagen(ctx, ruta), ...opciones });

const esAdmin = (ctx) => ctx.perfil.miembro.rol === 'admin';
const puedeEditar = (ctx, equipoId) =>
  esAdmin(ctx) ||
  (ctx.perfil.miembro.rol === 'manager' && ctx.perfil.miembro.equipo_id === equipoId);

/** Prepara y sube la imagen elegida. Devuelve los cambios para la fila, o nada si no eligieron. */
async function subirElegida(ctx, control, { equipoId, columna, preparar, ext }) {
  const [archivo] = control.files;
  if (!archivo) return {};
  const imagen = await preparar(archivo);
  const ruta = rutaNueva(ctx.perfil.liga.id, equipoId, ext);
  await ctx.datos.subirImagen(ruta, imagen);
  return { [columna]: ruta };
}

/** Botón que cambia una sola columna y dice al lado si no se pudo. */
function accion(crear, hacer) {
  const falla = aviso();
  const nodo = crear(async () => {
    try {
      await hacer();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  });
  return el('div', {}, [nodo, falla.nodo]);
}

/* ---------- Lista de equipos ---------- */

function tarjeta(ctx, equipo, cuantos) {
  return el('a', { class: 'card game', href: `#/equipos/${equipo.id}` }, [
    el('span', { class: 'cell' }, [
      imagenDe(ctx, equipo.nombre, equipo.logo_ruta, { logo: true }),
      el('strong', { text: equipo.nombre }),
    ]),
    el('span', { class: 'mini', text: cuantos === 1 ? '1 jugador' : `${cuantos} jugadores` }),
  ]);
}

function nuevoEquipo(ctx) {
  const nombre = entrada({ required: true, maxlength: 60 });
  return el('section', { class: 'card', 'aria-label': 'Agregar equipo' }, [
    formulario({
      hijos: [campo('Nombre del equipo', nombre)],
      texto: 'Agregar equipo',
      async alEnviar() {
        const id = crypto.randomUUID();
        await ctx.datos.insertar('equipos', {
          id,
          liga_id: ctx.perfil.liga.id,
          nombre: nombre.value.trim(),
        });
        ctx.ir(`#/equipos/${id}`);
      },
    }),
  ]);
}

function pintarLista(raiz, ctx) {
  const filtro = { liga_id: ctx.perfil.liga.id };
  const cargar = async () => {
    const [equipos, jugadores] = await Promise.all([
      ctx.datos.listar('equipos', filtro, ['nombre']),
      ctx.datos.listar('jugadores', filtro),
    ]);
    return equipos.map((equipo) => ({
      ...equipo,
      cuantos: jugadores.filter((j) => j.equipo_id === equipo.id && j.activo).length,
    }));
  };
  const pintar = (equipos) => {
    const fila = (equipo) => tarjeta(ctx, equipo, equipo.cuantos);
    const archivados = equipos.filter((e) => e.archivado);
    return [
      ...equipos.filter((e) => !e.archivado).map(fila),
      archivados.length ? el('h3', { text: 'Archivados' }) : null,
      ...archivados.map(fila),
    ];
  };
  const vacio = esAdmin(ctx)
    ? 'Todavía no hay equipos. Agrega el primero.'
    : 'Todavía no hay equipos. Los agrega el administrador.';
  raiz.append(
    el('h2', { text: 'Equipos' }),
    ...(esAdmin(ctx) ? [nuevoEquipo(ctx)] : []),
    el('div', { class: 'sep' }),
    lista({ cargar, pintar, vacio }).nodo,
  );
}

/* ---------- Un equipo ---------- */

function editarEquipo(ctx, equipo, refrescar) {
  const nombre = entrada({ required: true, maxlength: 60, value: equipo.nombre });
  const logo = selectorDeFoto();
  const cambiar = (cambios) => ctx.datos.actualizar('equipos', equipo.id, cambios);
  const cerrarYVer = () => {
    abierta.cerrar();
    refrescar();
  };
  const archivar = accion(
    (hacer) =>
      equipo.archivado
        ? boton('Reactivar equipo', hacer, 'ghost')
        : botonSeguro('Archivar equipo', hacer),
    async () => {
      await cambiar({ archivado: !equipo.archivado });
      cerrarYVer();
    },
  );
  const abierta = hoja('Editar equipo', [
    formulario({
      hijos: [campo('Nombre del equipo', nombre), campo('Logo', logo)],
      texto: 'Guardar',
      async alEnviar() {
        const imagen = await subirElegida(ctx, logo, {
          equipoId: equipo.id,
          columna: 'logo_ruta',
          preparar: prepararLogo,
          ext: 'png',
        });
        await cambiar({ nombre: nombre.value.trim(), ...imagen });
        cerrarYVer();
      },
    }),
    ...(esAdmin(ctx) ? [archivar] : []),
  ]);
}

function hojaJugador(ctx, equipo, jugador, refrescar) {
  const nombre = entrada({ required: true, maxlength: 60, value: jugador?.nombre });
  const numero = entrada({ inputmode: 'numeric', maxlength: 3, value: jugador?.numero });
  const posicion = selector(POSICIONES, jugador?.posicion ?? 'BD');
  const foto = selectorDeFoto();
  const abierta = hoja(jugador ? 'Editar jugador' : 'Agregar jugador', [
    formulario({
      hijos: [
        campo('Nombre', nombre),
        campo('Número', numero),
        campo('Posición', posicion),
        campo('Foto', foto),
      ],
      texto: 'Guardar',
      async alEnviar() {
        const imagen = await subirElegida(ctx, foto, {
          equipoId: equipo.id,
          columna: 'foto_ruta',
          preparar: prepararFoto,
          ext: 'jpg',
        });
        const valores = {
          nombre: nombre.value.trim(),
          numero: numero.value.trim(),
          posicion: posicion.value,
          ...imagen,
        };
        if (jugador) await ctx.datos.actualizar('jugadores', jugador.id, valores);
        else {
          await ctx.datos.insertar('jugadores', {
            liga_id: ctx.perfil.liga.id,
            equipo_id: equipo.id,
            ...valores,
          });
        }
        abierta.cerrar();
        refrescar();
      },
    }),
  ]);
}

function filaJugador(ctx, equipo, jugador, refrescar) {
  const editable = puedeEditar(ctx, equipo.id);
  const activar = async () => {
    await ctx.datos.actualizar('jugadores', jugador.id, { activo: !jugador.activo });
    refrescar();
  };
  const botones = [
    boton('Editar', () => hojaJugador(ctx, equipo, jugador, refrescar), 'ghost sm', {
      id: `editar-${jugador.id}`,
      'aria-label': `Editar a ${jugador.nombre}`,
    }),
    accion(
      (hacer) =>
        jugador.activo
          ? botonSeguro('Archivar', hacer, { clase: 'danger sm' })
          : boton('Reactivar', hacer, 'ghost sm'),
      activar,
    ),
  ];
  const datos = [jugador.numero ? `#${jugador.numero}` : null, jugador.posicion];
  return el('li', { class: 'card game', 'aria-label': jugador.nombre }, [
    el('span', { class: 'cell' }, [
      imagenDe(ctx, jugador.nombre, jugador.foto_ruta),
      el('span', {}, [
        el('strong', { text: jugador.nombre }),
        el('div', { class: 'mini', text: datos.filter(Boolean).join(' · ') }),
      ]),
    ]),
    editable ? el('span', { class: 'row' }, botones) : null,
  ]);
}

const porNumero = (a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999);

function pintarEquipo(raiz, ctx, equipoId) {
  const editable = puedeEditar(ctx, equipoId);
  const refrescar = () => bloque.refrescar();
  const cargar = async () => {
    const [[equipo], jugadores] = await Promise.all([
      ctx.datos.listar('equipos', { id: equipoId }),
      ctx.datos.listar('jugadores', { equipo_id: equipoId }, ['nombre']),
    ]);
    return { equipo, jugadores: jugadores.sort(porNumero) };
  };
  const pintar = ({ equipo, jugadores }) => {
    if (!equipo) return [el('p', { class: 'empty', text: 'Ese equipo no existe.' })];
    const filas = (activos) =>
      jugadores
        .filter((j) => j.activo === activos)
        .map((j) => filaJugador(ctx, equipo, j, refrescar));
    const [activos, archivados] = [filas(true), filas(false)];
    const vacio = editable
      ? 'Todavía no hay jugadores. Agrega el primero.'
      : 'Todavía no hay jugadores.';
    return [
      el('div', { class: 'game' }, [
        el('h2', { class: 'cell' }, [
          imagenDe(ctx, equipo.nombre, equipo.logo_ruta, { logo: true, medida: 48 }),
          equipo.nombre,
        ]),
        equipo.archivado ? el('span', { class: 'tag', text: 'ARCHIVADO' }) : null,
      ]),
      editable
        ? el('div', { class: 'row' }, [
            boton('Agregar jugador', () => hojaJugador(ctx, equipo, null, refrescar), '', {
              id: 'agregar-jugador',
            }),
            boton('Editar equipo', () => editarEquipo(ctx, equipo, refrescar), 'ghost', {
              id: 'editar-equipo',
            }),
          ])
        : null,
      activos.length
        ? el('ul', { class: 'list plantel', 'aria-label': 'Plantel' }, activos)
        : el('p', { class: 'empty', text: vacio }),
      archivados.length ? el('h3', { text: 'Archivados' }) : null,
      archivados.length
        ? el('ul', { class: 'list plantel', 'aria-label': 'Archivados' }, archivados)
        : null,
    ];
  };
  const bloque = lista({ cargar, pintar });
  raiz.append(el('p', {}, [el('a', { href: '#/equipos', text: '‹ Equipos' })]), bloque.nodo);
}

export function pintar(raiz, ctx) {
  const [equipoId] = ctx.partes;
  if (equipoId) pintarEquipo(raiz, ctx, equipoId);
  else pintarLista(raiz, ctx);
}
