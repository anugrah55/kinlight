// Ground tiles and props, drawn by code. Ground tiles look at their neighbours so shorelines, path
// edges and cliff caps join up on their own. Props (trees, rocks, fences...) are separate sprites that
// get depth-sorted with characters.
import { PixelBuffer, type RGBA, mix } from '../engine/pixel.ts';
import { hash2 } from '../../shared/rng.ts';
import { P } from './palette.ts';

export const T = 16;
export const ANIM_FRAMES = 4;

export type Ground =
  | 'grass' | 'tall' | 'flower' | 'path' | 'sand' | 'water' | 'ledge' | 'cliff'
  | 'cave' | 'cavewall' | 'plank' | 'floor' | 'wall' | 'void' | 'rug' | 'mat'
  | 'stone' | 'marsh' | 'lava' | 'ash' | 'bridge' | 'window' | 'stairs';

export type PropKind =
  | 'tree' | 'pine' | 'bush' | 'rock' | 'fence' | 'sign' | 'lamp' | 'crate' | 'barrel'
  | 'deadtree' | 'reed' | 'crystal' | 'stalag'
  | 'bed' | 'table' | 'shelf' | 'plant' | 'counter' | 'hearth' | 'kinbox' | 'basin' | 'lanterntable' | 'chair' | 'planter';

/** map legend: one character per cell */
export const LEGEND: Record<string, { g: Ground; prop?: PropKind }> = {
  '.': { g: 'grass' },
  ',': { g: 'tall' },
  ':': { g: 'flower' },
  '=': { g: 'path' },
  s: { g: 'sand' },
  '~': { g: 'water' },
  L: { g: 'ledge' },
  '^': { g: 'cliff' },
  T: { g: 'grass', prop: 'tree' },
  Y: { g: 'grass', prop: 'pine' },
  b: { g: 'grass', prop: 'bush' },
  o: { g: 'grass', prop: 'rock' },
  O: { g: 'sand', prop: 'rock' },
  f: { g: 'grass', prop: 'fence' },
  S: { g: 'grass', prop: 'sign' },
  l: { g: 'path', prop: 'lamp' },
  p: { g: 'plank' },
  k: { g: 'plank', prop: 'crate' },
  K: { g: 'plank', prop: 'barrel' },
  c: { g: 'cave' },
  w: { g: 'cavewall' },
  '*': { g: 'cave', prop: 'crystal' },
  x: { g: 'void' },
  _: { g: 'floor' },
  '#': { g: 'wall' },
  r: { g: 'rug' },
  m: { g: 'mat' },
  F: { g: 'stone' },
  M: { g: 'marsh' },
  v: { g: 'lava' },
  a: { g: 'ash' },
  D: { g: 'ash', prop: 'deadtree' },
  R: { g: 'marsh', prop: 'reed' },
  B: { g: 'bridge' },
  W: { g: 'window' },
  t: { g: 'stairs' },
  Z: { g: 'floor', prop: 'bed' },
  n: { g: 'floor', prop: 'table' },
  H: { g: 'floor', prop: 'shelf' },
  q: { g: 'floor', prop: 'plant' },
  C: { g: 'floor', prop: 'counter' },
  E: { g: 'floor', prop: 'hearth' },
  X: { g: 'floor', prop: 'kinbox' },
  U: { g: 'floor', prop: 'basin' },
  A: { g: 'floor', prop: 'lanterntable' },
  j: { g: 'floor', prop: 'chair' },
  G: { g: 'floor', prop: 'planter' },
  Q: { g: 'stone', prop: 'planter' },
};

/** can a walker step onto this ground at all (props and buildings checked separately) */
export function groundWalkable(g: Ground): boolean {
  return !(g === 'water' || g === 'cliff' || g === 'cavewall' || g === 'void' || g === 'wall' || g === 'lava' || g === 'window');
}

export interface TileCtx {
  tx: number;
  ty: number;
  frame: number;
  at: (dx: number, dy: number) => Ground;
}

type Px = (x: number, y: number, c: RGBA) => void;

function speckle(px: Px, c: TileCtx, salt: number, base: RGBA, dark: RGBA, lite: RGBA, pd = 0.05, pl = 0.03): void {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const h = hash2(c.tx * T + x, c.ty * T + y, salt);
    px(x, y, h < pd ? dark : h > 1 - pl ? lite : base);
  }
}

function grassBase(px: Px, c: TileCtx): void {
  speckle(px, c, 11, P.g2, P.g3, P.g1, 0.045, 0.035);
  // two or three tufts per tile, placed per tile so the field never repeats
  const n = 1 + Math.floor(hash2(c.tx, c.ty, 5) * 3);
  for (let i = 0; i < n; i++) {
    const x = 2 + Math.floor(hash2(c.tx, c.ty, 20 + i) * 12);
    const y = 3 + Math.floor(hash2(c.tx, c.ty, 40 + i) * 11);
    px(x - 1, y, P.g3); px(x, y + 1, P.g3); px(x + 1, y, P.g3);
    px(x - 1, y - 1, P.g1); px(x + 1, y - 1, P.g1);
  }
}

const isWaterish = (g: Ground) => g === 'water';
const isPathish = (g: Ground) => g === 'path' || g === 'mat' || g === 'bridge';

function edgeDepth(c: TileCtx, side: number, i: number): number {
  return 1 + Math.floor(hash2(c.tx * 31 + side * 7 + i, c.ty * 17 + side, 3) * 2.2);
}

/** paint grass intruding over the borders of a tile whose neighbour is not like it */
function fringe(px: Px, c: TileCtx, like: (g: Ground) => boolean, ink: RGBA, inner: RGBA): void {
  const n = !like(c.at(0, -1)), s = !like(c.at(0, 1)), w = !like(c.at(-1, 0)), e = !like(c.at(1, 0));
  for (let i = 0; i < T; i++) {
    if (n) { const d = edgeDepth(c, 0, i); for (let k = 0; k < d; k++) px(i, k, ink); px(i, d, inner); }
    if (s) { const d = edgeDepth(c, 1, i); for (let k = 0; k < d; k++) px(i, T - 1 - k, ink); px(i, T - 1 - d, inner); }
    if (w) { const d = edgeDepth(c, 2, i); for (let k = 0; k < d; k++) px(k, i, ink); px(d, i, inner); }
    if (e) { const d = edgeDepth(c, 3, i); for (let k = 0; k < d; k++) px(T - 1 - k, i, ink); px(T - 1 - d, i, inner); }
  }
}

export function drawGround(b: PixelBuffer, ox: number, oy: number, g: Ground, c: TileCtx): void {
  const px: Px = (x, y, col) => { if (x >= 0 && y >= 0 && x < T && y < T) b.set(ox + x, oy + y, col); };
  const f = c.frame;
  switch (g) {
    case 'grass': grassBase(px, c); break;
    case 'flower': {
      grassBase(px, c);
      const cols: [RGBA, RGBA][] = [[P.white, P.gold2], [P.pink, P.gold1], [P.sky, P.white], [P.gold1, P.red]];
      for (let i = 0; i < 3; i++) {
        const x = 3 + Math.floor(hash2(c.tx, c.ty, 60 + i) * 10);
        const y = 3 + Math.floor(hash2(c.tx, c.ty, 70 + i) * 10);
        const [petal, mid] = cols[Math.floor(hash2(c.tx, c.ty, 80 + i) * cols.length)];
        const sway = (f + i) % 4 < 2 ? 0 : 1;
        px(x + sway, y - 1, petal); px(x - 1 + sway, y, petal); px(x + 1 + sway, y, petal); px(x + sway, y + 1, petal);
        px(x + sway, y, mid);
        px(x, y + 2, P.g4);
      }
      break;
    }
    case 'tall': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, P.t2);
      const rows = [5, 10, 15];
      rows.forEach((ry, ri) => {
        for (let bx = (ri % 2) * 2; bx < T; bx += 4) {
          const h = 4 + Math.floor(hash2(c.tx * T + bx, c.ty * 3 + ri, 9) * 2);
          const lean = ((f >> 1) + ri) % 2 === 0 ? 0 : 1;
          for (let k = 0; k <= h; k++) {
            const x = bx + (k > h / 2 ? lean : 0), y = ry - k;
            px(x, y, k === h ? P.t0 : k > h / 2 ? P.t1 : P.t3);
            px(x + 1, y, k === h ? P.t1 : k > h / 2 ? P.t2 : P.t3);
          }
          px(bx, ry + 1 > 15 ? 15 : ry + 1, P.t4);
          px(bx + 1, ry + 1 > 15 ? 15 : ry + 1, P.t4);
        }
      });
      break;
    }
    case 'path': {
      speckle(px, c, 21, P.d1, P.d2, P.d0, 0.07, 0.05);
      const nPeb = Math.floor(hash2(c.tx, c.ty, 22) * 3);
      for (let i = 0; i < nPeb; i++) {
        const x = 2 + Math.floor(hash2(c.tx, c.ty, 23 + i) * 12), y = 2 + Math.floor(hash2(c.tx, c.ty, 26 + i) * 12);
        px(x, y, P.d3); px(x + 1, y, P.d3); px(x, y - 1, P.d0);
      }
      fringe(px, c, (n) => isPathish(n) || n === 'sand' || n === 'plank', P.g2, P.d2);
      break;
    }
    case 'mat': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, P.fl1);
      for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) px(x, y, (y + x) % 4 < 2 ? P.redD : P.red);
      for (let x = 2; x < 14; x++) { px(x, 3, P.gold2); px(x, 12, P.gold3); }
      break;
    }
    case 'sand': {
      speckle(px, c, 31, P.s1, P.s2, P.s0, 0.06, 0.06);
      if (hash2(c.tx, c.ty, 33) < 0.18) {
        const x = 4 + Math.floor(hash2(c.tx, c.ty, 34) * 8), y = 4 + Math.floor(hash2(c.tx, c.ty, 35) * 8);
        px(x, y, P.pink); px(x + 1, y, P.white); px(x, y + 1, P.pinkD);
      }
      fringe(px, c, (n) => n === 'sand' || n === 'water' || isPathish(n) || n === 'plank' || n === 'cliff', P.g2, P.s2);
      break;
    }
    case 'water': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const deep = hash2(c.tx * T + x, c.ty * T + y, 41) < 0.04;
        px(x, y, deep ? P.w3 : P.w2);
      }
      for (let r = 0; r < 3; r++) {
        const y = 3 + r * 5;
        const x0 = (Math.floor(hash2(c.tx, c.ty * 3 + r, 42) * 16) + f * 2 + r * 3) % 16;
        for (let k = 0; k < 5; k++) px((x0 + k) % 16, y, k === 2 ? P.w0 : P.w1);
        px((x0 + 1) % 16, y + 1, P.w3); px((x0 + 3) % 16, y + 1, P.w3);
      }
      const n = !isWaterish(c.at(0, -1)), s = !isWaterish(c.at(0, 1)), w = !isWaterish(c.at(-1, 0)), e = !isWaterish(c.at(1, 0));
      const foamShift = f % 2;
      for (let i = 0; i < T; i++) {
        if (n) { const d = 1 + ((i + foamShift + c.tx) % 5 === 0 ? 1 : 0); for (let k = 0; k < d; k++) px(i, k, P.w0); px(i, d, P.w1); px(i, d + 1, P.w3); }
        if (s) { px(i, 15, P.w1); px(i, 14, (i + foamShift) % 4 === 0 ? P.w0 : P.w2); }
        if (w) { const d = 1 + ((i + foamShift) % 6 === 0 ? 1 : 0); for (let k = 0; k < d; k++) px(k, i, P.w0); px(d, i, P.w1); }
        if (e) { const d = 1 + ((i + foamShift) % 6 === 3 ? 1 : 0); for (let k = 0; k < d; k++) px(15 - k, i, P.w0); px(15 - d, i, P.w1); }
      }
      break;
    }
    case 'ledge': {
      grassBase(px, c);
      for (let x = 0; x < T; x++) {
        px(x, 9, P.g1);
        px(x, 10, P.g3);
        px(x, 11, P.d2); px(x, 12, P.d3);
        px(x, 13, P.g4);
        px(x, 14, P.g3);
        if (x % 5 === 2) px(x, 11, P.d1);
      }
      break;
    }
    case 'cliff': {
      // a raised plateau: its top is darker grass, and only the row facing us shows a rock face
      const face = c.at(0, 1) !== 'cliff';
      const sideW = c.at(-1, 0) !== 'cliff', sideE = c.at(1, 0) !== 'cliff';
      speckle(px, c, 53, P.g3, P.g4, P.g2, 0.06, 0.05);
      if (hash2(c.tx, c.ty, 54) < 0.3) {
        const x = 3 + Math.floor(hash2(c.tx, c.ty, 52) * 9), y = 3 + Math.floor(hash2(c.tx, c.ty, 55) * 7);
        px(x, y, P.r2); px(x + 1, y, P.r3); px(x, y - 1, P.r1);
      }
      const faceTop = face ? 5 : 16;
      if (face) {
        for (let y = faceTop; y < T; y++) for (let x = 0; x < T; x++) {
          const band = (y + Math.floor(hash2(c.tx * 4 + (x >> 2), c.ty, 51) * 3)) % 4;
          px(x, y, band === 0 ? P.r3 : band === 1 ? P.r1 : P.r2);
          if ((x + c.tx * 5) % 7 === 0 && y > faceTop + 1) px(x, y, P.r3);
        }
        for (let x = 0; x < T; x++) { px(x, faceTop - 1, P.g4); px(x, faceTop, P.r0); px(x, 15, P.r4); }
      }
      // plateau rims on open sides
      for (let y = 0; y < T; y++) {
        if (sideW) { px(0, y, y >= faceTop ? P.r4 : P.r3); px(1, y, y >= faceTop ? P.r3 : P.g4); }
        if (sideE) { px(15, y, y >= faceTop ? P.r4 : P.r3); px(14, y, y >= faceTop ? P.r3 : P.g4); }
      }
      if (c.at(0, -1) !== 'cliff') for (let x = 0; x < T; x++) { px(x, 0, P.g4); }
      break;
    }
    case 'cave': {
      speckle(px, c, 61, P.c1, P.c2, P.c0, 0.08, 0.04);
      if (hash2(c.tx, c.ty, 62) < 0.25) {
        const x = 3 + Math.floor(hash2(c.tx, c.ty, 63) * 10), y = 3 + Math.floor(hash2(c.tx, c.ty, 64) * 10);
        px(x, y, P.c3); px(x + 1, y, P.c2); px(x, y - 1, P.c0);
      }
      break;
    }
    case 'cavewall': {
      const faceVisible = c.at(0, 1) !== 'cavewall';
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const h = hash2(c.tx * T + x, c.ty * T + y, 65);
        px(x, y, h < 0.1 ? P.c4 : h > 0.92 ? P.c2 : P.c3);
      }
      if (faceVisible) {
        for (let y = 6; y < T; y++) for (let x = 0; x < T; x++) {
          const streak = (x + Math.floor(hash2(c.tx * T + x, c.ty, 66) * 3)) % 4 === 0;
          px(x, y, y === 6 ? P.c1 : streak ? P.c3 : P.c2);
        }
        for (let x = 0; x < T; x++) px(x, 15, P.c4);
      }
      if (c.at(0, -1) !== 'cavewall' && c.at(0, -1) !== 'void') for (let x = 0; x < T; x++) px(x, 0, P.c2);
      break;
    }
    case 'plank': case 'bridge': {
      const vertical = g === 'bridge' && (c.at(0, -1) === 'bridge' || c.at(0, 1) === 'bridge');
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const a = vertical ? x : y, bnd = vertical ? y : x;
        const board = Math.floor(a / 4);
        const end = Math.floor(hash2(c.tx * 4 + board, c.ty, 71) * 16);
        let col = a % 4 === 3 ? P.wd3 : a % 4 === 0 ? P.wd0 : P.wd1;
        if (bnd === end && a % 4 !== 3) col = P.wd3;
        if (a % 4 === 1 && (bnd === 2 || bnd === 13)) col = P.wd4;
        px(x, y, col);
      }
      if (g === 'bridge' && !vertical) for (let x = 0; x < T; x++) { px(x, 0, P.wd4); px(x, 15, P.wd4); }
      break;
    }
    case 'floor': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const board = Math.floor((c.tx * T + x) / 4);
        const end = Math.floor(hash2(board, c.ty, 81) * 16);
        let col = (x % 4 === 3) ? P.fl3 : board % 2 ? P.fl0 : P.fl1;
        if (y === end && x % 4 !== 3) col = P.fl2;
        px(x, y, col);
      }
      break;
    }
    case 'wall': {
      const face = c.at(0, 1) !== 'wall' && c.at(0, 1) !== 'void';
      if (!face) {
        for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (x + y) % 7 === 0 ? P.ink3 : P.ink2);
        break;
      }
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        let col = x % 4 === 0 ? P.wl2 : P.wl1;
        if (y >= 11) col = y === 11 ? P.wd1 : y === 15 ? P.wd4 : (x % 8 === 0 ? P.wd3 : P.wd2);
        if (y === 0) col = P.wl3;
        px(x, y, col);
      }
      break;
    }
    case 'window': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        let col = x % 4 === 0 ? P.wl2 : P.wl1;
        if (y >= 11) col = y === 11 ? P.wd1 : y === 15 ? P.wd4 : (x % 8 === 0 ? P.wd3 : P.wd2);
        if (y === 0) col = P.wl3;
        px(x, y, col);
      }
      for (let y = 2; y < 10; y++) for (let x = 3; x < 13; x++) {
        const frame = y === 2 || y === 9 || x === 3 || x === 12 || x === 7 || x === 8;
        px(x, y, frame ? P.wd2 : y < 5 ? P.w1 : P.w2);
      }
      px(4, 3, P.w0); px(5, 3, P.w0); px(4, 4, P.w0);
      for (let x = 2; x < 14; x++) px(x, 10, P.wd1);
      break;
    }
    case 'stairs': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const step = Math.floor(y / 4);
        px(x, y, y % 4 === 3 ? P.wd4 : step % 2 ? P.wd1 : P.wd0);
        if (x === 0 || x === 15) px(x, y, P.wd3);
      }
      break;
    }
    case 'void': for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, P.black); break;
    case 'rug': {
      const n = c.at(0, -1) !== 'rug', s = c.at(0, 1) !== 'rug', w = c.at(-1, 0) !== 'rug', e = c.at(1, 0) !== 'rug';
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        let col = ((c.tx * T + x) + (c.ty * T + y)) % 6 < 3 ? P.red : P.redD;
        if ((n && y < 2) || (s && y > 13) || (w && x < 2) || (e && x > 13)) col = P.gold2;
        if ((n && y === 2) || (s && y === 13) || (w && x === 2) || (e && x === 13)) col = P.gold3;
        px(x, y, col);
      }
      break;
    }
    case 'stone': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const edge = x % 8 === 7 || y % 8 === 7;
        const alt = ((c.tx * 2 + (x >> 3)) + (c.ty * 2 + (y >> 3))) % 2;
        px(x, y, edge ? P.r3 : alt ? P.r1 : P.r0);
      }
      break;
    }
    case 'marsh': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const h = hash2(c.tx * T + x, c.ty * T + y, 91);
        px(x, y, h < 0.07 ? P.t4 : h > 0.95 ? P.w1 : mix(P.t3, P.w4, 0.45));
      }
      const x0 = (Math.floor(hash2(c.tx, c.ty, 92) * 12) + f) % 14;
      px(x0, 7, P.w1); px(x0 + 1, 7, P.w0); px(x0 + 2, 7, P.w1);
      break;
    }
    case 'lava': {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const v = Math.sin((c.tx * T + x) * 0.5 + f * 0.8) + Math.cos((c.ty * T + y) * 0.45 - f * 0.6);
        px(x, y, v > 1.1 ? P.gold0 : v > 0.2 ? P.gold1 : v > -0.7 ? hex2('#f07a3a') : hex2('#c0402e'));
      }
      break;
    }
    case 'ash': speckle(px, c, 95, hex2('#8c7f86'), hex2('#6c6070'), hex2('#ac9fa2'), 0.08, 0.05); break;
  }
}

const hexCache = new Map<string, RGBA>();
function hex2(s: string): RGBA {
  let v = hexCache.get(s);
  if (v === undefined) { v = (parseInt(s.slice(1), 16) << 8 | 255) >>> 0; hexCache.set(s, v); }
  return v;
}

// ---------------------------------------------------------------- props

export interface PropSprite { buf: PixelBuffer; ox: number; oy: number } // offset from the tile's top-left

function circleShade(b: PixelBuffer, cx: number, cy: number, r: number, ramp: RGBA[], salt: number, lx = -0.6, ly = -0.75): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1) continue;
    const nz = Math.sqrt(1 - d2);
    const lit = dx * lx + dy * ly + nz * 0.55;
    const n = hash2(x, y, salt) * 0.35;
    const v = lit + n - 0.15;
    b.set(x, y, v > 0.75 ? ramp[0] : v > 0.35 ? ramp[1] : v > -0.05 ? ramp[2] : ramp[3]);
  }
}

function groundShadow(b: PixelBuffer, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) b.blend(x, y, 0x1e1a3050);
  }
}

export function makeProp(kind: PropKind, variant: number, at?: (dx: number, dy: number) => PropKind | null): PropSprite {
  switch (kind) {
    case 'tree': {
      const b = new PixelBuffer(16, 26);
      groundShadow(b, 8, 23.5, 7, 2.5);
      // trunk
      for (let y = 17; y < 24; y++) for (let x = 6; x < 10; x++) b.set(x, y, x === 6 ? P.bark0 : x === 9 ? P.bark2 : P.bark1);
      b.set(5, 23, P.bark1); b.set(10, 23, P.bark2);
      const leaves = [P.l0, P.l1, P.l2, P.l3];
      const wob = variant % 3;
      circleShade(b, 8, 10, 7.6, leaves, 101 + variant);
      circleShade(b, 4.5 + wob * 0.3, 12.5, 4.2, leaves, 102 + variant);
      circleShade(b, 11.5, 12.5 - wob * 0.4, 4.2, leaves, 103 + variant);
      circleShade(b, 8, 5.5, 4.5, leaves, 104 + variant);
      // leaf clusters
      for (let i = 0; i < 7; i++) {
        const x = 3 + Math.floor(hash2(variant, i, 105) * 10), y = 3 + Math.floor(hash2(variant, i, 106) * 11);
        if (b.alpha(x, y) && b.alpha(x + 1, y + 1)) { b.set(x, y, y < 9 ? P.l0 : P.l2); b.set(x + 1, y + 1, P.l3); }
      }
      b.outline(P.l5);
      for (let y = 17; y < 24; y++) { b.set(5, y, b.alpha(5, y) && y > 21 ? P.bark2 : b.get(5, y)); }
      return { buf: b, ox: 0, oy: -10 };
    }
    case 'pine': {
      const b = new PixelBuffer(16, 28);
      groundShadow(b, 8, 25.5, 6, 2);
      for (let y = 20; y < 26; y++) for (let x = 7; x < 9; x++) b.set(x, y, x === 7 ? P.bark1 : P.bark2);
      const tiers = [[3, 6, 3.5], [8, 12, 5.5], [13, 19, 7.2]];
      for (const [top, bot, half] of tiers) {
        for (let y = top; y <= bot; y++) {
          const t = (y - top) / (bot - top);
          const hw = 1 + (half - 1) * t;
          for (let x = Math.floor(8 - hw); x <= Math.ceil(8 + hw) - 1; x++) {
            const side = (x + 0.5 - 8) / hw;
            b.set(x, y, side < -0.35 ? P.l2 : side < 0.3 ? P.l3 : P.l4);
            if (y === bot && (x % 2 === 0)) b.set(x, y, P.l4);
          }
        }
      }
      b.set(8, 1, P.l2); b.set(7, 2, P.l2); b.set(8, 2, P.l3);
      b.outline(P.l5);
      return { buf: b, ox: 0, oy: -12 };
    }
    case 'bush': {
      const b = new PixelBuffer(16, 16);
      groundShadow(b, 8, 14, 7, 2);
      const leaves = [P.l0, P.l1, P.l2, P.l3];
      circleShade(b, 5, 9.5, 4.5, leaves, 111 + variant);
      circleShade(b, 11, 9.5, 4.5, leaves, 112 + variant);
      circleShade(b, 8, 7, 5, leaves, 113 + variant);
      if (variant % 3 === 0) for (const [x, y] of [[5, 8], [10, 6], [9, 11]]) { b.set(x, y, P.red); b.set(x, y - 1, P.redL); }
      b.outline(P.l5);
      return { buf: b, ox: 0, oy: 0 };
    }
    case 'rock': {
      const b = new PixelBuffer(16, 16);
      groundShadow(b, 8, 13.5, 7, 2);
      const ramp = [P.r0, P.r1, P.r2, P.r3];
      circleShade(b, 8, 9, 6, ramp, 121 + variant, -0.5, -0.8);
      circleShade(b, 5, 10, 4, ramp, 122 + variant, -0.5, -0.8);
      for (let x = 2; x < 14; x++) if (b.alpha(x, 13)) b.set(x, 13, P.r3);
      b.set(9, 7, P.r3); b.set(10, 8, P.r3); b.set(10, 9, P.r2);
      b.outline(P.r4);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'fence': {
      const b = new PixelBuffer(16, 18);
      const left = at?.(-1, 0) === 'fence', right = at?.(1, 0) === 'fence';
      const rail = (x0: number, x1: number) => {
        for (let x = x0; x < x1; x++) { b.set(x, 7, P.wd1); b.set(x, 8, P.wd3); b.set(x, 12, P.wd1); b.set(x, 13, P.wd3); }
      };
      if (left) rail(0, 7);
      if (right) rail(9, 16);
      for (let y = 3; y < 17; y++) { b.set(6, y, P.wd1); b.set(7, y, P.wd2); b.set(8, y, P.wd3); }
      b.set(6, 3, P.wd0); b.set(7, 2, P.wd0);
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'sign': {
      const b = new PixelBuffer(16, 18);
      groundShadow(b, 8, 16, 5, 1.5);
      for (let y = 10; y < 16; y++) { b.set(7, y, P.wd2); b.set(8, y, P.wd3); }
      for (let y = 3; y < 11; y++) for (let x = 2; x < 14; x++) b.set(x, y, y === 3 ? P.wd0 : y === 10 ? P.wd3 : P.wd1);
      for (let x = 4; x < 12; x += 1) if (x % 3 !== 0) { b.set(x, 5, P.wd3); b.set(x, 7, P.wd3); }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'lamp': {
      const b = new PixelBuffer(16, 30);
      groundShadow(b, 8, 28, 4, 1.5);
      for (let y = 10; y < 28; y++) { b.set(7, y, P.ink3); b.set(8, y, P.ink2); }
      for (let x = 5; x < 11; x++) b.set(x, 27, P.ink2);
      // lantern head
      for (let y = 3; y < 10; y++) for (let x = 5; x < 11; x++) b.set(x, y, (y === 3 || y === 9) ? P.ink2 : (x === 5 || x === 10) ? P.ink2 : y < 6 ? P.gold0 : P.gold1);
      b.set(7, 2, P.ink2); b.set(8, 2, P.ink2); b.set(6, 2, P.ink3); b.set(9, 2, P.ink3);
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -14 };
    }
    case 'crate': {
      const b = new PixelBuffer(16, 16);
      for (let y = 2; y < 15; y++) for (let x = 2; x < 14; x++) {
        const border = x === 2 || x === 13 || y === 2 || y === 14;
        const diag = x - 2 === y - 2 || 13 - x === y - 2;
        b.set(x, y, border ? P.wd2 : diag ? P.wd2 : y < 5 ? P.wd0 : P.wd1);
      }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -1 };
    }
    case 'barrel': {
      const b = new PixelBuffer(16, 16);
      for (let y = 2; y < 15; y++) {
        const bulge = y > 4 && y < 12 ? 1 : 0;
        for (let x = 4 - bulge; x < 12 + bulge; x++) {
          const hoop = y === 4 || y === 11;
          b.set(x, y, hoop ? P.ink3 : x < 6 ? P.wd0 : x > 9 ? P.wd2 : P.wd1);
        }
      }
      for (let x = 5; x < 11; x++) b.set(x, 2, P.wd3);
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -1 };
    }
    case 'deadtree': {
      const b = new PixelBuffer(16, 24);
      groundShadow(b, 8, 22, 5, 1.5);
      for (let y = 8; y < 22; y++) { b.set(7, y, hex2('#6a5a5e')); b.set(8, y, hex2('#4a3e44')); }
      const twig = [[6, 10], [5, 9], [4, 8], [9, 12], [10, 11], [11, 10], [12, 9], [7, 7], [8, 6], [6, 5], [9, 5], [10, 4]];
      for (const [x, y] of twig) b.set(x, y, hex2('#5a4c52'));
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -8 };
    }
    case 'reed': {
      const b = new PixelBuffer(16, 20);
      for (let i = 0; i < 5; i++) {
        const x = 3 + i * 2 + (i % 2), h = 9 + ((i * 7) % 5);
        for (let y = 19 - h; y < 19; y++) b.set(x, y, y < 19 - h + 3 ? P.d3 : P.t3);
        b.set(x, 19 - h, P.d4); b.set(x, 19 - h + 1, P.d4);
      }
      return { buf: b, ox: 0, oy: -4 };
    }
    case 'crystal': {
      const b = new PixelBuffer(16, 18);
      groundShadow(b, 8, 16, 5, 1.5);
      const shards: [number, number, number][] = [[8, 4, 3], [5, 8, 2], [11, 9, 2]];
      for (const [cx, top, hw] of shards) {
        for (let y = top; y < 16; y++) {
          const w = Math.min(hw, (y - top) * 0.8 + 0.5);
          for (let x = Math.floor(cx - w); x < cx + w; x++) b.set(x, y, x < cx ? hex2('#b8f0ff') : hex2('#6cc8ea'));
        }
        b.set(cx - 1, top + 2, P.white);
      }
      b.outline(hex2('#2e5a8a'));
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'bed': {
      const b = new PixelBuffer(16, 26);
      for (let y = 2; y < 25; y++) for (let x = 1; x < 15; x++) b.set(x, y, P.wd2);
      for (let y = 3; y < 9; y++) for (let x = 2; x < 14; x++) b.set(x, y, P.white); // pillow
      for (let x = 3; x < 13; x++) b.set(x, 8, P.paper3);
      for (let y = 10; y < 24; y++) for (let x = 2; x < 14; x++) b.set(x, y, (y - 10) % 5 === 0 ? P.skyD : (x + y) % 6 < 3 ? P.sky : hex2('#7ab4f0'));
      for (let x = 2; x < 14; x++) b.set(x, 10, P.skyD);
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -10 };
    }
    case 'table': {
      const b = new PixelBuffer(16, 18);
      const left = at?.(-1, 0) === 'table', right = at?.(1, 0) === 'table';
      const x0 = left ? 0 : 1, x1 = right ? 16 : 15;
      for (let y = 2; y < 11; y++) for (let x = x0; x < x1; x++) b.set(x, y, y === 2 ? P.wd0 : y === 10 ? P.wd3 : P.wd1);
      if (!left) for (let y = 11; y < 17; y++) { b.set(2, y, P.wd3); b.set(3, y, P.wd2); }
      if (!right) for (let y = 11; y < 17; y++) { b.set(12, y, P.wd3); b.set(13, y, P.wd2); }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'lanterntable': {
      const b = makeProp('table', 0, at).buf.clone();
      const lan = (x: number) => { for (let y = 0; y < 6; y++) for (let i = 0; i < 4; i++) b.set(x + i, y, y === 0 || y === 5 || i === 0 || i === 3 ? P.ink2 : y < 3 ? P.gold0 : P.gold1); };
      lan(1); lan(6); lan(11);
      return { buf: b, ox: 0, oy: -4 };
    }
    case 'shelf': {
      const b = new PixelBuffer(16, 26);
      for (let y = 0; y < 25; y++) for (let x = 1; x < 15; x++) b.set(x, y, P.wd3);
      const books = [P.red, P.sky, P.gold2, P.g2, hex2('#9068cc'), P.pink, P.wl1];
      for (const sy of [3, 11, 19]) {
        for (let x = 2; x < 14; x++) {
          const c = books[Math.floor(hash2(x, sy, 131 + variant) * books.length)];
          const h = 4 + Math.floor(hash2(x, sy, 132 + variant) * 3);
          for (let y = sy + 6 - h; y < sy + 6; y++) b.set(x, y, c);
        }
        for (let x = 1; x < 15; x++) b.set(x, sy + 6, P.wd2);
      }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -10 };
    }
    case 'plant': {
      const b = new PixelBuffer(16, 22);
      for (let y = 14; y < 21; y++) for (let x = 4; x < 12; x++) b.set(x, y, y === 14 ? P.redL : x < 6 ? P.redL : x > 9 ? P.redD : P.red);
      const leaves = [P.l0, P.l1, P.l2, P.l3];
      circleShade(b, 8, 9, 5, leaves, 141 + variant);
      circleShade(b, 5, 11, 3.2, leaves, 142 + variant);
      circleShade(b, 11, 11, 3.2, leaves, 143 + variant);
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -6 };
    }
    case 'counter': {
      const b = new PixelBuffer(16, 20);
      const left = at?.(-1, 0) === 'counter', right = at?.(1, 0) === 'counter';
      for (let y = 2; y < 19; y++) for (let x = left ? 0 : 1; x < (right ? 16 : 15); x++) {
        b.set(x, y, y < 6 ? (y === 2 ? P.wl0 : P.wl1) : y === 6 ? P.wd3 : (x % 4 === 0 ? P.wd2 : P.wd1));
      }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -4 };
    }
    case 'hearth': {
      const b = new PixelBuffer(16, 26);
      for (let y = 0; y < 25; y++) for (let x = 0; x < 16; x++) b.set(x, y, (Math.floor(y / 4) + (x >> 2)) % 2 ? P.r2 : P.r1);
      for (let y = 12; y < 24; y++) for (let x = 3; x < 13; x++) b.set(x, y, P.black);
      for (let y = 16; y < 24; y++) for (let x = 4; x < 12; x++) {
        const v = Math.sin(x * 1.7 + variant) + (24 - y) * 0.35;
        if (v > 1.2) b.set(x, y, y > 20 ? P.gold1 : hex2('#f07a3a'));
      }
      for (let x = 0; x < 16; x++) { b.set(x, 0, P.r3); b.set(x, 10, P.r3); b.set(x, 11, P.wd2); }
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -10 };
    }
    case 'kinbox': {
      const b = new PixelBuffer(16, 26);
      for (let y = 2; y < 25; y++) for (let x = 2; x < 14; x++) b.set(x, y, x < 4 ? P.wd1 : x > 11 ? P.wd3 : P.wd2);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        const x0 = 4 + c * 4, y0 = 4 + r * 6;
        for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 3; x++) b.set(x, y, (r + c) % 2 ? P.gold1 : hex2('#8ee6ec'));
      }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -10 };
    }
    case 'basin': {
      const b = new PixelBuffer(16, 20);
      for (let y = 12; y < 19; y++) for (let x = 5; x < 11; x++) b.set(x, y, x < 7 ? P.r0 : P.r1);
      for (let y = 6; y < 12; y++) {
        const hw = 7 - (y - 6) * 0.6;
        for (let x = Math.floor(8 - hw); x < 8 + hw; x++) b.set(x, y, y === 6 ? (x % 2 ? P.gold0 : hex2('#8ee6ec')) : P.r1);
      }
      for (let x = 2; x < 14; x++) b.set(x, 6, x % 3 ? hex2('#b8f6f0') : P.white);
      b.outline(P.ink2);
      return { buf: b, ox: 0, oy: -4 };
    }
    case 'chair': {
      const b = new PixelBuffer(16, 18);
      for (let y = 2; y < 9; y++) for (let x = 4; x < 12; x++) b.set(x, y, y === 2 ? P.wd0 : P.wd2);
      for (let y = 9; y < 12; y++) for (let x = 3; x < 13; x++) b.set(x, y, P.wd1);
      for (let y = 12; y < 17; y++) { b.set(4, y, P.wd3); b.set(11, y, P.wd3); }
      b.outline(P.wd4);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'planter': {
      const b = new PixelBuffer(16, 18);
      for (let y = 9; y < 17; y++) for (let x = 1; x < 15; x++) b.set(x, y, y === 9 ? P.wd0 : x % 5 === 0 ? P.wd3 : P.wd2);
      const leaves = [P.l0, P.l1, P.l2, P.l3];
      circleShade(b, 5, 7, 3.5, leaves, 151 + variant);
      circleShade(b, 11, 7, 3.5, leaves, 152 + variant);
      circleShade(b, 8, 5, 3.5, leaves, 153 + variant);
      const flower = [P.pink, P.gold1, P.white, P.sky][variant % 4];
      b.set(6, 4, flower); b.set(10, 5, flower); b.set(8, 2, flower);
      b.outline(P.ink);
      return { buf: b, ox: 0, oy: -2 };
    }
    case 'stalag': {
      const b = new PixelBuffer(16, 20);
      for (let y = 2; y < 18; y++) {
        const w = Math.max(1, (y - 2) * 0.4);
        for (let x = Math.floor(8 - w); x < 8 + w; x++) b.set(x, y, x < 8 ? P.c1 : P.c2);
      }
      b.outline(P.c4);
      return { buf: b, ox: 0, oy: -4 };
    }
  }
}

/** props that block movement */
export function propSolid(k: PropKind): boolean {
  return k !== 'reed';
}
