// Genera los PNG de marca en public/ a partir de public/logo.svg,
// public/logo-wordmark.svg y src/lib/brand.ts.
// Uso: npm run icons  (requiere sharp; los PNG resultantes se commitean)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { BRAND } from '../src/lib/brand.ts';

const root = path.resolve(import.meta.dirname, '..');
const pub = path.join(root, 'public');
const INK = '#18181B';
const PAPER = '#FAFAF9';

const logoSvg = await readFile(path.join(pub, 'logo.svg'));
const wordmarkSvg = await readFile(path.join(pub, 'logo-wordmark.svg'));

/** Renderiza el logo cuadrado (con esquinas transparentes) a `size` px. */
function logoPng(size) {
  return sharp(logoSvg, { density: 72 })
    .resize(size, size, { fit: 'contain' })
    .png();
}

/** Logo sobre fondo lleno, sin esquinas transparentes. */
async function filledLogo(size) {
  const buf = await logoPng(size).toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: INK },
  })
    .composite([{ input: buf }])
    .png();
}

async function write(name, pipeline) {
  await pipeline.toFile(path.join(pub, name));
  console.log('ok', name);
}

// Favicon, íconos PWA y de Apple.
await write('favicon-32.png', logoPng(32));
await write('logo-120.png', logoPng(120));
await write('pwa-192.png', logoPng(192));
await write('pwa-512.png', logoPng(512));
await write('apple-touch-icon.png', await filledLogo(180));

// Maskable: fondo a sangre completa y la hoja centrada dentro del círculo seguro (radio 40%),
// sin el cuadrado redondeado del logo para que el sistema recorte libremente.
const sheetInner = logoSvg
  .toString('utf8')
  .replace(/<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<rect width="512" height="512" rx="112" fill="#18181B"\/>/, '');
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${INK}"/>
  <g transform="translate(31.6 38.4) scale(0.85)">${sheetInner}</g>
</svg>`;
await write(
  'pwa-maskable-512.png',
  sharp(Buffer.from(maskableSvg), { density: 72 }).resize(512, 512).png(),
);

// Open Graph: 1200x630 con wordmark y eslogan.
const W = 1200;
const H = 630;
const wordmarkPng = await sharp(wordmarkSvg, { density: 144 })
  .resize({ width: 460 })
  .png()
  .toBuffer();

/** Parte el eslogan en dos renglones aproximadamente parejos. */
function splitTagline(text) {
  const words = text.split(' ');
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length;
    const b = words.slice(i).join(' ').length;
    if (Math.abs(a - b) < bestDiff) {
      bestDiff = Math.abs(a - b);
      best = i;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

const escapeXml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const [line1, line2] = splitTagline(BRAND.tagline).map(escapeXml);
const textSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <text x="96" y="450" font-family="Arial, Helvetica, sans-serif" font-size="50" font-weight="600" fill="${INK}">${line1}</text>
  <text x="96" y="514" font-family="Arial, Helvetica, sans-serif" font-size="50" font-weight="600" fill="${INK}">${line2}</text>
</svg>`;

await write(
  'og-image.png',
  sharp({
    create: { width: W, height: H, channels: 4, background: PAPER },
  }).composite([
    { input: wordmarkPng, top: 160, left: 96 },
    { input: Buffer.from(textSvg), top: 0, left: 0 },
  ]),
);
