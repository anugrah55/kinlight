// Turning pixel buffers into canvases the renderer can blit, with a cache keyed by name.
import type { PixelBuffer } from './pixel.ts';

export type Img = HTMLCanvasElement;

export function toCanvas(buf: PixelBuffer): Img {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  const ctx = c.getContext('2d')!;
  const img = new ImageData(buf.w, buf.h);
  img.data.set(buf.data);
  ctx.putImageData(img, 0, 0);
  return c;
}

const cache = new Map<string, Img>();

/** build a sprite once and keep it */
export function cached(key: string, make: () => PixelBuffer): Img {
  let c = cache.get(key);
  if (!c) { c = toCanvas(make()); cache.set(key, c); }
  return c;
}

export function flipped(src: Img): Img {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

/** a white silhouette of a sprite (hit flashes, evolution glow) */
export function silhouette(src: Img, color = '#ffffff'): Img {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}
