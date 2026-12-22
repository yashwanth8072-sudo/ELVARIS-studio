// The Node side of the engine: canvases, fonts, illustrations and files. env-web.js offers the same five functions in a browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage, GlobalFonts, Path2D } from '@napi-rs/canvas';
import { objectSVG, objectIndex } from './pack-node.mjs';
const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets');
let fontsReady = false;
export function loadFonts() { if (fontsReady) return; for (const f of JSON.parse(fs.readFileSync(path.join(ASSETS, 'fonts/fonts.json'), 'utf8'))) GlobalFonts.registerFromPath(path.join(ASSETS, 'fonts', f.file), f.family); fontsReady = true; }
export function nodeEnv() {
  loadFonts();
  return {
    createCanvas, Path2D,
    index: async () => objectIndex(),
    /** an illustration as an n×n canvas, drawn at double size and reduced so edges stay clean */
    async loadObject(name, n) {
      const svg = objectSVG(name); if (!svg) return null;
      const big = svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${n * 2}" height="${n * 2}">`);
      const im = await loadImage(Buffer.from(big)), cv = createCanvas(n, n), c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, n, n); return cv;
    },
    async loadImage(file) { return loadImage(typeof file === 'string' && !/^(https?|data):/.test(file) ? fs.readFileSync(file) : file); },
    async loadJSON(rel) { return JSON.parse(fs.readFileSync(path.join(ASSETS, rel), 'utf8')); },
  };
}
