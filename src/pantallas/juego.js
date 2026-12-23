import { crearAlBat } from '../juego/al-bat.js';
import { listaAvisos } from '../juego/avisos.js';
import { crearCierre, equiposQueFaltan } from '../juego/cerrar.js';
import { hojaCorregir, puedeCorregir } from '../juego/corregir.js';
import { crearDefensa } from '../juego/defensa.js';
import { crearDiamante } from '../juego/diamante.js';
import { hojaFildeo, llevaFildeo } from '../juego/fildeo.js';
import { relato, tablaMarcador, textoDeSituacion } from '../juego/marcador.js';
import { crearMesa, equipoDe } from '../juego/mesa.js';
import { crearPrevia } from '../juego/previa.js';
import { bateadorActual } from '../motor/construir.js';
import { fechaBonita, horaYCancha } from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';
import {
  aviso,
  boton,
  botonSeguro,
  etiquetaVivo,
  mensajeDe,
  nombresDe,
  repintar,
} from './piezas.js';

const MOTIVOS = {
  regular: 'Se jugaron todas las entradas.',
  nocaut: 'Terminó por nocaut.',
  dejado_en_terreno: 'El equipo local los dejó en el terreno.',
  cerrado: 'Cerrado antes de completar las entradas.',
};

function cabecera(t, nombreDe) {
  const { juego, estado, lados } = t;
  const final = juego.estado === 'final' ? el('span', { class: 'tag', text: 'FINAL' }) : null;
  const banda = (texto) => el('p', { class: 'banner', text: texto });
  const oficial = juego.oficial_visitante != null && `Oficial: ${juego.motivo_oficial}`;
  const faltan = equiposQueFaltan(t, nombreDe).map((n) => `Faltan jugadas de ${n} por llegar`);
  const soloMira = juego.estado === 'en_vivo' && !lados.length;
  return [
    el('p', {}, [el('a', { href: '#/calendario', text: '‹ Calendario' })]),
    el('h2', { text: `${nombreDe(juego, 0)} en ${nombreDe(juego, 1)}` }),
    el('p', { class: 'sub' }, [
      juego.estado === 'en_vivo' ? etiquetaVivo() : final,
      `${fechaBonita(juego.fecha)} · ${horaYCancha(juego)}`,
      soloMira ? ' · Solo lo estás viendo' : null,
    ]),
    oficial ? banda(oficial) : null,
    juego.estado !== 'programado' && estado.terminado ? banda(MOTIVOS[estado.motivo]) : null,
    ...faltan.map(banda),
  ];
}

/** Lo que va al final de cada renglón del relato: quién la anotó y los botones que toquen. */
function crearDecorado({ ctx, mesa }) {
  return (id) => {
    const t = mesa.actual();
    const jugada = t.jugadas.find((j) => j.id === id);
    if (!jugada) return [];
    const cambio = t.cambiadas.get(id);
    const quien = jugada.creada_por ? `Anotó ${mesa.nombreDe(jugada.creada_por)}` : 'Por enviar';
    const nota = cambio ? `${quien} · Cambió ${mesa.nombreDe(cambio)}` : quien;
    const ladoDefensa = 1 - (jugada.media % 2);
    const defiendo =
      t.juego.estado === 'en_vivo' &&
      !jugada.anulada &&
      llevaFildeo(jugada) &&
      t.lados.includes(ladoDefensa) &&
      (ladoDefensa === 0 || t.juego.local_id);
    return [
      el('span', { class: 'note', text: nota }),
      defiendo
        ? boton(
            'Defensa',
            () => hojaFildeo({ mesa, jugada, equipoId: equipoDe(t.juego, ladoDefensa) }),
            'ghost sm',
            { id: `defensa-${id}` },
          )
        : null,
      puedeCorregir(t, jugada, ctx.perfil)
        ? boton('Corregir', () => hojaCorregir({ mesa, datos: ctx.datos, jugada }), 'ghost sm', {
            id: `corregir-${id}`,
          })
        : null,
    ];
  };
}

function montar(raiz, { ctx, mesa }) {
  const arriba = el('div');
  const tabla = el('div');
  const diamante = crearDiamante(mesa);
  const situacion = el('div');
  const jugando = el('section', { class: 'card situacion', 'aria-label': 'Ahora' }, [
    diamante.nodo,
    situacion,
  ]);
  const alBat = crearAlBat(mesa);
  const defensa = crearDefensa(mesa);
  const previa = crearPrevia({ ctx, mesa });
  const cierre = crearCierre({ ctx, mesa });
  const decorar = crearDecorado({ ctx, mesa });
  const falla = aviso();
  const deshacer = boton(
    'Deshacer',
    async () => {
      falla.decir('');
      try {
        await mesa.deshacer();
      } catch (error) {
        falla.decir(mensajeDe(error));
      }
    },
    'ghost',
  );
  const adelantar = botonSeguro('Empezar nuestra mitad', mesa.adelantar, {
    clase: 'ghost',
    pregunta: () => '¿Ya terminó la del otro? Toca otra vez',
  });
  const revisar = el('div');
  const historia = el('section', { 'aria-label': 'Relato' });
  raiz.replaceChildren(
    arriba,
    el('div', { class: 'list' }, [
      tabla,
      jugando,
      alBat.nodo,
      falla.nodo,
      el('div', { class: 'row' }, [deshacer, adelantar]),
      defensa.nodo,
      previa.nodo,
      ...cierre.nodos,
      revisar,
      historia,
    ]),
  );
  let contado = '';

  /** El relato se cambia solo si dice algo nuevo: repintarlo de más puede tragarse un toque. */
  function contar(t) {
    const { estado, jugadas, cambiadas, lados, juego } = t;
    const quienes = jugadas.map((j) => [j.id, j.creada_por && mesa.nombreDe(j.creada_por)]);
    const { relato: vivas, anuladas, ignoradas, avisos } = estado;
    const partes = [vivas, anuladas, ignoradas, avisos, quienes, [...cambiadas], lados];
    const dice = JSON.stringify([...partes, juego.estado]);
    if (dice === contado) return;
    contado = dice;
    const abierto = revisar.querySelector('details')?.open;
    repintar(revisar, listaAvisos(t, { nombreDe: mesa.nombreDe, decorar }));
    if (abierto) revisar.querySelector('details')?.setAttribute('open', '');
    repintar(historia, relato({ estado, decorar }));
  }

  return (t) => {
    const nombreDe = nombresDe(t.equipos);
    const { juego, estado, trabajo, lados } = t;
    const jugandose = juego.estado === 'en_vivo' && !estado.terminado;
    const empezado = juego.estado !== 'programado';
    repintar(arriba, cabecera(t, nombreDe));
    tabla.hidden = !empezado;
    if (empezado) repintar(tabla, [tablaMarcador(t, (lado) => nombreDe(juego, lado))]);
    jugando.hidden = !jugandose;
    if (jugandose) {
      const visto = trabajo ?? estado;
      const quien = trabajo ? alBat.bateador(t) : bateadorActual(visto);
      situacion.replaceChildren(...textoDeSituacion(visto, quien, mesa.nombreDe));
      diamante.actualizar({ bases: visto.bases, tocable: Boolean(trabajo) });
    }
    alBat.actualizar(t);
    deshacer.hidden = !mesa.miUltima();
    adelantar.hidden = !jugandose || !lados.length || trabajo !== null;
    defensa.actualizar(t);
    previa.actualizar(t, nombreDe);
    cierre.actualizar(t, nombreDe);
    historia.hidden = !empezado;
    if (empezado) contar(t);
  };
}

export function pintar(raiz, ctx) {
  const [juegoId] = ctx.partes;
  raiz.classList.add('juego');
  const estado = aviso('nota');
  estado.decir('Cargando el juego…');
  raiz.append(estado.nodo);
  let refrescar = null;
  const mesa = crearMesa({
    ctx,
    juegoId,
    alCambiar(t) {
      if (t.juego) {
        refrescar ??= montar(raiz, { ctx, mesa });
        refrescar(t);
        return;
      }
      if (refrescar) return;
      const texto = t.error ? mensajeDe({ codigo: t.error }) : 'Ese juego no existe.';
      raiz.replaceChildren(
        el('p', { class: 'empty', text: texto }),
        t.error ? boton('Reintentar', () => mesa.refrescar()) : '',
      );
    },
  });
  return mesa.cerrar;
}
