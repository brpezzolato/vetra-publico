// Gera a logo do Vetra (três barras lisas, cada uma mais acesa) em todos os
// tamanhos: node scripts/build-vetra-mark.mjs [pasta de saída]
import sharp from 'sharp';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const out = process.argv[2] ?? 'public/logos';
const BOX = 448;
const BASE = 384;
const BARS = [
  { x: 32, h: 152, opacity: 0.28 },
  { x: 168, h: 240, opacity: 0.55 },
  { x: 304, h: 328, opacity: 1 },
];
const WIDTH = 112;
const RADIUS = 36;

const DARK = '#fff';
const LIGHT = '#0a0a0a';

/** Lisa, sem vidro, brilho nem contorno. */
const bars = (ink) =>
  BARS.map(
    ({ x, h, opacity }) =>
      `<rect x="${x}" y="${BASE - h}" width="${WIDTH}" height="${h}" rx="${RADIUS}" fill="${ink}" fill-opacity="${opacity}"/>`,
  ).join('');

const mark = (ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" width="${BOX}" height="${BOX}">${bars(ink)}</svg>`;

/** Ícone do app: fundo #0b0b0b inteiro, o sistema arredonda. */
const icon = () => {
  const scale = 0.84;
  // Centro visual das barras no centro do quadrado.
  const shift = 256 - 224 * scale;
  const lift = 256 - (BASE - BARS[2].h / 2) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="#0b0b0b"/><g transform="translate(${shift} ${lift}) scale(${scale})">${bars(DARK)}</g></svg>`;
};

const save = (svg, size, name) =>
  sharp(Buffer.from(svg), { density: 288 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(out, name));

await Promise.all([
  save(mark(DARK), 256, 'vetra-mark-sm-dark.png'),
  save(mark(LIGHT), 256, 'vetra-mark-sm-light.png'),
  save(mark(DARK), 448, 'vetra-mark-md-dark.png'),
  save(mark(LIGHT), 448, 'vetra-mark-md-light.png'),
  save(mark(DARK), 64, 'vetra-favicon-dark.png'),
  save(mark(LIGHT), 64, 'vetra-favicon-light.png'),
  save(icon(), 180, 'vetra-icon-180.png'),
  save(icon(), 512, 'vetra-icon-512.png'),
]);

// Imagem de compartilhar: troca só o símbolo, no lugar em que ele já está
// (x 365 a 487, base em 328); o texto fica como foi impresso.
const og = 'public/og.png';
const scale = 122 / 384;
const symbol = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect x="355" y="214" width="145" height="124" fill="#0b0b0b"/><g transform="translate(${365 - 32 * scale} ${328 - BASE * scale}) scale(${scale})">${bars(DARK)}</g></svg>`;
await writeFile(
  path.join(out, out === 'public/logos' ? '../og.png' : 'og.png'),
  await sharp(await readFile(og))
    .composite([{ input: Buffer.from(symbol) }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
