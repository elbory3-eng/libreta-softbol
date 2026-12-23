import { marcador } from '../motor/juego.js';
import { nombreMedia } from '../motor/narracion.js';
import { tresDecimales } from '../motor/promedios.js';
import { lideres, posiciones } from '../motor/temporada.js';
import { fechaBonita, horaYCancha } from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';
import { lista, nombresDe, tarjetaJuego } from './piezas.js';
import { avisoFaltan, celdaPersona, tabla, traerTemporada } from './temporada-vista.js';

const PROXIMOS = 4;
const CADA_MS = 20000;
const vacio = (text) => el('p', { class: 'empty', text });

function enVivo({ juegos, acumulado }, nombreDe) {
  const vivos = juegos.filter((j) => j.estado === 'en_vivo');
  if (!vivos.length) return [];
  return [
    el('h2', { text: 'En vivo' }),
    ...vivos.map((juego) => {
      const estado = acumulado.estados[juego.id];
      if (!estado) return tarjetaJuego({ juego, nombreDe });
      const outs = estado.outs === 1 ? '1 out' : `${estado.outs} outs`;
      const detalle = estado.terminado
        ? 'Terminado, falta cerrarlo'
        : `${nombreMedia(estado.media)} · ${outs}`;
      return tarjetaJuego({ juego, nombreDe, marcador: marcador(juego, estado), detalle });
    }),
  ];
}

function proximos({ juegos }, nombreDe) {
  const faltan = juegos.filter((j) => j.estado === 'programado').slice(0, PROXIMOS);
  return [
    el('h2', { text: 'Próximos juegos' }),
    ...faltan.map((juego) =>
      tarjetaJuego({
        juego,
        nombreDe,
        detalle: `${fechaBonita(juego.fecha)} · ${horaYCancha(juego)}`,
      }),
    ),
    faltan.length ? null : vacio('No hay juegos programados.'),
  ];
}

function tablaDePosiciones({ juegos, acumulado, equipos, temporada }) {
  const titulo = el('h2', { text: `Posiciones · ${temporada.nombre}` });
  const jugaron = new Set(juegos.flatMap((j) => [j.visitante_id, j.local_id]));
  const cuentan = equipos.filter((e) => !e.archivado || jugaron.has(e.id));
  if (!cuentan.length) {
    return [titulo, vacio('Agrega los equipos primero, en la pestaña Equipos.')];
  }
  const filas = posiciones(juegos, acumulado.estados, cuentan).map((f) => [
    f.nombre,
    f.j,
    f.g,
    f.p,
    f.e,
    f.cf,
    f.cc,
    f.dif > 0 ? `+${f.dif}` : f.dif,
    tresDecimales(f.pct),
  ]);
  return [
    titulo,
    tabla({
      titulo: 'Posiciones',
      columnas: ['Equipo', 'J', 'G', 'P', 'E', 'CF', 'CC', 'DIF', 'PCT'],
      filas,
    }),
    el('p', {
      class: 'note',
      text: 'Solo juegos cerrados. Si empatan en PCT, va primero quien ganó entre ellos y luego la diferencia de carreras.',
    }),
  ];
}

function tarjetasDeLideres(ctx, vista) {
  const grupos = lideres(vista.acumulado).filter((l) => l.filas.length);
  return [
    el('h2', { text: 'Líderes' }),
    grupos.length
      ? el(
          'div',
          { class: 'leaders' },
          grupos.map(({ categoria, filas }) =>
            el('section', { class: 'card', 'aria-label': categoria.titulo }, [
              el('h3', { text: categoria.titulo }),
              el(
                'ol',
                {},
                filas.map((f) =>
                  el('li', { value: f.puesto }, [
                    celdaPersona(ctx, vista.persona(f.jugador_id)),
                    ' ',
                    el('strong', { text: f.texto }),
                    el('div', { class: 'mini', text: vista.equipo(f.equipo_id) }),
                  ]),
                ),
              ),
            ]),
          ),
        )
      : vacio('Todavía no hay números. Salen solos cuando se anota un juego.'),
    grupos.length
      ? el('p', {}, [el('a', { href: '#/ranking', text: 'Ver el ranking completo' })])
      : null,
  ];
}

export function pintar(raiz, ctx) {
  let hayVivos = false;
  const bloque = lista({
    cargar: () => traerTemporada(ctx),
    pintar(vista) {
      hayVivos = vista.juegos.some((j) => j.estado === 'en_vivo');
      if (!vista.temporada) return [vacio('Todavía no hay temporadas.')];
      const nombreDe = nombresDe(vista.equipos);
      return [
        avisoFaltan(vista),
        ...enVivo(vista, nombreDe),
        ...proximos(vista, nombreDe),
        ...tablaDePosiciones(vista),
        ...tarjetasDeLideres(ctx, vista),
      ];
    },
  });
  raiz.append(el('h2', { text: ctx.perfil.liga.nombre }), bloque.nodo);
  const alVolver = () => {
    if (document.visibilityState === 'visible') bloque.refrescar();
  };
  const reloj = setInterval(() => {
    if (hayVivos) alVolver();
  }, CADA_MS);
  document.addEventListener('visibilitychange', alVolver);
  return () => {
    clearInterval(reloj);
    document.removeEventListener('visibilitychange', alVolver);
  };
}
