import { mediaDeTrabajo, nuevaJugada } from '../motor/construir.js';
import { esOfensiva } from '../motor/fusion.js';
import { reproducir } from '../motor/juego.js';
import { nombreExterno } from '../motor/narracion.js';
import { antesDe } from '../motor/situacion.js';
import { abrirJuego } from '../sinc/en-vivo.js';

/** Equipo que escribe las jugadas de un lado; las del rival de fuera las escribe el visitante. */
export const equipoDe = (juego, lado) =>
  lado === 0 || !juego.local_id ? juego.visitante_id : juego.local_id;

/** Lados que esta persona puede anotar. */
export function ladosDe({ usuario_id, miembro }, juego, anotadores) {
  const puede = (equipoId) =>
    miembro.rol === 'admin' ||
    miembro.equipo_id === equipoId ||
    anotadores.some((a) => a.equipo_id === equipoId && a.usuario_id === usuario_id);
  return [0, 1].filter((lado) => puede(equipoDe(juego, lado)));
}

const masReciente = (a, b) => {
  if (a.media !== b.media) return a.media > b.media ? a : b;
  if (a.equipo_id === b.equipo_id) return Number(a.pos) > Number(b.pos) ? a : b;
  // Sin `creada` todavía está en la cola: es la más nueva.
  return (a.creada ?? '~') > (b.creada ?? '~') ? a : b;
};

/**
 * El juego abierto, visto por quien lo anota. Los toques pasan de uno en uno: cada jugada se arma
 * con el estado que dejó la anterior, así tocar rápido no pierde ni repite nada.
 *
 * @param {{ctx: object, juegoId: string, alCambiar: (t: object) => void}} o
 */
export function crearMesa({ ctx, juegoId, alCambiar }) {
  const nombres = new Map();
  let vista = null;
  let equipos = [];
  let jugadores = [];
  let actual = null;
  let adelantada = null;
  let fila = Promise.resolve();
  let pidiendoNombres = null;
  let ultimoPedido = 0;
  /** Último cambio de cada jugada: id → quién. */
  let cambiadas = new Map();
  let huellas = null;
  let pedidoCambios = 0;

  const nombreDe = (id) => {
    const deFuera = nombreExterno(id);
    if (deFuera) return deFuera;
    if (!nombres.has(id)) pedirNombres();
    return nombres.get(id) ?? 'Jugador';
  };

  const partes = () => ({
    juego: vista.juego,
    alineaciones: vista.alineaciones,
    jugadas: vista.jugadas,
    reglas: ctx.perfil.liga,
    nombreDe,
  });

  function calcular() {
    const { juego, anotadores, error } = vista;
    if (!juego) return { juego, error };
    const comun = partes();
    const estado = reproducir(comun);
    const lados = ladosDe(ctx.perfil, juego, anotadores);
    let media = null;
    if (juego.estado === 'en_vivo') {
      const mias = lados.map((lado) => mediaDeTrabajo(estado, lado)).filter((m) => m !== null);
      if (adelantada !== null && (estado.terminado || estado.media >= adelantada))
        adelantada = null;
      media = mias.length ? Math.min(...mias) : adelantada;
    }
    return {
      ...vista,
      estado,
      lados,
      media,
      /** El juego visto desde la mitad que se anota; nada de lo posterior estorba. */
      trabajo: media === null ? null : reproducir({ ...comun, hasta: media }),
      reglas: juego.reglas ?? ctx.perfil.liga,
      equipos,
      jugadores,
      cambiadas,
    };
  }

  function emitir() {
    if (!vista) return;
    actual = calcular();
    alCambiar(actual);
  }

  /** Los nombres se piden al abrir y otra vez si aparece alguien nuevo, a lo más cada 10 s. */
  function pedirNombres() {
    if (pidiendoNombres || Date.now() - ultimoPedido < 10000) return;
    ultimoPedido = Date.now();
    const filtro = { liga_id: ctx.perfil.liga.id };
    pidiendoNombres = Promise.all([
      ctx.datos.listar('equipos', filtro),
      ctx.datos.listar('jugadores', filtro),
      ctx.datos.listar('perfiles'),
    ])
      .then(([losEquipos, losJugadores, perfiles]) => {
        equipos = losEquipos;
        jugadores = losJugadores;
        for (const persona of [...perfiles, ...jugadores]) nombres.set(persona.id, persona.nombre);
        emitir();
      })
      .catch((error) => {
        if (!error.codigo) console.error(error);
      })
      .finally(() => {
        pidiendoNombres = null;
      });
  }

  /** Se pregunta quién cambió algo solo si una jugada que ya se veía dejó de ser igual. */
  function pedirCambios() {
    // Lo que sigue en la cola aún no tiene historial: al salir de ella se pregunta otra vez.
    const enCola = new Set(ctx.sinc.entradas().map((e) => e.id));
    const nuevas = new Map(
      vista.jugadas.map((j) => [
        j.id,
        JSON.stringify([j.datos, Boolean(j.anulada), j.local, enCola.has(j.id)]),
      ]),
    );
    const distinta = [...nuevas].some(
      ([id, valor]) => huellas?.has(id) && huellas.get(id) !== valor,
    );
    const toca = distinta || (!huellas && nuevas.size);
    huellas = nuevas;
    if (!toca) return;
    pedidoCambios += 1;
    const este = pedidoCambios;
    ctx.datos
      .listar('jugadas_historial', { juego_id: juegoId }, ['cuando'])
      .then((filas) => {
        if (este !== pedidoCambios) return;
        cambiadas = new Map(filas.map((fila) => [fila.jugada_id, fila.por]));
        emitir();
      })
      .catch((error) => {
        if (!error.codigo) console.error(error);
      });
  }

  function enFila(fn) {
    const paso = fila.then(fn);
    fila = paso.catch(() => undefined);
    return paso;
  }

  const guardar = (media, equipo_id, { tipo, datos }) => {
    const base = { juego_id: juegoId, equipo_id, media, tipo, datos };
    return ctx.sinc.agregar({ op: 'insertar', fila: nuevaJugada(base, vista.jugadas) });
  };

  const cambiar = (id, cambios) =>
    ctx.sinc.agregar({ op: 'cambiar', id, juego_id: juegoId, cambios });

  function miUltima() {
    if (actual?.juego?.estado !== 'en_vivo') return null;
    const mios = actual.lados.map((lado) => equipoDe(actual.juego, lado));
    const vivas = actual.jugadas.filter((j) => !j.anulada && mios.includes(j.equipo_id));
    return vivas.length ? vivas.reduce(masReciente) : null;
  }

  pedirNombres();
  const abierto = abrirJuego({
    datos: ctx.datos,
    sinc: ctx.sinc,
    juegoId,
    alCambiar(nueva) {
      vista = nueva;
      emitir();
      pedirCambios();
    },
  });

  return {
    actual: () => actual,
    nombreDe,
    /**
     * Anota en mi mitad. `armar(t)` recibe el estado del momento y devuelve `{tipo, datos}`, o nada
     * si ya no corresponde.
     */
    anotar: (armar) =>
      enFila(async () => {
        if (actual.media === null) return;
        const lista = armar(actual);
        if (!lista) return;
        const { juego, media } = actual;
        await guardar(media, equipoDe(juego, media % 2), lista);
      }),
    /** Guarda algo de un equipo en la mitad que se diga, por ejemplo la defensa. */
    anotarEn: (media, equipoId, lista) => enFila(() => guardar(media, equipoId, lista)),
    insertar: (nueva) => enFila(() => ctx.sinc.agregar({ op: 'insertar', fila: nueva })),
    cambiar: (id, cambios) => enFila(() => cambiar(id, cambios)),
    miUltima,
    /** El juego como estaba justo antes de esa jugada. */
    antesDe: (jugada) => antesDe(partes(), jugada),
    deshacer: () =>
      enFila(async () => {
        const ultima = miUltima();
        if (ultima) await cambiar(ultima.id, { anulada: true });
      }),
    /** `pos` de la última jugada al bate de esa mitad que se ve ahora. */
    ultimaPos(media) {
      const { jugadas, juego } = actual;
      const deEsa = jugadas.filter((j) => j.media === media && !j.anulada && esOfensiva(j, juego));
      return Math.max(0, ...deEsa.map((j) => Number(j.pos)));
    },
    adelantar() {
      adelantada = actual.estado.media + 1;
      emitir();
    },
    refrescar: abierto.refrescar,
    cerrar: abierto.cerrar,
  };
}
