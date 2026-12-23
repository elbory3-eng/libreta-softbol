import { el } from '../nucleo/dom.js';
import { POSICIONES } from '../nucleo/posiciones.js';
import {
  aviso,
  boton,
  campo,
  formulario,
  reclamar,
  repintar,
  selector,
} from '../pantallas/piezas.js';
import { conNumero } from './cambios.js';

const DE_CAMPO = ['P', 'C', '1B', '2B', '3B', 'CC', 'JI', 'JC', 'JD'];
const siglas = POSICIONES.map(([sigla]) => [sigla, sigla]);

/** Los activos en su posición; a quien le falte o la repita, una libre. */
export function proponer(jugadores, modalidad) {
  const cupo = modalidad === 'rapido' ? 9 : 10;
  const libres = new Set(modalidad === 'rapido' ? DE_CAMPO : [...DE_CAMPO, 'JE']);
  const elegidos = [...jugadores]
    .sort((a, b) => Number(!libres.has(a.posicion)) - Number(!libres.has(b.posicion)))
    .slice(0, cupo)
    .map((j) => {
      const suya = libres.delete(j.posicion);
      return { jugador_id: j.id, posicion: suya ? j.posicion : null };
    });
  const quedan = [...libres];
  return elegidos.map((o) => ({ ...o, posicion: o.posicion ?? quedan.shift() ?? 'BD' }));
}

/**
 * Orden al bate, posiciones y lanzador inicial de un equipo. Lo escrito vive aquí hasta «Guardar»: que
 * llegue algo del otro equipo no lo borra.
 */
export function crearAlineacion({ ctx, equipoId, lado, alGuardar }) {
  const cuerpo = el('div', { class: 'list' });
  const listo = aviso('nota');
  let orden = null;
  let lanzador = null;
  let guardada = null;
  let plantel = [];
  let juegoId = null;

  const lanzadorDe = (filas) => filas.find((o) => o.posicion === 'P')?.jugador_id;

  function tocado() {
    listo.decir('Hay cambios sin guardar.');
    pintar();
  }

  function fila(o, i) {
    const n = i + 1;
    const usados = new Set(orden.map((x) => x.jugador_id));
    const quien = selector(
      plantel
        .filter((j) => j.id === o.jugador_id || !usados.has(j.id))
        .map((j) => [j.id, conNumero(j)]),
      o.jugador_id,
      { id: `quien-${lado}-${i}`, 'aria-label': `Bateador ${n}` },
    );
    quien.addEventListener('change', () => {
      if (lanzador === o.jugador_id) lanzador = quien.value;
      orden[i] = { ...o, jugador_id: quien.value };
      tocado();
    });
    const donde = selector(siglas, o.posicion, {
      id: `donde-${lado}-${i}`,
      'aria-label': `Posición del bateador ${n}`,
    });
    donde.addEventListener('change', () => {
      orden[i] = { ...o, posicion: donde.value };
      if (donde.value === 'P') lanzador = o.jugador_id;
      tocado();
    });
    const mover = (a) => {
      if (a < 0 || a >= orden.length) return;
      [orden[i], orden[a]] = [orden[a], orden[i]];
      tocado();
      document.getElementById(`${a < i ? 'subir' : 'bajar'}-${lado}-${a}`)?.focus();
    };
    const flecha = (id, signo, nombre, alTocar) =>
      boton(signo, alTocar, 'ghost sm', { id: `${id}-${lado}-${i}`, 'aria-label': nombre });
    return el('li', { class: 'lu' }, [
      el('strong', { text: n }),
      quien,
      donde,
      el('span', { class: 'cell' }, [
        flecha('subir', '↑', `Subir al bateador ${n}`, () => mover(i - 1)),
        flecha('bajar', '↓', `Bajar al bateador ${n}`, () => mover(i + 1)),
        flecha('sacar', '✕', `Sacar al bateador ${n}`, () => {
          orden.splice(i, 1);
          tocado();
        }),
      ]),
    ]);
  }

  async function guardar() {
    if (!orden.length) reclamar('Agrega al menos un bateador.');
    if (!lanzador) reclamar('Elige el lanzador inicial.');
    const valores = { orden, lanzador_inicial: lanzador };
    if (guardada) await ctx.datos.actualizar('alineaciones', guardada.id, valores);
    else {
      await ctx.datos.insertar('alineaciones', {
        juego_id: juegoId,
        equipo_id: equipoId,
        lado,
        ...valores,
      });
    }
    listo.decir('Alineación guardada.');
    await alGuardar();
  }

  function pintar() {
    const usados = new Set(orden.map((o) => o.jugador_id));
    const libre = plantel.find((j) => !usados.has(j.id));
    // El lanzador puede no batear: por eso sale de todo el plantel.
    const quienLanza = selector(
      [['', 'Elige uno'], ...plantel.map((j) => [j.id, conNumero(j)])],
      lanzador ?? '',
      { id: `lanza-${lado}` },
    );
    quienLanza.addEventListener('change', () => {
      lanzador = quienLanza.value || null;
      listo.decir('Hay cambios sin guardar.');
    });
    const agregar = boton(
      'Agregar bateador',
      () => {
        orden.push({ jugador_id: libre.id, posicion: 'BD' });
        tocado();
      },
      'ghost',
      { id: `agregar-${lado}` },
    );
    repintar(cuerpo, [
      formulario({
        hijos: [
          el('ol', { class: 'plantel', 'aria-label': 'Orden al bate' }, orden.map(fila)),
          campo('Lanzador inicial', quienLanza),
          listo.nodo,
        ],
        texto: 'Guardar alineación',
        alEnviar: guardar,
        extras: libre ? [agregar] : [],
      }),
    ]);
  }

  return {
    nodo: cuerpo,
    actualizar({ juego, alineaciones, jugadores, reglas }) {
      juegoId = juego.id;
      guardada = alineaciones.find((a) => a.lado === lado) ?? null;
      const suyos = jugadores.filter((j) => j.equipo_id === equipoId && j.activo);
      if (orden || !suyos.length) {
        if (!orden) {
          cuerpo.replaceChildren(
            el('p', { class: 'empty', text: 'Este equipo no tiene jugadores activos.' }),
          );
        }
        return;
      }
      plantel = suyos;
      orden = guardada?.orden.map((o) => ({ ...o })) ?? proponer(suyos, reglas.modalidad);
      lanzador = guardada?.lanzador_inicial ?? lanzadorDe(orden) ?? null;
      // Un archivado que ya estaba en la alineación se sigue viendo.
      const dentro = new Set([...orden.map((o) => o.jugador_id), lanzador]);
      plantel = jugadores.filter((j) => j.equipo_id === equipoId && (j.activo || dentro.has(j.id)));
      pintar();
    },
  };
}

/** La alineación de un equipo que no es mío. */
export function verAlineacion(orden, lanzador, nombreDe) {
  if (!orden.length) return el('p', { class: 'note', text: 'Todavía no la han puesto.' });
  return el('div', {}, [
    el(
      'ol',
      { class: 'solo-ver' },
      orden.map((o) => el('li', { text: `${nombreDe(o.jugador_id)} · ${o.posicion}` })),
    ),
    lanzador ? el('p', { class: 'note', text: `Lanzador: ${nombreDe(lanzador)}` }) : null,
  ]);
}
