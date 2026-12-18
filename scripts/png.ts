// Minimal PNG writer (truecolour + alpha) for dumping art sheets during development.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import type { PixelBuffer } from '../src/engine/pixel.ts';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** write a buffer as PNG, scaled up by an integer factor so small sprites are easy to inspect */
export function writePng(path: string, buf: PixelBuffer, scale = 1, background?: [number, number, number]): void {
  const w = buf.w * scale, h = buf.h * scale;
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const sx = Math.floor(x / scale), sy = Math.floor(y / scale);
      const si = (sy * buf.w + sx) * 4;
      const di = y * (w * 4 + 1) + 1 + x * 4;
      let r = buf.data[si], g = buf.data[si + 1], b = buf.data[si + 2], a = buf.data[si + 3];
      if (background && a < 255) {
        const t = a / 255;
        r = Math.round(r * t + background[0] * (1 - t));
        g = Math.round(g * t + background[1] * (1 - t));
        b = Math.round(b * t + background[2] * (1 - t));
        a = 255;
      }
      raw[di] = r; raw[di + 1] = g; raw[di + 2] = b; raw[di + 3] = a;
    }
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w); v.setUint32(4, h);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  writeFileSync(path, out);
}
