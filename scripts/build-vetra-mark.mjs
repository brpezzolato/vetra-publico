// Gera a logo do Vetra (três barras, cada uma mais acesa, com vidro sutil) em todos os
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

const DARK = { ink: '#fff', lens: 0.12, foot: 0.986 };
const LIGHT = { ink: '#0a0a0a', lens: 0.05, foot: 0.916 };
/** Brilho das quinas. */
const SPEC = 0.7;

/**
 * Vidro líquido "A · Sutil": as cores da logo
 * lisa, com um fio de luz em duas quinas opostas e uma claridade leve por
 * dentro da borda. `k` engrossa o fio nos tamanhos pequenos.
 */
const bars = ({ ink, lens, foot }, k) =>
  BARS.map(({ x, h, opacity }, index) => {
    const y = BASE - h;
    const line = 4.5 * k;
    const box = (inset, extra) =>
      `<rect x="${x + inset}" y="${y + inset}" width="${WIDTH - 2 * inset}" height="${h - 2 * inset}" rx="${RADIUS - inset}" ${extra}/>`;
    const stop = (offset, alpha, colour = '#fff') =>
      `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${alpha}"/>`;
    const corner = `gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${x + WIDTH}" y2="${BASE}"`;
    const end = opacity * (opacity === 1 ? foot : 0.916);
    return `<defs>
<clipPath id="clip${index}">${box(0, '')}</clipPath>
<linearGradient id="body${index}" x1="0" y1="0" x2="0" y2="1">${stop(0, Math.min(1, opacity * 1.12), ink)}${stop(1, end, ink)}</linearGradient>
<linearGradient id="lens${index}" ${corner}>${stop(0, lens)}${stop(0.4, lens * 0.2)}${stop(0.6, lens * 0.12)}${stop(1, lens * 0.85)}</linearGradient>
<linearGradient id="spec${index}" ${corner}>${stop(0, SPEC)}${stop(0.3, SPEC * 0.22)}${stop(0.55, 0)}${stop(0.78, SPEC * 0.18)}${stop(1, SPEC * 0.85)}</linearGradient>
<filter id="soft${index}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>
${box(0, `fill="url(#body${index})"`)}
<g clip-path="url(#clip${index})">${box(0, `fill="none" stroke="url(#lens${index})" stroke-width="38" filter="url(#soft${index})"`)}</g>
${box(line / 2, `fill="none" stroke="url(#spec${index})" stroke-width="${line}"`)}`;
  }).join('');

const mark = (theme, k) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" width="${BOX}" height="${BOX}">${bars(theme, k)}</svg>`;

/** Ícone do app: fundo #0b0b0b inteiro, o sistema arredonda. */
const icon = (k, scale = 0.84) => {
  // Centro visual das barras no centro do quadrado.
  const shift = 256 - 224 * scale;
  const lift = 256 - (BASE - BARS[2].h / 2) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="#0b0b0b"/><g transform="translate(${shift} ${lift}) scale(${scale})">${bars(DARK, k)}</g></svg>`;
};

const save = (svg, size, name) =>
  sharp(Buffer.from(svg), { density: 288 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(out, name));

await Promise.all([
  save(mark(DARK, 1.9), 256, 'vetra-mark-sm-dark.png'),
  save(mark(LIGHT, 1.9), 256, 'vetra-mark-sm-light.png'),
  save(mark(DARK, 1), 448, 'vetra-mark-md-dark.png'),
  save(mark(LIGHT, 1), 448, 'vetra-mark-md-light.png'),
  save(mark(DARK, 2.4), 64, 'vetra-favicon-dark.png'),
  save(mark(LIGHT, 2.4), 64, 'vetra-favicon-light.png'),
  save(icon(1.4), 180, 'vetra-icon-180.png'),
  save(icon(1), 512, 'vetra-icon-512.png'),
  // O Android recorta em círculo; na escala padrão as pontas já têm folga.
  save(icon(1), 512, 'vetra-icon-maskable-512.png'),
]);

// Imagem de compartilhar: troca só o símbolo, no lugar em que ele já está
// (x 365 a 487, base em 328); o texto fica como foi impresso.
const og = 'public/og.png';
const scale = 122 / 384;
const symbol = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect x="355" y="214" width="145" height="124" fill="#0b0b0b"/><g transform="translate(${365 - 32 * scale} ${328 - BASE * scale}) scale(${scale})">${bars(DARK, 1.4)}</g></svg>`;
await writeFile(
  path.join(out, out === 'public/logos' ? '../og.png' : 'og.png'),
  await sharp(await readFile(og))
    .composite([{ input: Buffer.from(symbol) }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
