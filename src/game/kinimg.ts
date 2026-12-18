// Kin portraits as canvases for the browser, cached.
import { creatureBuffer } from '../art/creatures.ts';
import { cached, flipped, silhouette, type Img } from '../engine/canvas.ts';

const flips = new Map<string, Img>();
const sils = new Map<string, Img>();

export function kinImg(species: string, radiant = false, flip = false): Img {
  const img = cached(`kin:${species}:${radiant ? 1 : 0}`, () => creatureBuffer(species, radiant));
  if (!flip) return img;
  const key = `${species}:${radiant ? 1 : 0}`;
  let f = flips.get(key);
  if (!f) { f = flipped(img); flips.set(key, f); }
  return f;
}

export function kinSilhouette(species: string, color: string, flip = false): Img {
  const key = `${species}:${color}:${flip ? 1 : 0}`;
  let s = sils.get(key);
  if (!s) { s = silhouette(kinImg(species, false, flip), color); sils.set(key, s); }
  return s;
}
