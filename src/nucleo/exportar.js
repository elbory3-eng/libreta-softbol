import { fechaBonita, horaYCancha, porFecha } from './calendario.js';

/** Calendario en imagen y en PDF, con el mismo dibujo que hacía la Libreta anterior. */

const LETRA = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const PAGINA = [1240, 1754];
const TINTA = '#111827';
const GRIS = '#6b7280';

const comoBlob = (lienzo, tipo, calidad) =>
  new Promise((listo, falla) => {
    const recibir = (blob) => (blob ? listo(blob) : falla(new Error('No se pudo exportar')));
    lienzo.toBlob(recibir, tipo, calidad);
  });

/** Reparte los renglones en páginas de `alto`; sin `alto`, todo va en una. */
function repartir(juegos, { alto, margen, cabeza, altoDia, altoJuego }) {
  const paginas = [];
  let y = 0;
  const nueva = () => {
    y = margen + (paginas.length ? 0 : cabeza);
    paginas.push([]);
  };
  nueva();
  const poner = (renglon, mide, necesita) => {
    if (alto && y + necesita > alto - margen) nueva();
    paginas.at(-1).push({ ...renglon, y });
    y += mide;
  };
  for (const dia of porFecha(juegos)) {
    poner({ dia: fechaBonita(dia.fecha) }, altoDia, altoDia + altoJuego);
    for (const juego of dia.juegos) poner({ juego }, altoJuego, altoJuego);
  }
  return { paginas, altoTotal: alto ?? Math.ceil(y + margen) };
}

/**
 * @param {{titulo: string, juegos: object[], nombreDe: (juego: object, lado: 0|1) => string}} o
 */
function dibujar({ titulo, juegos, nombreDe }, ancho, alto) {
  const letra = Math.round(ancho / 34);
  const margen = Math.round(ancho * 0.07);
  const acento = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const { paginas, altoTotal } = repartir(juegos, {
    alto,
    margen,
    cabeza: letra * 4.4,
    altoDia: letra * 2.3,
    altoJuego: letra * 2.7,
  });
  return paginas.map((renglones, numero) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = altoTotal;
    const d = lienzo.getContext('2d');
    /** Escribe y devuelve dónde terminó, para seguir en el mismo renglón. */
    const escribir = (texto, x, y, color, peso, medida) => {
      d.fillStyle = color;
      d.font = `${peso} ${Math.round(letra * medida)}px ${LETRA}`;
      d.fillText(texto, x, y);
      return x + d.measureText(texto).width;
    };
    d.fillStyle = '#ffffff';
    d.fillRect(0, 0, ancho, altoTotal);
    if (!numero) {
      d.fillStyle = acento;
      d.fillRect(0, 0, ancho, Math.round(letra * 0.45));
      escribir('Calendario de juegos', margen, margen + letra * 1.4, TINTA, 700, 1.5);
      escribir(titulo, margen, margen + letra * 2.7, '#374151', 600, 0.95);
    }
    for (const { dia, juego, y } of renglones) {
      if (dia) {
        const texto = dia[0].toUpperCase() + dia.slice(1);
        escribir(texto, margen, y + letra * 1.3, acento, 700, 1.1);
        d.fillStyle = '#d1d5db';
        d.fillRect(margen, y + letra * 1.6, ancho - 2 * margen, 2);
        continue;
      }
      const jornada = juego.jornada ? `Jornada ${juego.jornada} · ` : '';
      const detalle = `${jornada}${horaYCancha(juego)}`;
      escribir(detalle, margen, y + letra * 0.95, GRIS, 500, 0.8);
      const renglon = y + letra * 2.05;
      let x = escribir(nombreDe(juego, 0), margen, renglon, TINTA, 700, 1.05);
      x = escribir('  vs  ', x, renglon, GRIS, 500, 0.9);
      escribir(nombreDe(juego, 1), x, renglon, TINTA, 700, 1.05);
    }
    return lienzo;
  });
}

/** Un PDF mínimo: cada página es una foto JPEG a toda la hoja. */
function armarPdf(fotos, [ancho, alto]) {
  const codificar = new TextEncoder();
  const partes = [];
  const lugares = [];
  let largo = 0;
  const poner = (valor) => {
    const bytes = typeof valor === 'string' ? codificar.encode(valor) : valor;
    partes.push(bytes);
    largo += bytes.length;
  };
  const objeto = (numero, ...cuerpo) => {
    lugares[numero] = largo;
    poner(`${numero} 0 obj\n`);
    cuerpo.forEach(poner);
    poner('\nendobj\n');
  };
  const dibujo = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
  const hojas = fotos.map((_, i) => `${3 + 3 * i} 0 R`);
  poner('%PDF-1.4\n');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Kids [${hojas.join(' ')}] /Count ${fotos.length} >>`);
  fotos.forEach((foto, i) => {
    const n = 3 + 3 * i;
    objeto(
      n,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ',
      `/Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`,
    );
    objeto(n + 1, `<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`);
    objeto(
      n + 2,
      `<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} `,
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${foto.length} >>`,
      '\nstream\n',
      foto,
      '\nendstream',
    );
  });
  const total = lugares.length;
  const tabla = largo;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let n = 1; n < total; n += 1) poner(`${String(lugares[n]).padStart(10, '0')} 00000 n \n`);
  poner(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

export function calendarioPng(o) {
  const [lienzo] = dibujar(o, 1080);
  return comoBlob(lienzo, 'image/png');
}

export async function calendarioPdf(o) {
  const fotos = await Promise.all(
    dibujar(o, ...PAGINA).map(async (lienzo) => {
      const blob = await comoBlob(lienzo, 'image/jpeg', 0.9);
      return new Uint8Array(await blob.arrayBuffer());
    }),
  );
  return armarPdf(fotos, PAGINA);
}

/** Abre «Compartir» del teléfono; si no se puede, lo descarga. */
export async function compartirArchivo(nombre, blob) {
  const archivo = new File([blob], nombre, { type: blob.type });
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      return await navigator.share({ files: [archivo], title: nombre });
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 4000);
}
