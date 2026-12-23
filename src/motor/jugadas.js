import { ladoDe } from './fusion.js';
import { textoCambio, textoCorredor, textoLanzador, textoTurno } from './narracion.js';
import { RESULTADOS } from './resultados.js';
import { PITCHEO, Tablero, ceros, comoLista, entero } from './tablero.js';

/** Aplica cada tipo de jugada al tablero. Casos raros: blueprint §5, «Reproducción». */
export class Reproduccion extends Tablero {
  /** Mueve a un corredor (o al bateador, desde 0). Devuelve dónde terminó, o null si no quedó. */
  mover(jugada, corredor, desde, hasta) {
    const { bases } = this.e;
    if (hasta === 0) {
      if (desde) bases[desde] = null;
      this.sacarOut(jugada);
      return 0;
    }
    if (hasta === 4) {
      if (desde) bases[desde] = null;
      this.anotar(corredor);
      return 4;
    }
    if (hasta === desde) return desde;
    let destino = hasta;
    if (hasta < desde) destino = desde;
    else while (destino > desde && bases[destino]) destino -= 1;
    if (destino !== hasta) this.avisar(jugada, 'base_ocupada');
    if (destino === 0) return null;
    if (desde) bases[desde] = null;
    bases[destino] = corredor;
    return destino;
  }

  /** Puesto que batea y puesto que sigue. */
  avanzarTurno(jugada, bateador) {
    const { e } = this;
    const orden = e.alineacion[e.mitad];
    if (!orden.length) return this.avisar(jugada, 'fuera_de_alineacion');
    const esperado = e.turno[e.mitad] % orden.length;
    let puesto = esperado;
    if (orden[esperado].jugador_id !== bateador) {
      puesto = orden.findIndex((o) => o.jugador_id === bateador);
      this.avisar(jugada, puesto < 0 ? 'fuera_de_alineacion' : 'fuera_de_orden');
      if (puesto < 0) puesto = esperado;
    }
    e.turno[e.mitad] = (puesto + 1) % orden.length;
  }

  estadisticaDeTurno(datos) {
    const { e } = this;
    const { resultado } = datos;
    const { bases, turno } = RESULTADOS[resultado];
    const b = this.bate(datos.bateador_id);
    const lanzador = e.lanzador[1 - e.mitad];
    const p = lanzador ? this.lanza(lanzador) : ceros(PITCHEO);
    b.G = 1;
    b.PA += 1;
    p.BF += 1;
    if (turno) b.AB += 1;
    if (bases) {
      b.H += 1;
      b[resultado] += 1;
      p.H += 1;
      e.hits[e.mitad] += 1;
      if (resultado === 'HR') p.HR += 1;
    }
    if (['BB', 'HBP', 'K'].includes(resultado)) {
      b[resultado] += 1;
      p[resultado] += 1;
    }
    if (resultado === 'SF' || resultado === 'SH') b[resultado] += 1;
    if (resultado === 'DP') b.GDP += 1;
    if (resultado === 'E') b.ROE += 1;
    b.RBI += entero(datos.impulsadas, 0, 4) ? datos.impulsadas : 0;
  }

  /** Lo que anotó la defensa sobre una jugada: outs, asistencias, error y carreras sucias. */
  estadisticaDeFildeo(jugada, fildeo) {
    const errorDe = fildeo?.datos?.error_de ?? null;
    if (jugada.tipo === 'turno' && jugada.datos.resultado === 'E') {
      this.e.errores[1 - this.e.mitad] += 1;
    } else if (errorDe) {
      this.e.errores[1 - this.e.mitad] += 1;
    }
    if (errorDe) this.fildea(errorDe).E += 1;
    for (const out of comoLista(fildeo?.datos?.outs)) {
      if (out?.saca) this.fildea(out.saca).PO += 1;
      for (const id of comoLista(out?.asisten)) this.fildea(id).A += 1;
    }
    return errorDe;
  }

  turno(jugada, fildeo) {
    const { e } = this;
    const { datos } = jugada;
    if (!datos?.bateador_id || !RESULTADOS[datos.resultado]) {
      return this.ignorar(jugada, 'datos_invalidos');
    }
    const errorDe = this.estadisticaDeFildeo(jugada, fildeo);
    const sucias = comoLista(fildeo?.datos?.sucias);
    this.estadisticaDeTurno(datos);
    this.avanzarTurno(jugada, datos.bateador_id);
    const bateador = {
      jugador_id: datos.bateador_id,
      responsable: e.lanzador[1 - e.mitad],
      sucia: datos.resultado === 'E',
    };
    const destinos = new Map();
    for (const mov of comoLista(datos.movs)) {
      const [desde, hasta] = comoLista(mov);
      if (entero(desde, 0, 3) && entero(hasta, 0, 4) && !destinos.has(desde)) {
        destinos.set(desde, hasta);
      }
    }
    const outs = [];
    const anotan = [];
    for (const desde of [3, 2, 1, 0]) {
      const corredor = desde ? e.bases[desde] : bateador;
      if (!corredor) continue;
      if (sucias.includes(corredor.jugador_id)) corredor.sucia = true;
      if (!destinos.has(desde)) continue;
      const fin = this.mover(jugada, corredor, desde, destinos.get(desde));
      if (fin === 4) anotan.push(corredor.jugador_id);
      if (fin === 0 && desde) outs.push(corredor.jugador_id);
    }
    this.contar(jugada, textoTurno(datos, { outs, anotan, errorDe }, this.nombre));
    this.trasJugada();
  }

  corredor(jugada, fildeo) {
    const { bases } = this.e;
    const { accion, jugador_id: quien, desde } = jugada.datos ?? {};
    if (!['SB', 'ADV', 'CS', 'PO'].includes(accion)) return this.ignorar(jugada, 'datos_invalidos');
    const base = [desde, 1, 2, 3].find((b) => entero(b, 1, 3) && bases[b]?.jugador_id === quien);
    if (!base) return this.ignorar(jugada, 'corredor_no_esta');
    const persona = bases[base];
    this.estadisticaDeFildeo(jugada, fildeo);
    if (comoLista(fildeo?.datos?.sucias).includes(quien)) persona.sucia = true;
    const avanza = accion === 'SB' || accion === 'ADV';
    const fin = this.mover(jugada, persona, base, avanza ? base + 1 : 0);
    if (accion === 'SB' && fin === base + 1) this.bate(quien).SB += 1;
    if (accion === 'CS') this.bate(quien).CS += 1;
    if (fin === base) this.contar(jugada, `${this.nombre(quien)}: se queda en ${base}ª`);
    else this.contar(jugada, textoCorredor(jugada.datos, fin, this.nombre));
    this.trasJugada();
  }

  cambio(jugada) {
    const { puesto, entra, posicion } = jugada.datos ?? {};
    const orden = this.e.alineacion[ladoDe(jugada.equipo_id, this.juego)];
    if (!entra || !entero(puesto, 0, orden.length - 1)) {
      return this.ignorar(jugada, 'datos_invalidos');
    }
    if (orden.some((o, i) => i !== puesto && o.jugador_id === entra)) {
      return this.ignorar(jugada, 'ya_esta_en_alineacion');
    }
    const sale = orden[puesto].jugador_id;
    const nueva = { jugador_id: entra, posicion: posicion ?? orden[puesto].posicion };
    orden[puesto] = nueva;
    this.bate(entra).G = 1;
    this.contar(jugada, textoCambio({ sale, entra, posicion: nueva.posicion }, this.nombre));
  }

  lanzador(jugada) {
    const quien = jugada.datos?.jugador_id;
    if (!quien) return this.ignorar(jugada, 'datos_invalidos');
    this.e.lanzador[ladoDe(jugada.equipo_id, this.juego)] = quien;
    this.lanza(quien).G = 1;
    this.bate(quien).G = 1;
    this.contar(jugada, textoLanzador(jugada.datos, this.nombre));
  }
}
