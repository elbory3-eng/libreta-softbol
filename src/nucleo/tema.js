const CLAVE = 'libreta:tema';

/** `''` sigue al teléfono; `light` o `dark` lo fijan. */
export const temaElegido = () => localStorage.getItem(CLAVE) ?? '';

export function aplicarTema(tema = temaElegido()) {
  if (tema) document.documentElement.dataset.theme = tema;
  else delete document.documentElement.dataset.theme;
}

export function elegirTema(tema) {
  if (tema) localStorage.setItem(CLAVE, tema);
  else localStorage.removeItem(CLAVE);
  aplicarTema(tema);
}
