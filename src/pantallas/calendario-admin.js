import {
  armarFechas,
  fechaBonita,
  horaCorta,
  hoyLocal,
  todosContraTodos,
} from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';
import {
  aviso,
  boton,
  campo,
  casilla,
  entrada,
  formulario,
  hoja,
  reclamar,
  selector,
} from './piezas.js';

/** Lo que solo hace el administrador en el calendario: crear, editar, generar y temporadas. */

const DE_FUERA = 'fuera';
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** Crear un juego, o cambiar uno que no ha empezado. */
export function hojaJuego({ ctx, equipos, temporada, juego = null, refrescar }) {
  const opciones = equipos
    .filter((e) => !e.archivado || [juego?.visitante_id, juego?.local_id].includes(e.id))
    .map((e) => [e.id, e.nombre]);
  const deFuera = Boolean(juego) && !juego.local_id;
  const fecha = entrada({ type: 'date', required: true, value: juego?.fecha ?? hoyLocal() });
  const hora = entrada({ type: 'time', value: horaCorta(juego?.hora) });
  const cancha = entrada({ maxlength: 60, value: juego?.cancha });
  const visitante = selector(opciones, juego?.visitante_id ?? opciones[0][0]);
  const local = selector(
    [...opciones, [DE_FUERA, 'Rival fuera de la liga']],
    deFuera ? DE_FUERA : (juego?.local_id ?? opciones[1]?.[0] ?? DE_FUERA),
  );
  const rival = entrada({ maxlength: 60, value: juego?.rival_externo });
  const campoRival = campo('Nombre del rival', rival);
  const ajustar = () => {
    campoRival.hidden = local.value !== DE_FUERA;
    rival.required = !campoRival.hidden;
  };
  local.addEventListener('change', ajustar);
  ajustar();

  const cuidado = aviso('nota');
  let avisado = '';
  /** Al cambiar los equipos la base borra lo que ya habían preparado: se avisa una vez. */
  const confirmarCambio = (valores) => {
    const cambia =
      juego && (valores.visitante_id !== juego.visitante_id || valores.local_id !== juego.local_id);
    const cual = `${valores.visitante_id}-${valores.local_id}`;
    if (!cambia || avisado === cual) return true;
    avisado = cual;
    cuidado.decir(
      'Al cambiar los equipos se borran las alineaciones y los suplentes de este juego. ' +
        'Toca «Guardar» otra vez para seguir.',
    );
    return false;
  };

  const abierta = hoja(juego ? 'Editar juego' : 'Agregar juego', [
    formulario({
      hijos: [
        el('div', { class: 'row' }, [campo('Fecha', fecha), campo('Hora', hora)]),
        campo('Cancha', cancha),
        campo('Visitante (batea primero)', visitante),
        campo('Local', local),
        campoRival,
        cuidado.nodo,
      ],
      texto: 'Guardar',
      async alEnviar() {
        const externo = local.value === DE_FUERA;
        if (visitante.value === local.value) reclamar('Un equipo no puede jugar contra sí mismo.');
        if (externo && !rival.value.trim()) reclamar('Escribe el nombre del rival.');
        const valores = {
          fecha: fecha.value,
          hora: hora.value || null,
          cancha: cancha.value.trim(),
          visitante_id: visitante.value,
          local_id: externo ? null : local.value,
          rival_externo: externo ? rival.value.trim() : '',
        };
        if (!confirmarCambio(valores)) return;
        if (juego) await ctx.datos.actualizar('juegos', juego.id, valores);
        else {
          await ctx.datos.insertar('juegos', {
            liga_id: ctx.perfil.liga.id,
            temporada_id: temporada.id,
            ...valores,
          });
        }
        abierta.cerrar();
        refrescar();
      },
    }),
  ]);
}

/** Todos contra todos, con la lista a la vista antes de crear nada. */
export function hojaGenerar({ ctx, equipos, temporada, nombreDe, refrescar }) {
  const activos = equipos.filter((e) => !e.archivado);
  const inicio = entrada({ type: 'date', required: true, value: hoyLocal() });
  const hora = entrada({ type: 'time', required: true, value: '10:00' });
  const minutos = entrada({
    type: 'number',
    min: 0,
    max: 600,
    step: 15,
    value: 90,
    required: true,
  });
  const cancha = entrada({ maxlength: 60 });
  const doble = casilla('Ida y vuelta (cada pareja juega dos veces)', false);
  const dias = DIAS.map((nombre, i) => casilla(nombre, i === 0));
  const vista = el('div', { class: 'list', role: 'status' });
  const avance = aviso('nota');
  let plan = [];

  const calcular = () => {
    const elegidos = dias.flatMap((dia, i) => (dia.control.checked ? [i] : []));
    const rondas = todosContraTodos(
      activos.map((e) => e.id),
      doble.control.checked,
    );
    const listo = inicio.value && hora.value && elegidos.length;
    plan = !listo
      ? []
      : armarFechas(rondas, {
          inicio: inicio.value,
          dias: elegidos,
          hora: hora.value,
          minutos: Number(minutos.value) || 0,
          cancha: cancha.value.trim(),
        }).map((juego) => ({ id: crypto.randomUUID(), ...juego }));
    if (!plan.length) {
      vista.replaceChildren(el('p', { class: 'note', text: 'Elige al menos un día de juego.' }));
      return;
    }
    const resumen = `${plan.length} juegos en ${rondas.length} jornadas, hasta el ${fechaBonita(plan.at(-1).fecha)}`;
    vista.replaceChildren(
      el('strong', { text: resumen }),
      el(
        'ul',
        { class: 'vista-previa' },
        plan.map((j) =>
          el('li', {
            text: `J${j.jornada} · ${fechaBonita(j.fecha)} ${j.hora} · ${nombreDe(j, 0)} en ${nombreDe(j, 1)}`,
          }),
        ),
      ),
    );
  };
  const controles = [inicio, hora, minutos, cancha, doble.control, ...dias.map((d) => d.control)];
  for (const control of controles) control.addEventListener('change', calcular);
  calcular();

  const abierta = hoja(
    'Generar temporada',
    [
      el('p', {
        class: 'note',
        text: 'Cada equipo enfrenta a los demás. Se agregan al calendario; no se borra nada.',
      }),
      formulario({
        hijos: [
          campo('Primera fecha', inicio),
          el('fieldset', { class: 'row dias' }, [
            el('legend', { text: 'Días de juego' }),
            ...dias.map((dia) => dia.nodo),
          ]),
          el('div', { class: 'row' }, [
            campo('Hora del primer juego', hora),
            campo('Minutos entre juegos', minutos),
          ]),
          campo('Cancha', cancha),
          doble.nodo,
          vista,
          avance.nodo,
        ],
        texto: 'Crear juegos',
        async alEnviar() {
          if (!plan.length) reclamar('Elige al menos un día de juego.');
          const filas = plan;
          // Desde aquí el plan no cambia: un reintento con otros datos repetiría juegos.
          for (const control of controles) control.disabled = true;
          // Si se cortó a la mitad, el segundo intento solo crea los que faltan.
          const hay = await ctx.datos.listar('juegos', { temporada_id: temporada.id });
          const creados = new Set(hay.map((j) => j.id));
          for (const [i, fila] of filas.entries()) {
            if (creados.has(fila.id)) continue;
            avance.decir(`Creando ${i + 1} de ${filas.length}…`);
            await ctx.datos.insertar('juegos', {
              liga_id: ctx.perfil.liga.id,
              temporada_id: temporada.id,
              ...fila,
            });
          }
          abierta.cerrar();
        },
      }),
    ],
    { alCerrar: refrescar },
  );
}

export function hojaTemporada({ ctx, refrescar }) {
  const nombre = entrada({ required: true, maxlength: 60 });
  const id = crypto.randomUUID();
  let creada = false;
  const abierta = hoja('Nueva temporada', [
    el('p', {
      class: 'note',
      text: 'Pasa a ser la temporada actual. La anterior queda guardada con sus juegos.',
    }),
    formulario({
      hijos: [campo('Nombre de la temporada', nombre)],
      texto: 'Crear temporada',
      async alEnviar() {
        if (!creada) {
          await ctx.datos.insertar('temporadas', {
            id,
            liga_id: ctx.perfil.liga.id,
            nombre: nombre.value.trim(),
          });
          creada = true;
        }
        await ctx.datos.rpc('usar_temporada', { p_temporada: id });
        abierta.cerrar();
        refrescar(id);
      },
    }),
  ]);
}

/** Botón que hace algo en la base y, si falla, lo dice al lado. */
export const botonesDeAdmin = ({ ctx, equipos, temporada, nombreDe, refrescar }) => [
  boton('Agregar juego', () => hojaJuego({ ctx, equipos, temporada, refrescar }), '', {
    id: 'agregar-juego',
  }),
  equipos.filter((e) => !e.archivado).length > 1
    ? boton(
        'Generar temporada',
        () => hojaGenerar({ ctx, equipos, temporada, nombreDe, refrescar }),
        'ghost',
        { id: 'generar-temporada' },
      )
    : null,
];
