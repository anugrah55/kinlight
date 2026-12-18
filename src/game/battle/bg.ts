// Battle backdrops, painted by code for each kind of place, with the two platforms baked in.
import { PixelBuffer, type RGBA, hex, mix, shade, light } from '../../engine/pixel.ts';
import { cached, type Img } from '../../engine/canvas.ts';
import { hash2 } from '../../../shared/rng.ts';
import { P } from '../../art/palette.ts';
import type { BattleBg } from '../../maps/types.ts';

export const BG_H = 134;
export const FOE_SPOT = { x: 234, y: 84 };
export const MY_SPOT = { x: 80, y: 132 };

function vgrad(b: PixelBuffer, y0: number, y1: number, c0: RGBA, c1: RGBA): void {
  for (let y = y0; y < y1; y++) {
    const t = (y - y0) / Math.max(1, y1 - y0 - 1);
    for (let x = 0; x < b.w; x++) {
      const dither = ((x + y) & 1) * 0.06 - 0.03;
      b.set(x, y, mix(c0, c1, Math.max(0, Math.min(1, Math.round((t + dither) * 6) / 6))));
    }
  }
}

function ridge(b: PixelBuffer, base: number, amp: number, freq: number, c: RGBA, seed: number, to = BG_H): void {
  for (let x = 0; x < b.w; x++) {
    const h = Math.sin(x * freq + seed) * amp + Math.sin(x * freq * 2.7 + seed * 2) * amp * 0.35;
    for (let y = Math.round(base - h); y < to; y++) b.set(x, y, c);
  }
}

function platform(b: PixelBuffer, cx: number, cy: number, rx: number, ry: number, top: RGBA, rim: RGBA): void {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
    const dyl = (y + 0.5 - cy - 3) / ry;
    if (d <= 1) b.set(x, y, d > 0.72 ? rim : dy < -0.3 && dx < 0 ? light(top, 0.12) : top);
    else if (dx * dx + dyl * dyl <= 1 && y > cy) b.set(x, y, shade(rim, 0.3));
  }
}

function speck(b: PixelBuffer, y0: number, y1: number, n: number, c: RGBA, seed: number): void {
  for (let k = 0; k < n; k++) {
    const x = Math.floor(hash2(k, seed, 1) * b.w), y = y0 + Math.floor(hash2(k, seed, 2) * (y1 - y0));
    b.set(x, y, c);
    if (hash2(k, seed, 3) > 0.5) b.set(x + 1, y, c);
  }
}

function paint(kind: BattleBg): PixelBuffer {
  const b = new PixelBuffer(320, BG_H);
  switch (kind) {
    case 'beach': {
      vgrad(b, 0, 52, hex('#8ec8ff'), hex('#e6f6ff'));
      for (let y = 52; y < 74; y++) for (let x = 0; x < 320; x++) b.set(x, y, (y - 52) % 6 === 0 && hash2(x >> 2, y, 4) > 0.6 ? P.w0 : y < 58 ? P.w2 : P.w3);
      vgrad(b, 74, BG_H, hex('#f6e3b0'), hex('#e4c992'));
      speck(b, 76, BG_H, 120, P.s3, 11);
      platform(b, FOE_SPOT.x, FOE_SPOT.y, 48, 10, hex('#f6e3b0'), hex('#c8a874'));
      platform(b, MY_SPOT.x, MY_SPOT.y, 66, 13, hex('#f6e3b0'), hex('#c8a874'));
      break;
    }
    case 'forest': {
      vgrad(b, 0, 60, hex('#3f7f5a'), hex('#9ad09a'));
      for (let k = 0; k < 14; k++) {
        const x = Math.floor(hash2(k, 5, 1) * 320), w = 6 + Math.floor(hash2(k, 5, 2) * 6);
        for (let y = 0; y < 70; y++) for (let i = 0; i < w; i++) b.set(x + i, y, i < 2 ? hex('#4a3a3a') : hex('#3a2c2e'));
      }
      ridge(b, 60, 6, 0.05, hex('#2f6a48'), 2, 72);
      vgrad(b, 70, BG_H, hex('#5aa055'), hex('#3d7f45'));
      speck(b, 72, BG_H, 160, hex('#7cc062'), 13);
      platform(b, FOE_SPOT.x, FOE_SPOT.y, 48, 10, hex('#6cb85a'), hex('#3d7f45'));
      platform(b, MY_SPOT.x, MY_SPOT.y, 66, 13, hex('#6cb85a'), hex('#3d7f45'));
      break;
    }
    case 'cave': {
      vgrad(b, 0, 70, hex('#2a2230'), hex('#4e3f45'));
      for (let k = 0; k < 18; k++) {
        const x = Math.floor(hash2(k, 7, 1) * 320), h = 6 + Math.floor(hash2(k, 7, 2) * 18);
        for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round((1 - y / h) * 4)); for (let i = -w; i <= w; i++) b.set(x + i, y, hex('#3a2e36')); }
      }
      vgrad(b, 70, BG_H, hex('#6c5948'), hex('#4e3f35'));
      speck(b, 72, BG_H, 120, hex('#8a745f'), 17);
      platform(b, FOE_SPOT.x, FOE_SPOT.y, 48, 10, hex('#8a745f'), hex('#4e3f35'));
      platform(b, MY_SPOT.x, MY_SPOT.y, 66, 13, hex('#8a745f'), hex('#4e3f35'));
      break;
    }
    case 'indoor': {
      for (let y = 0; y < 70; y++) for (let x = 0; x < 320; x++) b.set(x, y, x % 24 === 0 ? P.wl3 : y % 30 === 29 ? P.wl3 : P.wl1);
      for (let y = 70; y < BG_H; y++) for (let x = 0; x < 320; x++) b.set(x, y, (y - 70) % 8 === 0 ? P.fl3 : (x + Math.floor((y - 70) / 8) * 13) % 40 === 0 ? P.fl2 : P.fl1);
      platform(b, FOE_SPOT.x, FOE_SPOT.y, 48, 10, hex('#7ab86a'), hex('#4a8a4a'));
      platform(b, MY_SPOT.x, MY_SPOT.y, 66, 13, hex('#7ab86a'), hex('#4a8a4a'));
      break;
    }
    default: {
      vgrad(b, 0, 64, hex('#9fd4ff'), hex('#e8f6ff'));
      for (let k = 0; k < 4; k++) {
        const cx = 30 + k * 85 + Math.floor(hash2(k, 3, 1) * 30), cy = 14 + Math.floor(hash2(k, 3, 2) * 20);
        for (let y = -5; y <= 5; y++) for (let x = -18; x <= 18; x++) if ((x / 18) ** 2 + (y / 5) ** 2 <= 1) b.set(cx + x, cy + y, P.white);
      }
      ridge(b, 58, 5, 0.03, hex('#a6d98a'), 1, 70);
      ridge(b, 64, 4, 0.05, hex('#86c66a'), 4, 72);
      vgrad(b, 70, BG_H, hex('#8fd070'), hex('#62b553'));
      speck(b, 72, BG_H, 170, hex('#4c9e4a'), 19);
      platform(b, FOE_SPOT.x, FOE_SPOT.y, 48, 10, hex('#74c45a'), hex('#3f8a45'));
      platform(b, MY_SPOT.x, MY_SPOT.y, 66, 13, hex('#74c45a'), hex('#3f8a45'));
    }
  }
  return b;
}

export function battleBackground(kind: BattleBg): Img {
  return cached(`bbg:${kind}`, () => paint(kind));
}
