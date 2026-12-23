import { nombreExterno } from './narracion.js';

const BATEO = 'G PA AB R H 1B 2B 3B HR RBI BB HBP K SB CS SF SH ROE GDP'.split(' ');
export const PITCHEO = 'G BF O H R ER BB HBP K HR'.split(' ');
const FILDEO = 'PO A E'.split(' ');
export const ceros = (claves) => Object.fromEntries(claves.map((clave) => [clave, 0]));
export const comoLista = (valor) => (Array.isArray(valor) ? valor : []);
export const entero = (valor, minimo, maximo) =>
  Number.isInteger(valor) && valor >= minimo && valor <= maximo;

/** Alineación de un rival de fuera: nadie sabe sus nombres. */
function alineacionExterna(modalidad) {
  const cuantos = modalidad === 'rapido' ? 9 : 10;
  return Array.from({ length: cuantos }, (_, i) => ({
    jugador_id: `externo:${i + 1}`,
    posicion: 'BD',
  }));
}

/**
 * Estado del juego en construcción: mitades, outs, carreras y final. Vive solo dentro de una llamada
 * a `reproducir`; las jugadas las aplica `Reproduccion`, en jugadas.js.
 */
export class Tablero {
  constructor({ juego, alineaciones, reglas, nombreDe }) {
    this.juego = juego;
    this.reglas = reglas;
    this.nombre = (id) => nombreExterno(id) ?? nombreDe(id);
    const fila = (lado) => alineaciones.find((a) => a.lado === lado);
    const externo = juego.local_id == null;
    this.e = {
      media: 0,
      entrada: 1,
      mitad: 0,
      outs: 0,
      bases: [null, null, null, null],
      turno: [0, 0],
      alineacion: [0, 1].map((lado) =>
        lado === 1 && externo
          ? alineacionExterna(reglas.modalidad)
          : comoLista(fila(lado)?.orden).map(({ jugador_id, posicion }) => ({
              jugador_id,
              posicion,
            })),
      ),
      lanzador: [
        fila(0)?.lanzador_inicial ?? null,
        externo ? 'externo:P' : (fila(1)?.lanzador_inicial ?? null),
      ],
      linea: [[], []],
      carreras: [0, 0],
      hits: [0, 0],
      errores: [0, 0],
      dejados: [0, 0],
      bateo: {},
      pitcheo: {},
      fildeo: {},
      relato: [],
      anuladas: [],
      incompletas: [],
      ignoradas: [],
      avisos: [],
      terminado: false,
      motivo: null,
    };
    for (const { jugador_id } of this.e.alineacion.flat()) this.bate(jugador_id).G = 1;
    for (const id of this.e.lanzador) if (id) this.lanza(id).G = 1;
    this.cerrada = false;
  }

  bate(id) {
    return (this.e.bateo[id] ??= ceros(BATEO));
  }
  lanza(id) {
    return (this.e.pitcheo[id] ??= ceros(PITCHEO));
  }
  fildea(id) {
    return (this.e.fildeo[id] ??= ceros(FILDEO));
  }
  ignorar(jugada, motivo) {
    this.e.ignoradas.push({ jugada_id: jugada.id, motivo });
  }
  avisar(jugada, codigo) {
    const repetido = this.e.avisos.some((a) => a.jugada_id === jugada.id && a.codigo === codigo);
    if (!repetido) this.e.avisos.push({ jugada_id: jugada.id, codigo });
  }
  contar(jugada, texto) {
    this.e.relato.push({ jugada_id: jugada.id, media: jugada.media, texto });
  }

  abrir(media) {
    const { e } = this;
    e.media = media;
    e.mitad = media % 2;
    e.entrada = Math.floor(media / 2) + 1;
    e.outs = 0;
    e.bases = [null, null, null, null];
    e.linea[e.mitad][e.entrada - 1] ??= 0;
    this.cerrada = false;
  }

  terminar(motivo) {
    this.e.terminado = true;
    this.e.motivo = motivo;
  }

  hayNocaut(ventaja) {
    return comoLista(this.reglas.nocaut).some(
      (n) =>
        n?.carreras > 0 && n.entrada > 0 && this.e.entrada >= n.entrada && ventaja >= n.carreras,
    );
  }

  /** Reglas de final del motor viejo. Con mitades incompletas atrás no se decide nada. */
  revisarFinal() {
    const { e } = this;
    if (e.incompletas.length) return;
    const ventaja = e.carreras[1] - e.carreras[0];
    const ultima = e.entrada >= this.reglas.entradas;
    if (!this.cerrada) {
      if (e.mitad === 0 || ventaja <= 0) return;
      if (ultima) this.terminar('dejado_en_terreno');
      else if (this.hayNocaut(ventaja)) this.terminar('nocaut');
      return;
    }
    const decidido = e.mitad === 0 ? ventaja > 0 : ventaja !== 0;
    if (!decidido) return;
    if (ultima) this.terminar('regular');
    else if (this.hayNocaut(Math.abs(ventaja))) this.terminar('nocaut');
  }

  cerrarMitad() {
    const { e } = this;
    e.dejados[e.mitad] += e.bases.filter(Boolean).length;
    e.bases = [null, null, null, null];
    this.cerrada = true;
  }

  trasJugada() {
    if (this.e.outs >= 3) this.cerrarMitad();
    this.revisarFinal();
  }

  sacarOut(jugada) {
    const { e } = this;
    if (e.outs >= 3) return this.avisar(jugada, 'outs_de_mas');
    e.outs += 1;
    const lanzador = e.lanzador[1 - e.mitad];
    if (lanzador) this.lanza(lanzador).O += 1;
  }

  anotar(corredor) {
    const { e } = this;
    e.carreras[e.mitad] += 1;
    e.linea[e.mitad][e.entrada - 1] += 1;
    this.bate(corredor.jugador_id).R += 1;
    if (!corredor.responsable) return;
    const p = this.lanza(corredor.responsable);
    p.R += 1;
    if (!corredor.sucia) p.ER += 1;
  }
}
