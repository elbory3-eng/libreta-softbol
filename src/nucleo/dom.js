/**
 * Crea un elemento. `text` va por textContent; `onclick` y parecidos agregan el evento.
 * Los aria con valor falso se pasan como texto: { 'aria-pressed': 'false' }.
 * @param {string} etiqueta
 * @param {Record<string, unknown>} [atributos]
 * @param {(Node|string|null|undefined)[]} [hijos]
 */
export function el(etiqueta, atributos = {}, hijos = []) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor == null || valor === false) continue;
    if (nombre === 'text') nodo.textContent = String(valor);
    else if (nombre.startsWith('on')) nodo.addEventListener(nombre.slice(2), valor);
    else nodo.setAttribute(nombre, valor === true ? '' : String(valor));
  }
  nodo.append(...hijos.filter((hijo) => hijo != null));
  return nodo;
}
