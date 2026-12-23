import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ARCHIVO = new URL('../../referencia/anotador-de-softball.html', import.meta.url);

/** Saca del anotador viejo su motor, tal cual, sin la interfaz. */
function cargar() {
  const html = readFileSync(ARCHIVO, 'utf8');
  const inicio = html.indexOf('(function(){');
  const fin = html.lastIndexOf('/*', html.indexOf('Estado de la interfaz'));
  const entrega =
    'return {replay,defaultMoves,defaultRbi,validateMoves,derive,deriveP,seed,RES,' +
    'conNombres(d){db=d;rebuildPM()}};})()';
  const guardado = new Map();
  return vm.runInNewContext(html.slice(inicio, fin) + entrega, {
    localStorage: {
      getItem: (clave) => guardado.get(clave) ?? null,
      setItem: (clave, valor) => guardado.set(clave, valor),
    },
  });
}

export const viejo = cargar();

/** Los dos motores, por JSON: quita prototipos de otro contexto y vuelve listas los `Set`. */
export const plano = (valor) =>
  JSON.parse(JSON.stringify(valor, (_, v) => (typeof v?.has === 'function' ? [...v].sort() : v)));
