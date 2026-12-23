import { crearAlBat } from '../juego/al-bat.js';
import { crearAlineacion, verAlineacion } from '../juego/alineacion.js';
import { crearDiamante } from '../juego/diamante.js';
import { relato, tablaMarcador, textoDeSituacion } from '../juego/marcador.js';
import { crearMesa, equipoDe } from '../juego/mesa.js';
import { bateadorActual } from '../motor/construir.js';
import { fechaBonita, horaYCancha } from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';
import { aviso, boton, etiquetaVivo, mensajeDe, nombresDe, repintar } from './piezas.js';

const MOTIVOS = {
  regular: 'Se jugaron todas las entradas.',
  nocaut: 'Terminó por nocaut.',
  dejado_en_terreno: 'El equipo local los dejó en el terreno.',
  cerrado: 'Cerrado antes de completar las entradas.',
};

const seccion = (nombre, hijos = []) => el('section', { 'aria-label': nombre }, hijos);

function cabecera({ juego, estado }, nombreDe) {
  const final = juego.estado === 'final' ? el('span', { class: 'tag', text: 'FINAL' }) : null;
  return [
    el('p', {}, [el('a', { href: '#/calendario', text: '‹ Calendario' })]),
    el('h2', { text: `${nombreDe(juego, 0)} en ${nombreDe(juego, 1)}` }),
    el('p', { class: 'sub' }, [
      juego.estado === 'en_vivo' ? etiquetaVivo() : final,
      `${fechaBonita(juego.fecha)} · ${horaYCancha(juego)}`,
    ]),
    juego.estado !== 'programado' && estado.terminado
      ? el('p', { class: 'banner', role: 'status', text: MOTIVOS[estado.motivo] })
      : null,
  ];
}

/** Antes de empezar: cada quien pone la suya y ve la del otro. */
function crearPrevia({ ctx, mesa }) {
  const nodo = seccion('Alineaciones');
  const falla = aviso();
  const editores = new Map();
  let montado = '';
  const empezar = boton('Empezar juego', async () => {
    falla.decir('');
    try {
      await ctx.datos.rpc('iniciar_juego', { p_juego: mesa.actual().juego.id });
      await mesa.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  });
  const ajenas = [el('div'), el('div')];

  return {
    nodo,
    actualizar(t, nombreDe) {
      const { juego, lados } = t;
      // En vivo se puede corregir hasta que haya una jugada; después se usa «Cambio de jugador».
      const abierta =
        juego.estado === 'programado' || (juego.estado === 'en_vivo' && !t.jugadas.length);
      nodo.hidden = !abierta;
      if (!abierta) return;
      const cuales = [juego.visitante_id, juego.local_id, lados.join(), juego.estado].join('|');
      if (cuales !== montado) {
        montado = cuales;
        editores.clear();
        const bloques = [0, 1].flatMap((lado) => {
          if (lado && !juego.local_id) return [];
          let cuerpo = ajenas[lado];
          if (lados.includes(lado)) {
            const editor = crearAlineacion({
              ctx,
              equipoId: equipoDe(juego, lado),
              lado,
              alGuardar: () => mesa.refrescar(),
            });
            editores.set(lado, editor);
            cuerpo = editor.nodo;
          }
          const titulo = `Alineación de ${nombreDe(juego, lado)}`;
          return [
            el('details', { class: 'card', open: true, 'data-lado': lado }, [
              el('summary', { text: titulo }),
              cuerpo,
            ]),
          ];
        });
        nodo.replaceChildren(
          el('div', { class: 'list' }, [
            ...bloques,
            falla.nodo,
            juego.estado === 'programado' && lados.length
              ? el('div', { class: 'row' }, [empezar])
              : null,
          ]),
        );
      }
      for (const [lado, editor] of editores) {
        editor.actualizar(t);
        const titulo = nodo.querySelector(`[data-lado="${lado}"] summary`);
        titulo.textContent = `Alineación de ${nombreDe(juego, lado)}`;
      }
      for (const lado of [0, 1]) {
        if (editores.has(lado) || (lado && !juego.local_id)) continue;
        const { alineacion, lanzador } = t.estado;
        ajenas[lado].replaceChildren(
          verAlineacion(alineacion[lado], lanzador[lado], mesa.nombreDe),
        );
        const titulo = nodo.querySelector(`[data-lado="${lado}"] summary`);
        titulo.textContent = `Alineación de ${nombreDe(juego, lado)}`;
      }
    },
  };
}

function montar(raiz, { ctx, mesa }) {
  const arriba = el('div');
  const tabla = el('div');
  const diamante = crearDiamante(mesa);
  const situacion = el('div');
  const jugando = el('div', { class: 'card situacion' }, [diamante.nodo, situacion]);
  const alBat = crearAlBat(mesa);
  const previa = crearPrevia({ ctx, mesa });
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
  const historia = seccion('Relato');
  raiz.replaceChildren(
    arriba,
    el('div', { class: 'list' }, [
      tabla,
      jugando,
      alBat.nodo,
      falla.nodo,
      el('div', { class: 'row' }, [deshacer]),
      previa.nodo,
      historia,
    ]),
  );

  return (t) => {
    const nombreDe = nombresDe(t.equipos);
    const { juego, estado, trabajo } = t;
    const enVivo = juego.estado === 'en_vivo';
    const empezado = juego.estado !== 'programado';
    repintar(arriba, cabecera(t, nombreDe));
    tabla.hidden = !empezado;
    if (empezado) repintar(tabla, [tablaMarcador(t, (lado) => nombreDe(juego, lado))]);
    jugando.hidden = !enVivo || estado.terminado;
    if (!jugando.hidden) {
      const visto = trabajo ?? estado;
      const quien = trabajo ? alBat.bateador(t) : bateadorActual(visto);
      situacion.replaceChildren(...textoDeSituacion(visto, quien, mesa.nombreDe));
      diamante.actualizar({ bases: visto.bases, tocable: Boolean(trabajo) });
    }
    alBat.actualizar(t);
    deshacer.hidden = !mesa.miUltima();
    previa.actualizar(t, nombreDe);
    historia.hidden = !empezado;
    if (empezado) repintar(historia, relato({ estado }));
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
