const FOTO = 160;
const LOGO = 128;

const noEsFoto = () =>
  Object.assign(new Error('no es imagen'), { aviso: 'Ese archivo no es una foto.' });

async function leer(archivo) {
  if (!archivo?.type.startsWith('image/')) throw noEsFoto();
  try {
    return await createImageBitmap(archivo);
  } catch {
    throw noEsFoto();
  }
}

/** Dibuja el recorte `[x, y, ancho, alto]` en un lienzo y lo entrega como archivo. */
async function pasar(imagen, [x, y, ancho, alto], [salidaAncho, salidaAlto], tipo) {
  const lienzo = document.createElement('canvas');
  lienzo.width = salidaAncho;
  lienzo.height = salidaAlto;
  const dibujo = lienzo.getContext('2d');
  if (tipo === 'image/jpeg') {
    // JPEG no tiene transparencia: sin fondo saldría negro.
    dibujo.fillStyle = '#ffffff';
    dibujo.fillRect(0, 0, salidaAncho, salidaAlto);
  }
  dibujo.drawImage(imagen, x, y, ancho, alto, 0, 0, salidaAncho, salidaAlto);
  imagen.close();
  const blob = await new Promise((listo) => lienzo.toBlob(listo, tipo, 0.8));
  if (!blob) throw noEsFoto();
  return blob;
}

/** Cuadro central de 160 px en JPEG. */
export async function prepararFoto(archivo) {
  const imagen = await leer(archivo);
  const lado = Math.min(imagen.width, imagen.height);
  const recorte = [(imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado];
  return pasar(imagen, recorte, [FOTO, FOTO], 'image/jpeg');
}

/** El logo entero, de 128 px como máximo, en PNG para conservar la transparencia. */
export async function prepararLogo(archivo) {
  const imagen = await leer(archivo);
  const escala = Math.min(1, LOGO / Math.max(imagen.width, imagen.height));
  const medida = [imagen.width, imagen.height].map((n) => Math.max(1, Math.round(n * escala)));
  return pasar(imagen, [0, 0, imagen.width, imagen.height], medida, 'image/png');
}

/** Cada foto usa un nombre nuevo: así nadie ve una vieja guardada por el navegador. */
export const rutaNueva = (ligaId, equipoId, ext) =>
  `${ligaId}/${equipoId}/${crypto.randomUUID()}.${ext}`;
