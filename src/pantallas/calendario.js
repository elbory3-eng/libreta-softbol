import { marcador, reproducir } from '../motor/juego.js';
import { fechaBonita, porFecha } from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';
import { calendarioPdf, calendarioPng, compartirArchivo } from '../nucleo/exportar.js';
import { leerJugadas } from '../sinc/temporada.js';
import { botonesDeAdmin, hojaJuego, hojaTemporada } from './calendario-admin.js';
import {
  aviso,
  boton,
  botonSeguro,
  campo,
  lista,
  mensajeDe,
  nombresDe,
  selector,
  tarjetaJuego,
} from './piezas.js';

const TODOS = '';

/** Un título por día y debajo sus juegos. */
function porDias(dias, fila) {
  return dias.flatMap(({ fecha, juegos: delDia }) => [
    el('h3', { text: fechaBonita(fecha) }),
    ...delDia.map(fila),
  ]);
}

function exportar({ titulo, juegos, nombreDe, archivo, falla }) {
  const con = (armar, ext) => async () => {
    try {
      await compartirArchivo(`${archivo}.${ext}`, await armar({ titulo, juegos, nombreDe }));
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  return el('div', { class: 'row' }, [
    boton('Compartir imagen', con(calendarioPng, 'png'), 'ghost sm'),
    boton('Compartir PDF', con(calendarioPdf, 'pdf'), 'ghost sm'),
  ]);
}

const sinAcentos = (texto) =>
  texto
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function pintar(raiz, ctx) {
  const admin = ctx.perfil.miembro.rol === 'admin';
  const filtro = { liga_id: ctx.perfil.liga.id };
  let temporadaId = null;
  let equipoId = TODOS;
  const falla = aviso();

  /** Hace algo en la base y vuelve a leer; si falla, lo dice arriba. */
  const hacer = (fn) => async () => {
    falla.decir('');
    try {
      await fn();
      await bloque.refrescar();
    } catch (error) {
      falla.decir(mensajeDe(error));
    }
  };
  const borrar = (temporada, juegoId) =>
    hacer(() =>
      ctx.datos.rpc('borrar_programados', { p_temporada: temporada.id, p_juego: juegoId }),
    );

  async function cargar() {
    const [temporadas, equipos] = await Promise.all([
      ctx.datos.listar('temporadas', filtro, ['nombre']),
      ctx.datos.listar('equipos', filtro, ['nombre']),
    ]);
    const temporada =
      temporadas.find((t) => t.id === temporadaId) ??
      temporadas.find((t) => t.actual) ??
      temporadas[0];
    const juegos = temporada
      ? await ctx.datos.listar('juegos', { temporada_id: temporada.id }, ['fecha', 'hora'])
      : [];
    const { liga } = ctx.perfil;
    const { jugadasPorJuego, alineacionesPorJuego } = await leerJugadas({
      datos: ctx.datos,
      sinc: ctx.sinc,
      ligaId: liga.id,
      juegos,
    });
    const marcadores = new Map(
      juegos
        .filter((j) => jugadasPorJuego[j.id])
        .map((juego) => {
          const estado = reproducir({
            juego,
            jugadas: jugadasPorJuego[juego.id],
            alineaciones: alineacionesPorJuego[juego.id] ?? [],
            reglas: liga,
          });
          return [juego.id, marcador(juego, estado)];
        }),
    );
    return { temporadas, temporada, equipos, juegos, marcadores };
  }

  function elegirVista({ temporadas, temporada, equipos }) {
    const cual = selector(
      temporadas.map((t) => [t.id, t.actual ? `${t.nombre} (actual)` : t.nombre]),
      temporada.id,
      { id: 'cual-temporada' },
    );
    cual.addEventListener('change', () => {
      temporadaId = cual.value;
      bloque.refrescar();
    });
    const quien = selector(
      [[TODOS, 'Todos los equipos'], ...equipos.map((e) => [e.id, e.nombre])],
      equipoId,
      { id: 'cual-equipo' },
    );
    quien.addEventListener('change', () => {
      equipoId = quien.value;
      bloque.refrescar();
    });
    const nueva = boton(
      'Nueva temporada',
      () =>
        hojaTemporada({
          ctx,
          refrescar(id) {
            temporadaId = id;
            bloque.refrescar();
          },
        }),
      'ghost',
      { id: 'nueva-temporada' },
    );
    const usar = boton(
      'Usar como actual',
      hacer(() => ctx.datos.rpc('usar_temporada', { p_temporada: temporada.id })),
      'ghost',
    );
    return el('div', { class: 'row' }, [
      campo('Temporada', cual),
      campo('Equipo', quien),
      ...(admin ? [nueva, temporada.actual ? null : usar] : []),
    ]);
  }

  function pintarTodo(vista) {
    const { temporada, equipos, juegos, marcadores } = vista;
    if (!temporada) return [el('p', { class: 'empty', text: 'Todavía no hay temporadas.' })];
    const nombreDe = nombresDe(equipos);
    const refrescar = () => bloque.refrescar();
    const tarjeta = (juego) =>
      tarjetaJuego({ juego, nombreDe, marcador: marcadores.get(juego.id) });
    const conBotones = (juego) => {
      if (!admin) return tarjeta(juego);
      const de = `${nombreDe(juego, 0)} en ${nombreDe(juego, 1)}`;
      return el('div', { role: 'group', 'aria-label': de }, [
        tarjeta(juego),
        el('div', { class: 'row pie-juego' }, [
          boton(
            'Editar',
            () => hojaJuego({ ctx, equipos, temporada, juego, refrescar }),
            'ghost sm',
            { id: `editar-${juego.id}`, 'aria-label': `Editar ${de}` },
          ),
          botonSeguro('Borrar', borrar(temporada, juego.id), { clase: 'danger sm' }),
        ]),
      ]);
    };
    const mios = juegos.filter((j) => !equipoId || [j.visitante_id, j.local_id].includes(equipoId));
    const en = (estado) => mios.filter((j) => j.estado === estado);
    const [vivos, faltan, finales] = [en('en_vivo'), en('programado'), en('final')];
    const equipo = equipos.find((e) => e.id === equipoId)?.nombre;
    const titulo = [ctx.perfil.liga.nombre, temporada.nombre, equipo].filter(Boolean).join(' · ');
    const archivo = ['calendario', equipo && sinAcentos(equipo)].filter(Boolean).join('-');
    const vacio = admin
      ? 'No hay juegos programados. Agrega uno o genera la temporada.'
      : 'No hay juegos programados.';
    const crear = equipos.some((e) => !e.archivado)
      ? el(
          'div',
          { class: 'row' },
          botonesDeAdmin({ ctx, equipos, temporada, nombreDe, refrescar }),
        )
      : el('p', { class: 'empty', text: 'Agrega los equipos primero, en la pestaña Equipos.' });
    return [
      elegirVista(vista),
      admin ? crear : null,
      ...(vivos.length ? [el('h3', { text: 'En vivo' }), ...vivos.map(tarjeta)] : []),
      ...(faltan.length
        ? [
            exportar({ titulo, juegos: faltan, nombreDe, archivo, falla }),
            ...porDias(porFecha(faltan), conBotones),
          ]
        : []),
      vivos.length || faltan.length ? null : el('p', { class: 'empty', text: vacio }),
      finales.length ? el('h2', { text: 'Resultados' }) : null,
      ...porDias(porFecha(finales).reverse(), tarjeta),
      admin && juegos.some((j) => j.estado === 'programado')
        ? el('div', { class: 'row' }, [
            botonSeguro('Borrar los juegos sin jugar', borrar(temporada, null), {
              pregunta: () => 'Se borran todos los de esta temporada. Toca otra vez',
            }),
          ])
        : null,
    ];
  }

  const bloque = lista({ cargar, pintar: pintarTodo });
  raiz.append(el('h2', { text: 'Calendario' }), falla.nodo, bloque.nodo);
}
