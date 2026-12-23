import { CODIGOS } from '../datos/contrato.js';
import { nombreMedia, textoAnulada } from '../motor/narracion.js';
import { horaYCancha } from '../nucleo/calendario.js';
import { el } from '../nucleo/dom.js';

const SEGUNDO_TOQUE_MS = 4000;
let serie = 0;

/**
 * Texto de un error para la gente. Solo las jugadas esperan en la cola: lo demás no se guardó, y
 * decir «se enviará» sería mentira.
 */
export function mensajeDe(error) {
  if (error.aviso) return error.aviso;
  if (!error.codigo) console.error(error);
  if (error.codigo === 'sin_senal') return 'Sin señal. Intenta otra vez cuando vuelva.';
  return CODIGOS[error.codigo] ?? CODIGOS.desconocido;
}

/** Cambia lo de adentro sin perder el foco: lo devuelve al control que tenga el mismo `id`. */
export function repintar(nodo, hijos) {
  const id = nodo.contains(document.activeElement) ? document.activeElement.id : '';
  nodo.replaceChildren(...hijos.filter(Boolean));
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}

/**
 * Botón que no repite lo que hace mientras termina. No usa `disabled` para eso: quien va con teclado
 * perdería el foco.
 */
export function boton(texto, alTocar, clase = '', atributos = {}) {
  let ocupado = false;
  const onclick = async () => {
    if (ocupado) return;
    ocupado = true;
    try {
      await alTocar();
    } finally {
      ocupado = false;
    }
  };
  const base = { class: `btn ${clase}`.trim(), type: 'button', text: texto, onclick };
  return el('button', { ...base, ...atributos });
}

/** Pide un segundo toque en 4 segundos. `pregunta` puede decir qué se pierde. */
export function botonSeguro(texto, alTocar, { clase = 'danger', pregunta, ...atributos } = {}) {
  let reloj = null;
  const soltar = () => {
    clearTimeout(reloj);
    reloj = null;
    nodo.textContent = texto;
  };
  const nodo = boton(
    texto,
    async () => {
      if (reloj) {
        soltar();
        await alTocar();
        return;
      }
      nodo.textContent = pregunta?.() ?? '¿Seguro? Toca otra vez';
      reloj = setTimeout(soltar, SEGUNDO_TOQUE_MS);
    },
    clase,
    atributos,
  );
  return nodo;
}

/** Une la etiqueta con su control. */
export function campo(etiqueta, control) {
  control.id ||= `campo-${++serie}`;
  return el('div', { class: 'field' }, [el('label', { for: control.id, text: etiqueta }), control]);
}

export const entrada = (atributos) =>
  el('input', { type: 'text', autocomplete: 'off', ...atributos });

export function casilla(texto, marcada, atributos = {}) {
  const control = el('input', { type: 'checkbox', checked: marcada, ...atributos });
  return { control, nodo: el('label', { class: 'cell' }, [control, ` ${texto}`]) };
}

/** @param {[string, string][]} opciones pares de valor y texto */
export function selector(opciones, elegido, atributos = {}) {
  return el(
    'select',
    atributos,
    opciones.map(([valor, texto]) =>
      el('option', { value: valor, text: texto, selected: valor === elegido }),
    ),
  );
}

/** Región de avisos: existe vacía desde el principio para que el lector de pantalla la anuncie. */
export function aviso(tipo = 'error') {
  const esError = tipo === 'error';
  const nodo = el('p', { class: esError ? 'err' : 'note', role: esError ? 'alert' : 'status' });
  nodo.hidden = true;
  return {
    nodo,
    decir(texto) {
      nodo.hidden = !texto;
      nodo.textContent = texto ?? '';
    },
  };
}

/** Formulario con su aviso y su botón. Lo que falle en `alEnviar` se dice ahí mismo. */
export function formulario({ hijos, texto, alEnviar, clase = '', extras = [] }) {
  const { nodo: error, decir } = aviso();
  const enviar = el('button', { class: `btn ${clase}`.trim(), type: 'submit', text: texto });
  const onsubmit = async (evento) => {
    evento.preventDefault();
    if (enviar.disabled) return;
    enviar.disabled = true;
    decir('');
    try {
      await alEnviar();
    } catch (fallo) {
      decir(mensajeDe(fallo));
    } finally {
      enviar.disabled = false;
    }
  };
  return el('form', { class: 'list', onsubmit }, [
    ...hijos,
    error,
    el('div', { class: 'row' }, [enviar, ...extras]),
  ]);
}

/** Corta un formulario con un texto propio, sin culpar a la base. */
export function reclamar(texto) {
  throw Object.assign(new Error(texto), { aviso: texto });
}

/** Hoja que sale de abajo. Al cerrarse devuelve el foco a donde estaba. */
export function hoja(titulo, hijos, { alCerrar } = {}) {
  const antes = document.activeElement;
  const id = `hoja-${++serie}`;
  const nodo = el('dialog', { class: 'hoja', 'aria-labelledby': id }, [
    el('h2', { id, text: titulo }),
    ...hijos,
    el('div', { class: 'row pie' }, [boton('Cerrar', () => nodo.close(), 'ghost')]),
  ]);
  nodo.addEventListener('close', () => {
    nodo.remove();
    alCerrar?.();
    // Un repintado pudo cambiar el botón que la abrió por otro igual.
    const destino = antes?.isConnected ? antes : antes?.id && document.getElementById(antes.id);
    (destino || document.getElementById('principal')).focus();
  });
  document.body.append(nodo);
  nodo.showModal();
  return { nodo, cerrar: () => nodo.close() };
}

/**
 * Pide datos y pinta: cargando, vacío, o error con «Reintentar».
 * @param {{cargar: () => Promise<any>, pintar: (valor: any) => (Node|null)[], vacio?: string,
 *   cargando?: string}} o
 */
export function lista({ cargar, pintar, vacio = '', cargando = 'Cargando…' }) {
  const nodo = el('div', { class: 'list' });
  let vuelta = 0;
  async function refrescar() {
    const turno = ++vuelta;
    if (!nodo.childElementCount) nodo.append(el('p', { class: 'note', text: cargando }));
    let hijos;
    try {
      const valor = await cargar();
      hijos = Array.isArray(valor) && !valor.length ? [] : pintar(valor);
      if (!hijos.length && vacio) hijos = [el('p', { class: 'empty', text: vacio })];
    } catch (error) {
      const { nodo: texto, decir } = aviso();
      decir(mensajeDe(error));
      hijos = [texto, boton('Reintentar', refrescar, 'ghost')];
    }
    if (turno === vuelta) repintar(nodo, hijos);
  }
  refrescar();
  return { nodo, refrescar };
}

const iniciales = (nombre) => {
  const partes = String(nombre || '?')
    .trim()
    .split(/\s+/);
  const ultima = partes.length > 1 ? partes.at(-1)[0] : '';
  return `${partes[0][0]}${ultima}`.toUpperCase();
};

/** Foto o iniciales. `traer` da la dirección de la imagen; si falla se quedan las iniciales. */
export function avatar(nombre, { traer, logo = false, medida = 36 } = {}) {
  const forma = logo ? 'av logo' : 'av';
  const nodo = el('span', { class: `${forma} ph`, 'aria-hidden': 'true', text: iniciales(nombre) });
  const ajustar = (n) => {
    n.style.width = `${medida}px`;
    n.style.height = `${medida}px`;
    n.style.fontSize = `${Math.round(medida * 0.38)}px`;
  };
  ajustar(nodo);
  traer?.()
    .then((src) => {
      const foto = el('img', { class: forma, src, alt: '' });
      ajustar(foto);
      foto.addEventListener('load', () => nodo.replaceWith(foto));
    })
    .catch((error) => {
      if (!error.codigo) console.error(error);
    });
  return nodo;
}

export const etiquetaVivo = () => el('span', { class: 'tag live', text: 'EN VIVO' });

/** Nombre de cada lado de un juego: 0 visitante, 1 local. */
export function nombresDe(equipos) {
  const nombres = new Map(equipos.map((e) => [e.id, e.nombre]));
  return (juego, lado) => {
    if (lado && !juego.local_id) return juego.rival_externo;
    return nombres.get(lado ? juego.local_id : juego.visitante_id) ?? 'Equipo';
  };
}

/** @param {{juego: object, nombreDe: Function, marcador?: [number, number]|null, detalle?: string}} o */
export function tarjetaJuego({ juego, nombreDe, marcador = null, detalle }) {
  const jornada = juego.jornada ? `Jornada ${juego.jornada} · ` : '';
  const final = juego.estado === 'final' ? el('span', { class: 'tag', text: 'FINAL' }) : null;
  return el('a', { class: 'card game', href: `#/juego/${juego.id}` }, [
    el('span', {}, [
      el('strong', { text: `${nombreDe(juego, 0)} en ${nombreDe(juego, 1)}` }),
      el('div', { class: 'mini', text: detalle ?? `${jornada}${horaYCancha(juego)}` }),
    ]),
    el('span', { class: 'score' }, [
      juego.estado === 'en_vivo' ? etiquetaVivo() : final,
      marcador ? marcador.join(' – ') : null,
    ]),
  ]);
}

const sinNombres = () => 'Jugador';

function textoDeOp(op, nombre) {
  if (op.op === 'cambiar') {
    if (op.cambios.anulada) return 'Anular una jugada';
    return 'Corregir una jugada';
  }
  return `${nombreMedia(op.fila.media)} · ${textoAnulada(op.fila, nombre)}`;
}

/**
 * «No se pudo guardar»: lo que la base rechazó, con su motivo.
 * @param {{sinc: object, nombre?: (id: string) => string}} o
 */
export function listaRechazadas({ sinc, nombre = sinNombres }) {
  const { rechazadas } = sinc.estado();
  return el('section', { class: 'card list rechazadas', 'aria-label': 'No se pudo guardar' }, [
    el('h2', { text: 'No se pudo guardar' }),
    ...rechazadas.map(({ clave, op, codigo }) =>
      el('div', { class: 'list', 'data-clave': String(clave) }, [
        el('div', { text: textoDeOp(op, nombre) }),
        el('div', { class: 'note', text: CODIGOS[codigo] ?? CODIGOS.desconocido }),
        el('div', { class: 'row' }, [
          boton('Reintentar', () => sinc.reintentar(clave)),
          botonSeguro('Descartar', () => sinc.descartar(clave)),
        ]),
      ]),
    ),
  ]);
}
