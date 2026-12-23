/** Lo mínimo del navegador que piden los backends cuando corren en Node. */

export function almacenFalso() {
  const valores = new Map();
  return {
    getItem: (clave) => valores.get(clave) ?? null,
    setItem: (clave, valor) => void valores.set(clave, String(valor)),
    removeItem: (clave) => void valores.delete(clave),
  };
}

export function canalFalso() {
  const oyentes = new Set();
  return {
    addEventListener: (_, fn) => oyentes.add(fn),
    removeEventListener: (_, fn) => oyentes.delete(fn),
    postMessage: (data) => oyentes.forEach((fn) => fn({ data })),
  };
}
