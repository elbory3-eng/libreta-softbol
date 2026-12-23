import { esOfensiva, ordenar } from './fusion.js';
import { Reproduccion } from './jugadas.js';
import { TEXTO_FIN, textoAnulada } from './narracion.js';

function aplicar(r, fila, fildeos) {
  if (r.e.terminado) return r.ignorar(fila, 'juego_terminado');
  if (fila.tipo === 'cambio') return r.cambio(fila);
  if (fila.tipo === 'lanzador') return r.lanzador(fila);
  if (fila.tipo === 'fin_media') {
    if (r.cerrada) return undefined;
    r.contar(fila, TEXTO_FIN);
    r.cerrarMitad();
    return r.revisarFinal();
  }
  if (r.cerrada) return r.ignorar(fila, 'media_cerrada');
  const fildeo = fildeos.get(fila.id);
  return fila.tipo === 'turno' ? r.turno(fila, fildeo) : r.corredor(fila, fildeo);
}

/**
 * Reconstruye el juego a partir de sus jugadas. Pura: no cambia la entrada ni falla por jugadas
 * raras, que quedan en `ignoradas` o en `avisos`. La forma del estado está en el blueprint §5.
 *
 * @param {{juego: object, alineaciones: object[], jugadas: object[], reglas?: object,
 *   hasta?: number|null, nombreDe?: (id: string) => string}} entrada `reglas` son las de la liga: valen
 *   mientras el juego no tenga las suyas. Con `hasta`, el juego se ve como si esa fuera la mitad
 *   que se está jugando.
 */
export function reproducir({
  juego,
  alineaciones,
  jugadas,
  reglas,
  hasta = null,
  nombreDe = (id) => id,
}) {
  const visibles = hasta == null ? jugadas : jugadas.filter((fila) => fila.media <= hasta);
  const { medias, fildeos, anuladas, ignoradas } = ordenar(visibles, juego);
  const r = new Reproduccion({ juego, alineaciones, reglas: juego.reglas ?? reglas, nombreDe });
  const { e } = r;
  e.ignoradas.push(...ignoradas);

  const conOfensiva = [...medias].filter(([, filas]) => filas.some((f) => esOfensiva(f, juego)));
  const actual = Math.max(0, hasta ?? 0, ...conOfensiva.map(([media]) => media));
  for (let media = 0; media <= Math.max(actual, ...medias.keys()); media += 1) {
    const sigue = media <= actual || (media === actual + 1 && r.cerrada);
    if (sigue && !e.terminado) r.abrir(media);
    for (const fila of medias.get(media) ?? []) aplicar(r, fila, fildeos);
    if (media < actual && !r.cerrada && !e.terminado) e.incompletas.push(media);
  }
  if (r.cerrada && !e.terminado) r.abrir(e.media + 1);

  const sinContar = new Set(e.ignoradas.map((i) => i.jugada_id));
  for (const [jugadaId, fildeo] of fildeos) {
    if (sinContar.has(jugadaId)) r.ignorar(fildeo, 'fildeo_de_ignorada');
  }
  e.anuladas = anuladas.map((fila) => ({
    jugada_id: fila.id,
    media: fila.media,
    texto: textoAnulada(fila, r.nombre),
  }));
  if (juego.estado === 'final' && !e.terminado) r.terminar('cerrado');
  return e;
}

/** Carreras que valen, `[visitante, local]`: las oficiales si el administrador las fijó. */
export function marcador(juego, estado) {
  if (juego.oficial_visitante != null && juego.oficial_local != null) {
    return [juego.oficial_visitante, juego.oficial_local];
  }
  return [...estado.carreras];
}
