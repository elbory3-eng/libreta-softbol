import { dosDecimales, tresDecimales } from '../motor/promedios.js';
import { CATEGORIAS, categoriaDe, minimoCon, ranking } from '../motor/temporada.js';
import { el } from '../nucleo/dom.js';
import { campo, lista, selector } from './piezas.js';
import {
  avisoFaltan,
  celdaPersona,
  elegirTemporada,
  tabla,
  traerTemporada,
} from './temporada-vista.js';

const TODOS = '';
const vacio = (text) => el('p', { class: 'empty', text });

/* Columnas de Stats: [título, clave, formato]. Las tres letras de siempre, como en las planillas. */
const entero = (n) => String(n);
const enteras = (texto) => texto.split(' ').map((clave) => [clave, clave, entero]);
const TABLAS = {
  bateo: {
    titulo: 'Bateo',
    clave: 'AVG',
    columnas: [
      ['AVG', 'AVG', tresDecimales],
      ...enteras('G PA AB R H 2B 3B HR RBI BB HBP K SB CS SF SH ROE GDP'),
      ...['OBP', 'SLG', 'OPS'].map((c) => [c, c, tresDecimales]),
    ],
  },
  pitcheo: {
    titulo: 'Pitcheo',
    clave: 'ERA',
    subiendo: true,
    columnas: [
      ['ERA', 'ERA', dosDecimales],
      ...enteras('G'),
      ['JG', 'W', entero],
      ['JP', 'L', entero],
      ['IP', 'O', (n) => `${Math.floor(n / 3)}.${n % 3}`],
      ...enteras('BF H R ER BB HBP K HR'),
      ['WHIP', 'WHIP', dosDecimales],
    ],
  },
  fildeo: {
    titulo: 'Fildeo',
    clave: 'FPCT',
    columnas: [['FPCT', 'FPCT', tresDecimales], ...enteras('PO A E')],
  },
};

/** Sin dato va siempre al final, se ordene como se ordene. */
function ordenar(filas, clave, subiendo) {
  return [...filas].sort((a, b) => {
    const [x, y] = [a.numeros[clave] ?? null, b.numeros[clave] ?? null];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (subiendo ? x - y : y - x) || a.nombre.localeCompare(b.nombre, 'es');
  });
}

function textoMinimo({ minimo }, { acumulado }) {
  if (!minimo) return 'Los empates comparten puesto.';
  const juegos = Math.max(0, ...Object.values(acumulado.juegosPorEquipo));
  const pide = minimoCon(minimo, juegos);
  const regla =
    minimo === 'AB'
      ? '1.5 turnos por juego de su equipo'
      : '1 entrada lanzada por juego de su equipo';
  const unidad = { AB: ['turno', 'turnos'], IP: ['entrada', 'entradas'] }[minimo];
  const ejemplo = juegos
    ? ` Con ${juegos} ${juegos === 1 ? 'juego' : 'juegos'}: ${pide} ${unidad[pide === 1 ? 0 : 1]}.`
    : '';
  return `Mínimo para salir aquí: ${regla}.${ejemplo} Los empates comparten puesto.`;
}

export function pintar(raiz, ctx) {
  const esRanking = ctx.ruta === 'ranking';
  let temporadaId = null;
  let equipoId = TODOS;
  let categoria = categoriaDe('AVG');
  let cual = 'bateo';
  let orden = null;
  /** Filtrar u ordenar no vuelve a pedir nada: solo cambiar de temporada. */
  let leida = null;

  const elegir = (etiqueta, opciones, valor, id, alElegir) => {
    const control = selector(opciones, valor, { id });
    control.addEventListener('change', () => {
      alElegir(control.value);
      bloque.refrescar();
    });
    return campo(etiqueta, control);
  };

  function filtros(vista) {
    const propio = esRanking
      ? elegir(
          'Categoría',
          CATEGORIAS.map((c) => [c.clave, c.titulo]),
          categoria.clave,
          'cual-categoria',
          (valor) => (categoria = categoriaDe(valor)),
        )
      : elegir(
          'Tabla',
          Object.entries(TABLAS).map(([clave, t]) => [clave, t.titulo]),
          cual,
          'cual-tabla',
          (valor) => {
            cual = valor;
            orden = null;
          },
        );
    return el('div', { class: 'row' }, [
      propio,
      elegir(
        'Equipo',
        [[TODOS, 'Toda la liga'], ...vista.equipos.map((e) => [e.id, e.nombre])],
        equipoId,
        'cual-equipo',
        (valor) => (equipoId = valor),
      ),
      elegirTemporada(vista, (valor) => {
        temporadaId = valor;
        leida = null;
        bloque.refrescar();
      }),
    ]);
  }

  const delEquipo = (acumulado) => ({
    ...acumulado,
    jugadores: acumulado.jugadores.filter((j) => !equipoId || j.equipo_id === equipoId),
  });

  function verRanking(vista) {
    const filas = ranking(delEquipo(vista.acumulado), categoria);
    const base = { AB: 'AB', IP: 'IP' }[categoria.minimo];
    return [
      filas.length
        ? tabla({
            titulo: `Ranking de ${categoria.titulo}`,
            columnas: ['Jugador', '#', 'Equipo', ...(base ? [base] : []), categoria.clave],
            filas: filas.map((f) => [
              celdaPersona(ctx, vista.persona(f.jugador_id)),
              f.puesto,
              vista.equipo(f.equipo_id),
              ...(base ? [f.base] : []),
              el('strong', { text: f.texto }),
            ]),
          })
        : vacio('Todavía no hay jugadores con datos en esta categoría.'),
      el('p', { class: 'note', text: textoMinimo(categoria, vista) }),
    ];
  }

  function verStats(vista) {
    const { titulo, columnas, clave, subiendo = false } = TABLAS[cual];
    const por = orden ?? { clave, subiendo };
    const filas = delEquipo(vista.acumulado)
      .jugadores.filter((j) => j[cual])
      .map((j) => ({
        numeros: j[cual],
        nombre: vista.persona(j.jugador_id).nombre,
        equipo: vista.equipo(j.equipo_id),
      }));
    if (!filas.length)
      return [vacio('Todavía no hay números. Salen solos cuando se anota un juego.')];
    const cabeza = ([texto, suClave]) => {
      const boton = el('button', { type: 'button', id: `orden-${suClave}`, text: texto });
      boton.addEventListener('click', () => {
        // El primer toque va de mayor a menor; el segundo le da la vuelta.
        orden = { clave: suClave, subiendo: por.clave === suClave ? !por.subiendo : false };
        bloque.refrescar();
      });
      return boton;
    };
    return [
      tabla({
        titulo,
        columnas: ['Jugador', 'Equipo', ...columnas.map(cabeza)],
        filas: ordenar(filas, por.clave, por.subiendo).map((f) => [
          f.nombre,
          f.equipo,
          ...columnas.map(([, suClave, formato]) => formato(f.numeros[suClave])),
        ]),
        orden: {
          columna: 2 + columnas.findIndex(([, c]) => c === por.clave),
          sentido: por.subiendo ? 'ascending' : 'descending',
        },
      }),
      el('p', {
        class: 'note',
        text: 'Aquí salen todos, sin mínimo. Toca un título para ordenar.',
      }),
    ];
  }

  const bloque = lista({
    cargar: async () => (leida ??= await traerTemporada(ctx, temporadaId)),
    pintar(vista) {
      if (!vista.temporada) return [vacio('Todavía no hay temporadas.')];
      return [
        filtros(vista),
        avisoFaltan(vista),
        ...(esRanking ? verRanking(vista) : verStats(vista)),
      ];
    },
  });
  raiz.append(el('h2', { text: esRanking ? 'Ranking' : 'Estadísticas' }), bloque.nodo);
}
