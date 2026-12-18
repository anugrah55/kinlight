// Buildings are parametric "stamps": a kind plus a size in tiles. Each returns its sprite, which may
// rise above its footprint (roof, chimney, tower), and where its door is.
import { PixelBuffer, type RGBA } from '../engine/pixel.ts';
import { hash2 } from '../../shared/rng.ts';
import { P, ROOFS, type Ramp } from './palette.ts';

export type BuildingKind =
  | 'house' | 'cottage' | 'waystation' | 'greenhouse' | 'forge' | 'windmill' | 'manor'
  | 'lighthouse' | 'warehouse' | 'cave';

export interface BuildingSprite {
  buf: PixelBuffer;
  /** pixel offset of the sprite relative to the footprint's top-left corner */
  oy: number;
  ox: number;
}

function rect(b: PixelBuffer, x: number, y: number, w: number, h: number, c: RGBA): void {
  b.rect(x, y, w, h, c);
}

function roofBlock(b: PixelBuffer, x: number, y: number, w: number, h: number, r: Ramp, salt: number): void {
  // top half faces the sky (lighter), bottom half faces us (shingled)
  const ridge = y + Math.floor(h * 0.38);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    let c: RGBA;
    if (j < ridge) {
      c = (j - y) % 3 === 0 ? r.base : r.hl;
      if (hash2(i, j, salt) < 0.05) c = r.base;
    } else {
      const row = Math.floor((j - ridge) / 4);
      const off = row % 2 ? 4 : 0;
      const k = (j - ridge) % 4;
      c = k === 3 ? r.sh : k === 0 ? r.hl : r.base;
      if ((i - x + off) % 8 === 0 && k !== 3) c = r.sh;
    }
    b.set(i, j, c);
  }
  for (let i = x; i < x + w; i++) { b.set(i, ridge, r.dk); b.set(i, ridge - 1, r.hl); b.set(i, y + h - 1, r.dk); b.set(i, y, r.dk); }
  for (let j = y; j < y + h; j++) { b.set(x, j, r.dk); b.set(x + w - 1, j, r.dk); }
}

function wallBlock(b: PixelBuffer, x: number, y: number, w: number, h: number, ramp: RGBA[] = [P.wl0, P.wl1, P.wl2, P.wl3]): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    let c = ramp[1];
    if (j === y) c = ramp[3];
    else if (j === y + 1) c = ramp[2];
    else if (j >= y + h - 2) c = ramp[2];
    b.set(i, j, c);
  }
  // timber corner posts
  for (let j = y; j < y + h; j++) { b.set(x, j, P.wd3); b.set(x + 1, j, P.wd2); b.set(x + w - 1, j, P.wd3); b.set(x + w - 2, j, P.wd2); }
}

function windowAt(b: PixelBuffer, x: number, y: number, w = 10, h = 10, lit = false): void {
  rect(b, x - 1, y - 1, w + 2, h + 2, P.wd3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let c = lit ? (j < h / 2 ? P.gold0 : P.gold1) : (j < 3 ? P.w1 : P.w2);
    if (i === Math.floor(w / 2) || j === Math.floor(h / 2)) c = P.wd2;
    if (!lit && i + j < 4 && i + j > 1) c = P.w0;
    b.set(x + i, y + j, c);
  }
  rect(b, x - 2, y + h + 1, w + 4, 2, P.wd1); // sill
  for (let i = 0; i < w + 4; i++) b.set(x - 2 + i, y + h + 2, P.wd3);
}

function doorAt(b: PixelBuffer, x: number, y: number, w = 12, h = 18, col: RGBA[] = [P.wd0, P.wd1, P.wd2, P.wd3]): void {
  rect(b, x - 1, y - 1, w + 2, h + 1, P.wd4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let c = i < 2 ? col[0] : i > w - 3 ? col[2] : col[1];
    if (j === 0) c = col[3];
    if (i === Math.floor(w / 2) && j > 1) c = col[3];
    b.set(x + i, y + j, c);
  }
  b.set(x + w - 3, y + Math.floor(h / 2), P.gold1);
  b.set(x + 3, y + Math.floor(h / 2), P.gold1);
  rect(b, x - 2, y + h, w + 4, 2, P.r2);
  for (let i = 0; i < w + 4; i++) b.set(x - 2 + i, y + h + 1, P.r3);
}

function lanternIcon(b: PixelBuffer, x: number, y: number): void {
  const rows = ['..oo..', '.oooo.', 'oyyyyo', 'oyGGyo', 'oyGGyo', 'oyyyyo', '.oooo.'];
  b.grid(x, y, rows, { o: P.ink, y: P.gold1, G: P.gold0 });
}

export function makeBuilding(kind: BuildingKind, wT: number, hT: number, opt: { roof?: string; lit?: boolean; variant?: number } = {}): BuildingSprite {
  const W = wT * 16, H = hT * 16;
  const v = opt.variant ?? 0;
  switch (kind) {
    case 'house': case 'cottage': {
      const extra = 6; // chimney rises above the footprint
      const b = new PixelBuffer(W, H + extra);
      const r = ROOFS[opt.roof || (kind === 'cottage' ? 'blue' : 'red')];
      const roofH = Math.floor(H * 0.5) + 2;
      const wallY = extra + roofH - 2;
      wallBlock(b, 2, wallY, W - 4, H + extra - wallY);
      // chimney
      const cx = W - 22 + (v % 2) * -30 + (v % 2 ? W - 40 : 0);
      const chx = Math.max(8, Math.min(W - 16, cx));
      rect(b, chx, 0, 8, 12, P.r2); rect(b, chx, 0, 8, 2, P.r3); rect(b, chx + 1, 2, 2, 10, P.r1);
      roofBlock(b, 0, extra, W, roofH, r, 301 + v);
      // windows either side of the door
      const doorX = Math.floor(W / 2) - 6;
      const winY = wallY + 7;
      if (W >= 64) { windowAt(b, 8, winY, 10, 9); windowAt(b, W - 18, winY, 10, 9); }
      doorAt(b, doorX, H + extra - 20, 12, 18);
      if (kind === 'cottage') {
        // flower boxes under the windows
        for (const wx of [6, W - 20]) for (let i = 0; i < 14; i++) b.set(wx + i, winY + 13, i % 3 === 0 ? P.pink : i % 3 === 1 ? P.g2 : P.gold1);
      }
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'waystation': {
      const extra = 4;
      const b = new PixelBuffer(W, H + extra);
      const r = ROOFS.teal;
      const roofH = Math.floor(H * 0.46) + 2;
      const wallY = extra + roofH - 2;
      wallBlock(b, 2, wallY, W - 4, H + extra - wallY, [P.wl0, P.wl0, P.wl1, P.wl3]);
      roofBlock(b, 0, extra, W, roofH, r, 311);
      // big signboard with a lantern over the door
      const sx = Math.floor(W / 2) - 13;
      rect(b, sx, 0, 26, 14, P.wd4); rect(b, sx + 1, 1, 24, 12, P.wd1); rect(b, sx + 1, 1, 24, 2, P.wd0);
      lanternIcon(b, sx + 10, 4);
      const doorX = Math.floor(W / 2) - 8;
      windowAt(b, 8, wallY + 6, 14, 10, true);
      windowAt(b, W - 22, wallY + 6, 14, 10, true);
      doorAt(b, doorX, H + extra - 20, 16, 18, [P.w1, P.w2, P.w3, P.w4]);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'greenhouse': {
      const extra = 6;
      const b = new PixelBuffer(W, H + extra);
      const frame = P.g4, frameL = P.g3;
      // arched glass roof
      const top = extra, mid = extra + Math.floor(H * 0.45);
      for (let j = 0; j < H + extra; j++) for (let i = 2; i < W - 2; i++) {
        const t = (i - W / 2) / (W / 2 - 2);
        const archY = top + Math.floor((1 - Math.sqrt(Math.max(0, 1 - t * t))) * (mid - top) * 0.9);
        if (j < archY) continue;
        let c: RGBA = j < mid ? (hash2(i, j, 321) < 0.5 ? 0xc8f4eeff : 0xb0eadfff) : 0xd6f6efff;
        if ((i - 2) % 12 === 0 || (j - mid) % 10 === 0) c = frame;
        if (j === archY) c = frameL;
        b.set(i, j, c);
      }
      // plants inside
      for (let k = 0; k < Math.floor(W / 10); k++) {
        const px = 8 + k * 10, py = mid + 6 + (k % 2) * 4;
        for (let j = 0; j < 7; j++) for (let i = -3; i <= 3; i++) if (i * i + (j - 3) * (j - 3) <= 10) b.set(px + i, py + j, j < 3 ? P.l1 : P.l2);
        b.set(px, py + 1, k % 3 === 0 ? P.pink : P.gold1);
      }
      for (let i = 2; i < W - 2; i++) { b.set(i, H + extra - 1, P.r3); b.set(i, H + extra - 2, P.r2); }
      const doorX = Math.floor(W / 2) - 7;
      doorAt(b, doorX, H + extra - 20, 14, 18, [0xe6fff8ff, 0xc8f4eeff, 0x98dccaff, P.g4]);
      b.outline(P.g5);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'forge': {
      const extra = 14;
      const b = new PixelBuffer(W, H + extra);
      const roofH = Math.floor(H * 0.42);
      const wallY = extra + roofH - 2;
      // stone brick walls
      for (let j = wallY; j < H + extra; j++) for (let i = 2; i < W - 2; i++) {
        const row = Math.floor((j - wallY) / 5), off = row % 2 ? 5 : 0;
        const mortar = (j - wallY) % 5 === 4 || (i + off) % 10 === 0;
        b.set(i, j, mortar ? P.r3 : hash2(i >> 2, j >> 2, 331) < 0.3 ? P.r1 : P.r2);
      }
      rect(b, W - 20, 0, 12, extra + 10, P.r3); rect(b, W - 19, 0, 10, extra + 10, P.r2); rect(b, W - 19, 0, 3, extra + 10, P.r1);
      roofBlock(b, 0, extra, W, roofH, ROOFS.slate, 332);
      const doorX = Math.floor(W / 2) - 8;
      rect(b, doorX - 1, H + extra - 21, 18, 21, P.r4);
      for (let j = 0; j < 19; j++) for (let i = 0; i < 16; i++) b.set(doorX + i, H + extra - 20 + j, j < 8 ? 0xffb050ff : j < 14 ? 0xf07a3aff : 0xb04a2aff);
      windowAt(b, 10, wallY + 6, 10, 8, true);
      windowAt(b, W - 20, wallY + 6, 10, 8, true);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'manor': {
      const extra = 10;
      const b = new PixelBuffer(W, H + extra);
      const roofH = Math.floor(H * 0.48);
      const wallY = extra + roofH - 2;
      wallBlock(b, 2, wallY, W - 4, H + extra - wallY, [P.r1, P.r2, P.r3, P.r4]);
      roofBlock(b, 0, extra, W, roofH, ROOFS.purple, 341);
      // two little towers with spires
      for (const tx of [4, W - 16]) {
        for (let j = 0; j < extra + 6; j++) {
          const w = Math.min(12, 2 + j);
          for (let i = 0; i < w; i++) b.set(tx + 6 - Math.floor(w / 2) + i, j, j < 2 ? P.gold2 : i < w / 2 ? ROOFS.purple.base : ROOFS.purple.sh);
        }
      }
      for (let k = 0; k < 3; k++) windowAt(b, 12 + k * Math.floor((W - 34) / 2), wallY + 6, 8, 12, true);
      doorAt(b, Math.floor(W / 2) - 7, H + extra - 22, 14, 20, [P.ink3, P.ink2, P.ink, P.black]);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'windmill': {
      // body only; blades are an animated overlay drawn by the map renderer
      const extra = 30;
      const b = new PixelBuffer(W, H + extra);
      for (let j = 0; j < H + extra; j++) {
        const t = j / (H + extra);
        const half = (W / 2 - 6) * (0.55 + 0.45 * t);
        for (let i = Math.floor(W / 2 - half); i < W / 2 + half; i++) {
          const left = i < W / 2 - half * 0.4;
          b.set(i, j, j < 12 ? ROOFS.brown.base : left ? P.wl0 : (Math.floor(j / 6) % 2 ? P.wl1 : P.wl2));
        }
      }
      doorAt(b, Math.floor(W / 2) - 6, H + extra - 20, 12, 18);
      windowAt(b, Math.floor(W / 2) - 4, 22, 8, 8, true);
      b.outline(P.ink2);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'warehouse': {
      const extra = 4;
      const b = new PixelBuffer(W, H + extra);
      const roofH = Math.floor(H * 0.4);
      for (let j = extra + roofH - 2; j < H + extra; j++) for (let i = 2; i < W - 2; i++) {
        b.set(i, j, (i % 6 === 0) ? P.wd3 : (i % 6 === 1) ? P.wd1 : P.wd2);
      }
      roofBlock(b, 0, extra, W, roofH, ROOFS.brown, 351);
      const dw = 28, dx = Math.floor(W / 2) - dw / 2, dy = H + extra - 24;
      rect(b, dx - 1, dy - 1, dw + 2, 25, P.wd4);
      for (let j = 0; j < 24; j++) for (let i = 0; i < dw; i++) b.set(dx + i, dy + j, (i + j) % 8 === 0 || (i - j + 64) % 8 === 0 ? P.wd3 : P.wd2);
      return { buf: b, ox: 0, oy: -extra };
    }
    case 'cave': {
      const b = new PixelBuffer(W, H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const cx = W / 2, dx = (i - cx) / (W * 0.32), dy = (j - H) / (H * 0.85);
        const inside = dx * dx + dy * dy < 1;
        b.set(i, j, inside ? (j > H - 6 ? P.c4 : P.black) : (hash2(i >> 1, j >> 1, 361) < 0.25 ? P.r1 : P.r2));
      }
      return { buf: b, ox: 0, oy: 0 };
    }
    case 'lighthouse': {
      // tall striped tower; the lamp room glows once relit
      const extra = 64;
      const b = new PixelBuffer(W, H + extra);
      const cx = W / 2;
      const baseTop = 22;
      for (let j = baseTop; j < H + extra; j++) {
        const t = (j - baseTop) / (H + extra - baseTop);
        const half = 10 + t * 6;
        const band = Math.floor((j - baseTop) / 12) % 2;
        for (let i = Math.floor(cx - half); i < cx + half; i++) {
          const s = (i - cx) / half;
          const base = band ? P.red : P.wl0;
          const c = s < -0.45 ? (band ? P.redL : P.white) : s > 0.45 ? (band ? P.redD : P.wl2) : base;
          b.set(i, j, c);
        }
      }
      // gallery and lamp room
      rect(b, cx - 14, baseTop - 2, 28, 3, P.ink2);
      for (let i = cx - 14; i < cx + 14; i += 3) for (let j = baseTop - 7; j < baseTop - 2; j++) b.set(i, j, P.ink2);
      rect(b, cx - 14, baseTop - 8, 28, 1, P.ink2);
      for (let j = 6; j < baseTop - 8; j++) for (let i = cx - 8; i < cx + 8; i++) {
        const glass = opt.lit ? (j < 10 ? P.gold0 : P.gold1) : (i < cx - 2 ? P.w2 : P.w4);
        b.set(i, j, (i - (cx - 8)) % 5 === 0 ? P.ink2 : glass);
      }
      for (let j = 0; j < 6; j++) for (let i = cx - 9 + j; i < cx + 9 - j; i++) b.set(i, j, P.red);
      b.set(cx, 0, P.gold2);
      doorAt(b, cx - 6, H + extra - 20, 12, 18, [P.wd1, P.wd2, P.wd3, P.wd4]);
      windowAt(b, cx - 3, H + extra - 54, 6, 7, !!opt.lit);
      windowAt(b, cx - 3, H + extra - 86, 6, 7, !!opt.lit);
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -extra };
    }
  }
}

/** the beam the relit lighthouse throws, drawn additively over the scene */
export function doorTile(kind: BuildingKind, wT: number, hT: number): { dx: number; dy: number } {
  if (kind === 'cave') return { dx: Math.floor(wT / 2), dy: hT - 1 };
  return { dx: Math.floor(wT / 2) - (kind === 'waystation' && wT % 2 === 0 ? 1 : 0), dy: hT - 1 };
}
