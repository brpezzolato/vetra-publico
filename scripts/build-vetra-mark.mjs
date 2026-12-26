// Gera a logo do Vetra (barras de vidro) em todos os tamanhos:
//   node scripts/build-vetra-mark.mjs [pasta de saída]
// Um desenho só, em SVG, vira PNG pelo sharp. Só a espessura do fio de luz e a
// força do vidro mudam com o tamanho: no pequeno, o fio fino demais some.
import sharp from 'sharp';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const out = process.argv[2] ?? 'public/logos';
const BOX = 448;
const BASE = 384;
const BARS = [
  { x: 32, h: 152 },
  { x: 168, h: 240 },
  { x: 304, h: 328 },
];
const WIDTH = 112;
const RADIUS = 36;

const DARK = {
  ink: '#fff',
  solid: ['#ffffff', '#ffffff', '#f1f1f4'],
  body: [0.3, 0.2, 0.15],
  rim: [0.8, 0.12, 0, 0.2],
  glow: 0.3,
};
const LIGHT = {
  ink: '#000',
  solid: ['#1d1d1f', '#0f0f10', '#0a0a0b'],
  body: [0.15, 0.18, 0.23],
  rim: [0.3, 0.06, 0, 0.14],
  glow: 0.12,
};

/**
 * As três barras. O vidro é um corpo translúcido, uma claridade macia por
 * dentro da borda (`glow`) e um fio de luz só na quina de cima, que some no
 * meio: contorno inteiro ou relevo dá cara de emoji.
 * `rim` = espessura do fio, na escala de BOX.
 */
function bars({ ink, solid, body, rim: light, glow }, rim) {
  const stop = (offset, colour, opacity = 1) =>
    `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`;
  const glass = BARS.slice(0, 2)
    .map(({ x, h }, index) => {
      const y = BASE - h;
      return `<defs>
<linearGradient id="body${index}" x1="0" y1="0" x2="0" y2="1">${stop(0, ink, body[0])}${stop(0.45, ink, body[1])}${stop(1, ink, body[2])}</linearGradient>
<linearGradient id="rim${index}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${x + WIDTH}" y2="${BASE}">${stop(0, ink, light[0])}${stop(0.32, ink, light[1])}${stop(0.7, ink, light[2])}${stop(1, ink, light[3])}</linearGradient>
<clipPath id="clip${index}"><rect x="${x}" y="${y}" width="${WIDTH}" height="${h}" rx="${RADIUS}"/></clipPath>
<filter id="soft${index}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect x="${x}" y="${y}" width="${WIDTH}" height="${h}" rx="${RADIUS}" fill="url(#body${index})"/>
<g clip-path="url(#clip${index})"><rect x="${x}" y="${y}" width="${WIDTH}" height="${h}" rx="${RADIUS}" fill="none" stroke="${ink}" stroke-opacity="${glow}" stroke-width="16" filter="url(#soft${index})"/></g>
<rect x="${x + rim / 2}" y="${y + rim / 2}" width="${WIDTH - rim}" height="${h - rim}" rx="${RADIUS - rim / 2}" fill="none" stroke="url(#rim${index})" stroke-width="${rim}"/>`;
    })
    .join('');
  const last = BARS[2];
  return `${glass}<defs><linearGradient id="solid" x1="0" y1="0" x2="0" y2="1">${stop(0, solid[0])}${stop(0.5, solid[1])}${stop(1, solid[2])}</linearGradient></defs>
<rect x="${last.x}" y="${BASE - last.h}" width="${WIDTH}" height="${last.h}" rx="${RADIUS}" fill="url(#solid)"/>`;
}

const mark = (theme, rim) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" width="${BOX}" height="${BOX}">${bars(theme, rim)}</svg>`;

/** Ícone do app: fundo #0b0b0b inteiro, o sistema arredonda. */
const icon = (rim) => {
  const scale = 0.84;
  // Centro visual das barras no centro do quadrado.
  const shift = 256 - 224 * scale;
  const lift = 256 - (BASE - BARS[2].h / 2) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="#0b0b0b"/><g transform="translate(${shift} ${lift}) scale(${scale})">${bars(DARK, rim)}</g></svg>`;
};

const save = (svg, size, name) =>
  sharp(Buffer.from(svg), { density: 288 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(out, name));

await Promise.all([
  save(mark(DARK, 7), 256, 'vetra-mark-sm-dark.png'),
  save(mark(LIGHT, 7), 256, 'vetra-mark-sm-light.png'),
  save(mark(DARK, 3.5), 448, 'vetra-mark-md-dark.png'),
  save(mark(LIGHT, 3.5), 448, 'vetra-mark-md-light.png'),
  save(mark(DARK, 10), 64, 'vetra-favicon-dark.png'),
  save(mark(LIGHT, 10), 64, 'vetra-favicon-light.png'),
  save(icon(4.5), 180, 'vetra-icon-180.png'),
  save(icon(3), 512, 'vetra-icon-512.png'),
]);

// Imagem de compartilhar: troca só o símbolo, no lugar em que ele já está
// (x 365 a 487, base em 328); o texto fica como foi impresso.
const og = 'public/og.png';
const scale = 122 / 384;
const symbol = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect x="355" y="214" width="145" height="124" fill="#0b0b0b"/><g transform="translate(${365 - 32 * scale} ${328 - BASE * scale}) scale(${scale})">${bars(DARK, 4)}</g></svg>`;
await writeFile(
  path.join(out, out === 'public/logos' ? '../og.png' : 'og.png'),
  await sharp(await readFile(og))
    .composite([{ input: Buffer.from(symbol) }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
