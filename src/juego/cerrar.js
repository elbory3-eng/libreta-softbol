import { marcador } from '../motor/juego.js';
import { nombreExterno } from '../motor/narracion.js';
import { el } from '../nucleo/dom.js';
import {
  aviso,
  boton,
  botonSeguro,
  campo,
  entrada,
  formulario,
  hoja,
  lista,
  mensajeDe,
  reclamar,
  repintar,
  selector,
} from '../pantallas/piezas.js';
import { equipoDe } from './mesa.js';

/** Equipos con mitades sin terminar que el juego ya dejó atrás. */
export function equiposQueFaltan({ juego, estado }, nombreDe) {
  const lados = new Set(estado.incompletas.map((media) => media % 2));
  // La baja del rival de fuera la anota el visitante: es suya la que falta.
  const nombres = [...lados].map((lado) => nombreDe(juego, juego.local_id ? lado : 0));
  return [...new Set(nombres)];
}

/** Jugadas de este juego que este teléfono todavía no pudo guardar. */
function sinGuardar(sinc, juegoId) {
  return sinc.entradas().filter((e) => (e.juego_id ?? e.fila.juego_id) === juegoId).length;
}

function hojaCerrar({ ctx, mesa, nombreDe }) {
  const t = mesa.actual();
  const { juego, estado } = t;
  const falla = aviso();
  const avisos = el('div', { class: 'list', role: 'status' });
  const revisar = () => {
    const ahora = mesa.actual();
    const n = sinGuardar(ctx.sinc, juego.id);
    const textos = equiposQueFaltan(ahora, nombreDe).map(
      (equipo) => `Faltan jugadas de ${equipo} por llegar.`,
    );
    if (n)
      textos.push(
        `En este teléfono ${n === 1 ? 'queda 1 jugada' : `quedan ${n} jugadas`} sin guardar.`,
      );
    const hayQueEsperar = textos.length > 0;
    if (hayQueEsperar) textos.push('Con el juego cerrado ya no entran.');
    if (!ahora.estado.terminado) textos.push('Todavía no se han completado las entradas.');
    avisos.replaceChildren(...textos.map((text) => el('p', { class: 'banner', text })));
    return hayQueEsperar;
  };
  revisar();
  const soltar = ctx.sinc.escuchar(revisar);

  const lanzaron = Object.keys(estado.pitcheo).filter((id) => !nombreExterno(id));
  const opciones = [['', 'No lo anoto'], ...lanzaron.map((id) => [id, mesa.nombreDe(id)])];
  const ganador = selector(opciones, '');
  const perdedor = selector(opciones, '');
  const cerrar = async () => {
    falla.decir('');
    try {
      if (ganador.value && ganador.value === perdedor.value) {
        reclamar('El ganador y el perdedor no pueden ser el mismo.');
      }
      await ctx.datos.rpc('cerrar_juego', {
        p_juego: juego.id,
        p_ganador: ganador.value || null,
        p_perdedor: perdedor.value || null,
      });
      abierta.cerrar();
      await mesa.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  const [v, l] = marcador(juego, estado);
  const abierta = hoja(
    'Cerrar juego',
    [
      el('p', {}, [
        el('strong', { text: `${nombreDe(juego, 0)} ${v} – ${l} ${nombreDe(juego, 1)}` }),
      ]),
      avisos,
      campo('Lanzador ganador', ganador),
      campo('Lanzador perdedor', perdedor),
      falla.nodo,
      el('div', { class: 'row' }, [
        botonSeguro('Cerrar el juego', cerrar, {
          clase: '',
          pregunta: () =>
            revisar() ? 'Faltan jugadas. ¿Cerrar así? Toca otra vez' : '¿Seguro? Toca otra vez',
        }),
      ]),
    ],
    { alCerrar: soltar },
  );
}

function hojaOficial({ ctx, mesa, nombreDe }) {
  const { juego, estado } = mesa.actual();
  const [v, l] = marcador(juego, estado);
  const numero = (value) =>
    entrada({ type: 'number', inputmode: 'numeric', min: 0, max: 99, required: true, value });
  const visitante = numero(v);
  const local = numero(l);
  const motivo = entrada({ required: true, maxlength: 120, value: juego.motivo_oficial });
  const poner = async (cambios) => {
    await ctx.datos.actualizar('juegos', juego.id, cambios);
    abierta.cerrar();
    await mesa.refrescar();
  };
  const falla = aviso();
  const quitar = boton(
    'Quitar el oficial',
    async () => {
      try {
        await poner({ oficial_visitante: null, oficial_local: null, motivo_oficial: null });
      } catch (error) {
        falla.decir(mensajeDe(error));
      }
    },
    'danger',
  );
  const abierta = hoja('Marcador oficial', [
    el('p', {
      class: 'note',
      text: 'Manda en las posiciones. No cambia los números de los jugadores.',
    }),
    formulario({
      hijos: [
        campo(nombreDe(juego, 0), visitante),
        campo(nombreDe(juego, 1), local),
        campo('Motivo', motivo),
        falla.nodo,
      ],
      texto: 'Guardar marcador',
      async alEnviar() {
        if (!motivo.value.trim()) reclamar('Escribe el motivo.');
        await poner({
          oficial_visitante: Number(visitante.value),
          oficial_local: Number(local.value),
          motivo_oficial: motivo.value.trim(),
        });
      },
      extras: juego.oficial_visitante == null ? [] : [quitar],
    }),
  ]);
}

/** El administrador deja que otra persona anote por un equipo, solo en este juego. */
function hojaSuplentes({ ctx, mesa, nombreDe }) {
  const { juego } = mesa.actual();
  const filtro = { juego_id: juego.id };
  const lados = juego.local_id ? [0, 1] : [0];
  const falla = aviso();
  const quitar = (id) => async () => {
    try {
      await ctx.datos.quitar('anotadores', id);
      bloque.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  const bloque = lista({
    async cargar() {
      const [miembros, perfiles, anotadores] = await Promise.all([
        ctx.datos.listar('miembros', { liga_id: juego.liga_id }),
        ctx.datos.listar('perfiles', {}, ['nombre']),
        ctx.datos.listar('anotadores', filtro),
      ]);
      const enLiga = new Set(miembros.filter((m) => m.rol !== 'admin').map((m) => m.usuario_id));
      return { personas: perfiles.filter((p) => enLiga.has(p.id)), perfiles, anotadores };
    },
    pintar({ personas, perfiles, anotadores }) {
      const persona = selector([['', 'Elige una'], ...personas.map((p) => [p.id, p.nombre])], '');
      const equipo = selector(
        lados.map((lado) => [equipoDe(juego, lado), nombreDe(juego, lado)]),
        equipoDe(juego, 0),
      );
      return [
        ...anotadores.map((a) => {
          const quien = perfiles.find((p) => p.id === a.usuario_id)?.nombre ?? 'Alguien';
          const suyo = nombreDe(juego, a.equipo_id === juego.visitante_id ? 0 : 1);
          return el('div', { class: 'game' }, [
            el('span', { text: `${quien} anota por ${suyo}` }),
            boton('Quitar', quitar(a.id), 'danger', { 'aria-label': `Quitar a ${quien}` }),
          ]);
        }),
        formulario({
          hijos: [campo('Persona', persona), campo('Anota por', equipo)],
          texto: 'Autorizar',
          async alEnviar() {
            if (!persona.value) reclamar('Elige a la persona.');
            const repetido = anotadores.some(
              (a) => a.usuario_id === persona.value && a.equipo_id === equipo.value,
            );
            if (repetido) reclamar('Esa persona ya está autorizada.');
            await ctx.datos.insertar('anotadores', {
              ...filtro,
              equipo_id: equipo.value,
              usuario_id: persona.value,
            });
            bloque.refrescar();
          },
        }),
      ];
    },
  });
  hoja('Suplentes para anotar', [falla.nodo, bloque.nodo], { alCerrar: () => mesa.refrescar() });
}

/** Cerrar, y lo que solo puede el administrador. */
export function crearCierre({ ctx, mesa }) {
  const nodo = el('div', { class: 'row' });
  const falla = aviso();
  let pintado = '';
  // Los nombres de los equipos pueden llegar después de pintar los botones.
  const o = { ctx, mesa, nombreDe: null };
  const reabrir = async () => {
    falla.decir('');
    try {
      await ctx.datos.rpc('reabrir_juego', { p_juego: mesa.actual().juego.id });
      await mesa.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  return {
    nodos: [falla.nodo, nodo],
    actualizar({ juego, lados, estado }, nombreDe) {
      o.nombreDe = nombreDe;
      const admin = ctx.perfil.miembro.rol === 'admin';
      const cual = [juego.estado, lados.length, estado.terminado].join();
      if (cual === pintado) return;
      pintado = cual;
      const enVivo = juego.estado === 'en_vivo';
      // Cerrar es la acción principal solo cuando el juego ya terminó.
      const clase = estado.terminado ? '' : 'ghost';
      repintar(nodo, [
        enVivo && lados.length ? boton('Cerrar juego', () => hojaCerrar(o), clase) : null,
        juego.estado === 'final' && admin ? botonSeguro('Reabrir', reabrir) : null,
        juego.estado !== 'programado' && admin
          ? boton('Marcador oficial', () => hojaOficial(o), 'ghost')
          : null,
        juego.estado !== 'final' && admin
          ? boton('Suplentes', () => hojaSuplentes(o), 'ghost')
          : null,
      ]);
    },
  };
}
