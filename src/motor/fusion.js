/** Orden único de las jugadas: no depende de cuándo llegaron. Ver blueprint §5, «Orden». */

const OFENSIVAS = ['turno', 'corredor', 'fin_media'];

const porTexto = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const porPos = (a, b) => Number(a.pos) - Number(b.pos) || porTexto(a.id, b.id);

function canonico(valor) {
  if (Array.isArray(valor)) return valor.map(canonico);
  if (valor === null || typeof valor !== 'object') return valor;
  return Object.fromEntries(
    Object.keys(valor)
      .sort()
      .map((clave) => [clave, canonico(valor[clave])]),
  );
}

function huella({ anulada, datos, equipo_id, media, pos, tipo }) {
  return JSON.stringify(
    canonico({ anulada: Boolean(anulada), datos, equipo_id, media, pos: Number(pos), tipo }),
  );
}

function gana(nueva, actual) {
  if (Boolean(nueva.local) !== Boolean(actual.local)) return !nueva.local;
  return huella(nueva) > huella(actual);
}

function unaPorId(jugadas) {
  const filas = new Map();
  for (const jugada of jugadas) {
    const actual = filas.get(jugada.id);
    if (!actual || gana(jugada, actual)) filas.set(jugada.id, jugada);
  }
  return [...filas.values()];
}

/** Lado (0 visitante, 1 local) del equipo de una jugada. */
export const ladoDe = (equipoId, juego) => (equipoId === juego.visitante_id ? 0 : 1);

export function esOfensiva(jugada, juego) {
  if (OFENSIVAS.includes(jugada.tipo)) return true;
  return jugada.tipo === 'cambio' && ladoDe(jugada.equipo_id, juego) === jugada.media % 2;
}

/** Pone cada jugada defensiva justo después de la última ofensiva que se veía al anotarla. */
function intercalar(filas, juego) {
  const ofensiva = filas.filter((fila) => esOfensiva(fila, juego)).sort(porPos);
  const defensiva = filas
    .filter((fila) => !esOfensiva(fila, juego))
    .map((fila) => {
      const tras = Number(fila.datos?.tras_pos) || 0;
      return { fila, lugar: ofensiva.filter((o) => Number(o.pos) <= tras).length };
    })
    .sort((a, b) => a.lugar - b.lugar || porPos(a.fila, b.fila));
  const salida = [];
  for (let i = 0; i <= ofensiva.length; i += 1) {
    salida.push(...defensiva.filter((d) => d.lugar === i).map((d) => d.fila));
    if (i < ofensiva.length) salida.push(ofensiva[i]);
  }
  return salida;
}

/** Un fildeo por jugada; los que no calzan van a `ignoradas`. */
function indexarFildeos(filas, vivas) {
  const jugadas = new Map(vivas.map((fila) => [fila.id, fila]));
  const fildeos = new Map();
  const ignoradas = [];
  for (const fildeo of filas.sort(porPos)) {
    const jugada = jugadas.get(fildeo.datos?.jugada_id);
    if (!jugada || !['turno', 'corredor'].includes(jugada.tipo)) {
      ignoradas.push({ jugada_id: fildeo.id, motivo: 'fildeo_sin_jugada' });
    } else if (jugada.media !== fildeo.media) {
      ignoradas.push({ jugada_id: fildeo.id, motivo: 'fildeo_de_otra_media' });
    } else {
      fildeos.set(jugada.id, fildeo);
    }
  }
  return { fildeos, ignoradas };
}

/**
 * @param {object[]} jugadas filas del servidor y de la cola (`local: true`), en cualquier orden
 * @param {{visitante_id: string, local_id: string|null}} juego
 * @returns {{medias: Map<number, object[]>, fildeos: Map<string, object>, anuladas: object[],
 *   ignoradas: {jugada_id: string, motivo: string}[]}}
 */
export function ordenar(jugadas, juego) {
  const grupos = new Map();
  for (const fila of unaPorId(jugadas)) {
    if (!grupos.has(fila.media)) grupos.set(fila.media, []);
    grupos.get(fila.media).push(fila);
  }
  const medias = new Map();
  const anuladas = [];
  const fildeos = [];
  for (const media of [...grupos.keys()].sort((a, b) => a - b)) {
    const filas = grupos.get(media);
    anuladas.push(
      ...intercalar(
        filas.filter((fila) => fila.anulada),
        juego,
      ),
    );
    const vivas = filas.filter((fila) => !fila.anulada);
    fildeos.push(...vivas.filter((fila) => fila.tipo === 'fildeo'));
    medias.set(
      media,
      intercalar(
        vivas.filter((fila) => fila.tipo !== 'fildeo'),
        juego,
      ),
    );
  }
  return { medias, anuladas, ...indexarFildeos(fildeos, [...medias.values()].flat()) };
}
