const CLAVE = 'libreta:tema';
const telefonoClaro = globalThis.matchMedia?.('(prefers-color-scheme: light)');

/** `dark` es el de la marca; `light` se lee mejor al sol; `auto` sigue al teléfono. */
export const temaElegido = () => localStorage.getItem(CLAVE) || 'dark';

export function aplicarTema(tema = temaElegido()) {
  const delTelefono = telefonoClaro?.matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = tema === 'auto' ? delTelefono : tema;
}

export function elegirTema(tema) {
  localStorage.setItem(CLAVE, tema);
  aplicarTema(tema);
}

telefonoClaro?.addEventListener('change', () => aplicarTema());
