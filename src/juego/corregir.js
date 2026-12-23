import { posEntre } from '../motor/construir.js';
import { esOfensiva } from '../motor/fusion.js';
import { nombreMedia, textoAnulada } from '../motor/narracion.js';
import { RESULTADOS } from '../motor/resultados.js';
import { el } from '../nucleo/dom.js';
import {
  aviso,
  boton,
  campo,
  formulario,
  hoja,
  lista,
  mensajeDe,
  selector,
} from '../pantallas/piezas.js';
import { editorDeTurno } from './editor-turno.js';

const ACCIONES = [
  ['ADV', 'Avanza una base'],
  ['SB', 'Se roba la base'],
  ['CS', 'Atrapado robando'],
  ['PO', 'Out en la base'],
];
const RESULTADO = Object.entries(RESULTADOS).map(([codigo, r]) => [codigo, r.etiqueta]);

const hora = (cuando) =>
  new Date(cuando).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' });

/** Turno con resultado, bateador, movimientos e impulsadas. `leer()` da sus `datos`. */
function camposDeTurno({ mesa, antes, media, datos = {} }) {
  const problema = aviso();
  const orden = antes.alineacion[media % 2].map((o) => o.jugador_id);
  const suTurno = orden[antes.turno[media % 2]];
  const bateador_id = datos.bateador_id ?? suTurno;
  const ids = [...new Set([bateador_id, ...orden])].filter(Boolean);
  const resultado = selector(RESULTADO, datos.resultado ?? '1B');
  const bateador = selector(
    ids.map((id) => [id, mesa.nombreDe(id)]),
    bateador_id,
  );
  let mensaje = null;
  const editor = editorDeTurno({
    situacion: antes,
    codigo: resultado.value,
    ...datos,
    bateador_id,
    nombreDe: mesa.nombreDe,
    alValidar(nuevo) {
      mensaje = nuevo;
      problema.decir(nuevo);
    },
  });
  resultado.addEventListener('change', () => editor.cambiarResultado(resultado.value));
  bateador.addEventListener('change', () => editor.cambiarBateador(bateador.value));
  return {
    nodos: [
      campo('Resultado', resultado),
      campo('Bateador', bateador),
      ...editor.nodos,
      problema.nodo,
    ],
    leer: () => (mensaje ? null : editor.leer()),
  };
}

/** Agrega un turno que se quedó sin anotar justo antes de otra jugada. */
function hojaFalto(mesa, jugada) {
  const antes = mesa.antesDe(jugada);
  const turno = camposDeTurno({ mesa, antes, media: jugada.media });
  const abierta = hoja('Agregar una que faltó', [
    el('p', {
      class: 'note',
      text: `Va antes de «${textoAnulada(jugada, mesa.nombreDe)}». Lo demás se recalcula solo.`,
    }),
    formulario({
      hijos: turno.nodos,
      texto: 'Agregar',
      async alEnviar() {
        const datos = turno.leer();
        if (!datos) return;
        const { juego_id, equipo_id, media, pos } = jugada;
        // Las anuladas también ocupan su lugar.
        const previas = mesa
          .actual()
          .jugadas.filter((j) => j.equipo_id === equipo_id && j.media === media)
          .map((j) => Number(j.pos))
          .filter((p) => p < Number(pos));
        await mesa.insertar({
          id: crypto.randomUUID(),
          juego_id,
          equipo_id,
          media,
          pos: posEntre(Math.max(0, ...previas), pos),
          tipo: 'turno',
          datos,
        });
        abierta.cerrar();
      },
    }),
  ]);
}

/** Quién la anotó y cada cambio, con la hora. */
function historial({ mesa, datos, jugada }) {
  const quien = (id) => mesa.nombreDe(id);
  return lista({
    cargar: async () => ({
      cambios: await datos.listar('jugadas_historial', { jugada_id: jugada.id }, ['cuando']),
    }),
    pintar: ({ cambios }) => [
      el('ul', { class: 'relato', 'aria-label': 'Historial' }, [
        jugada.creada
          ? el('li', { text: `${hora(jugada.creada)} · La anotó ${quien(jugada.creada_por)}` })
          : el('li', { text: 'Todavía no ha salido de este teléfono.' }),
        ...cambios.map((c) => {
          const era = textoAnulada({ tipo: jugada.tipo, datos: c.datos_antes }, mesa.nombreDe);
          const estaba = c.anulada_antes ? ' (anulada)' : '';
          return el('li', {
            text: `${hora(c.cuando)} · La cambió ${quien(c.por)}. Antes: ${era}${estaba}`,
          });
        }),
      ]),
    ],
  }).nodo;
}

/** ¿Esta persona puede corregir esa jugada ahora? */
export function puedeCorregir({ juego, lados }, jugada, { miembro }) {
  if (juego.estado === 'final') return miembro.rol === 'admin';
  if (juego.estado !== 'en_vivo') return false;
  const mia = (lado) =>
    jugada.equipo_id === (lado && juego.local_id ? juego.local_id : juego.visitante_id);
  return lados.some(mia);
}

export function hojaCorregir({ mesa, datos, jugada }) {
  const falla = aviso();
  const { juego } = mesa.actual();
  const hacer = (cambios) => async () => {
    try {
      await mesa.cambiar(jugada.id, cambios);
      abierta.cerrar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  let editor = null;
  if (jugada.tipo === 'turno') {
    const antes = mesa.antesDe(jugada);
    editor = camposDeTurno({ mesa, antes, media: jugada.media, datos: jugada.datos });
  } else if (jugada.tipo === 'corredor') {
    const accion = selector(ACCIONES, jugada.datos.accion);
    editor = {
      nodos: [campo('Qué hizo el corredor', accion)],
      leer: () => ({ ...jugada.datos, accion: accion.value }),
    };
  }
  const abierta = hoja('Corregir jugada', [
    el('p', {
      text: `${nombreMedia(jugada.media)} · ${textoAnulada(jugada, mesa.nombreDe)}`,
    }),
    falla.nodo,
    el('div', { class: 'row' }, [
      jugada.anulada
        ? boton('Restaurar', hacer({ anulada: false }), 'ghost')
        : boton('Anular', hacer({ anulada: true }), 'danger'),
      esOfensiva(jugada, juego)
        ? boton(
            'Agregar una que faltó',
            () => {
              abierta.cerrar();
              hojaFalto(mesa, jugada);
            },
            'ghost',
          )
        : null,
    ]),
    editor
      ? formulario({
          hijos: editor.nodos,
          texto: 'Guardar cambios',
          async alEnviar() {
            const nuevos = editor.leer();
            if (nuevos) await hacer({ datos: nuevos })();
          },
        })
      : null,
    el('h3', { text: 'Historial' }),
    historial({ mesa, datos, jugada }),
  ]);
}
