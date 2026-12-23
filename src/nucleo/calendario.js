const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dos = (n) => String(n).padStart(2, '0');

const comoTexto = (fecha) =>
  `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;

/** Hoy según el reloj del aparato, no el de Londres. */
export const hoyLocal = (ahora = new Date()) => comoTexto(ahora);

/** `2026-12-23` → `miércoles 23/12/2026`. */
export function fechaBonita(fecha) {
  const [ano, mes, dia] = fecha.split('-');
  return `${DIAS[new Date(+ano, +mes - 1, +dia).getDay()]} ${dia}/${mes}/${ano}`;
}

/** Postgres manda la hora con segundos. */
export const horaCorta = (hora) => (hora ?? '').slice(0, 5);

/** «10:00 · Cancha 1», o lo que haya. */
export const horaYCancha = ({ hora, cancha }) =>
  [horaCorta(hora) || 'Hora por definir', cancha].filter(Boolean).join(' · ');

/** Rondas de `[visitante, local]`; con equipos impares, uno descansa en cada una. */
export function todosContraTodos(ids, dobleVuelta = false) {
  const mesa = [...ids];
  if (mesa.length % 2) mesa.push(null);
  const cuantos = mesa.length;
  const rondas = [];
  for (let ronda = 0; ronda < cuantos - 1; ronda += 1) {
    const juegos = [];
    for (let i = 0; i < cuantos / 2; i += 1) {
      const [a, b] = [mesa[i], mesa[cuantos - 1 - i]];
      if (a && b) juegos.push(ronda % 2 ? [b, a] : [a, b]);
    }
    rondas.push(juegos);
    mesa.splice(1, 0, mesa.pop());
  }
  if (!dobleVuelta) return rondas;
  return [...rondas, ...rondas.map((juegos) => juegos.map(([a, b]) => [b, a]))];
}

function sumarMinutos(hora, minutos) {
  const [h, m] = hora.split(':').map(Number);
  const total = (h * 60 + m + minutos) % 1440;
  return `${dos(Math.floor(total / 60))}:${dos(total % 60)}`;
}

/**
 * Pone fecha y hora a cada ronda: una por día de juego, y sus partidos seguidos.
 * @param {[string, string][][]} rondas
 * @param {{inicio: string, dias: number[], hora: string, minutos: number, cancha: string}} o
 *   `dias` va de 0 (domingo) a 6 (sábado)
 */
export function armarFechas(rondas, { inicio, dias, hora, minutos, cancha }) {
  if (!dias.length) return [];
  const [ano, mes, dia] = inicio.split('-').map(Number);
  const fecha = new Date(ano, mes - 1, dia);
  const avanzar = () => fecha.setDate(fecha.getDate() + 1);
  return rondas.flatMap((juegos, ronda) => {
    while (!dias.includes(fecha.getDay())) avanzar();
    const listos = juegos.map(([visitante_id, local_id], i) => ({
      jornada: ronda + 1,
      fecha: comoTexto(fecha),
      hora: hora ? sumarMinutos(hora, i * minutos) : null,
      cancha,
      visitante_id,
      local_id,
    }));
    avanzar();
    return listos;
  });
}

const comparar = (a, b) =>
  a.fecha.localeCompare(b.fecha) ||
  (a.hora ?? '99').localeCompare(b.hora ?? '99') ||
  (a.jornada ?? 0) - (b.jornada ?? 0);

/** Juegos en orden y juntos por día: `[{fecha, juegos}]`. */
export function porFecha(juegos) {
  const dias = new Map();
  for (const juego of [...juegos].sort(comparar)) {
    if (!dias.has(juego.fecha)) dias.set(juego.fecha, []);
    dias.get(juego.fecha).push(juego);
  }
  return [...dias].map(([fecha, lista]) => ({ fecha, juegos: lista }));
}
