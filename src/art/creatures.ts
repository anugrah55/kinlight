// Kin portraits, 48x48, drawn by code. Each species has its own little painting routine built from a
// shared toolkit: shaded ellipses lit from the upper left, polygons, flames, leaves, horns and big eyes.
// Kin face left; the battle screen mirrors the player's side.
import { PixelBuffer, type RGBA, hex, light, shade, parts, rgba } from '../engine/pixel.ts';
import { hash2 } from '../../shared/rng.ts';
import { P } from './palette.ts';

export const KS = 48;

type Ramp = RGBA[]; // highlight, light, base, shadow, deep

export function ramp(base: string | RGBA): Ramp {
  const b = typeof base === 'string' ? hex(base) : base;
  return [light(b, 0.5), light(b, 0.24), b, shade(b, 0.26), shade(b, 0.5)];
}

const FIRE = [hex('#c8402e'), hex('#f07a3a'), hex('#ffb347'), hex('#ffe9a0')];
const INK = P.ink;

const LX = -0.498, LY = -0.647, LZ = 0.578;

function lumIndex(lum: number, x: number, y: number): number {
  const l = lum + ((x + y) & 1 ? 0.035 : -0.035);
  return l > 0.88 ? 0 : l > 0.62 ? 1 : l > 0.1 ? 2 : l > -0.38 ? 3 : 4;
}

interface Mask { keep?: boolean; under?: boolean }

class Painter {
  readonly b = new PixelBuffer(KS, KS);

  private ok(x: number, y: number, m: Mask): boolean {
    if (!this.b.inside(x, y)) return false;
    if (m.keep && !this.b.alpha(x, y)) return false;
    if (m.under && this.b.alpha(x, y)) return false;
    return true;
  }

  px(x: number, y: number, c: RGBA): void {
    x = Math.round(x); y = Math.round(y);
    if (this.b.inside(x, y)) this.b.set(x, y, c);
  }

  /** paint only where something is already painted */
  pxOn(x: number, y: number, c: RGBA): void {
    x = Math.round(x); y = Math.round(y);
    if (this.b.inside(x, y) && this.b.alpha(x, y)) this.b.set(x, y, c);
  }

  ell(cx: number, cy: number, rx: number, ry: number, r: Ramp, m: Mask & { flat?: number } = {}): void {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1 || !this.ok(x, y, m)) continue;
        if (m.flat !== undefined) { this.b.set(x, y, r[m.flat]); continue; }
        const nz = Math.sqrt(1 - d);
        this.b.set(x, y, r[lumIndex(LX * dx + LY * dy + LZ * nz, x, y)]);
      }
    }
  }

  /** apply the ellipse's lighting to what is already painted (mosaics, split colours) */
  relight(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1 || !this.b.inside(x, y) || !this.b.alpha(x, y)) continue;
        const i = lumIndex(LX * dx + LY * dy + LZ * Math.sqrt(1 - d), x, y);
        const c = this.b.get(x, y);
        if (i === 0) this.b.set(x, y, light(c, 0.3));
        else if (i === 1) this.b.set(x, y, light(c, 0.12));
        else if (i === 3) this.b.set(x, y, shade(c, 0.22));
        else if (i === 4) this.b.set(x, y, shade(c, 0.42));
      }
    }
  }

  disc(cx: number, cy: number, rad: number, c: RGBA, m: Mask = {}): void {
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= rad * rad && this.ok(x, y, m)) this.b.set(x, y, c);
      }
    }
  }

  /** filled polygon, shaded top-left to bottom-right */
  poly(pts: [number, number][], r: Ramp, m: Mask & { flat?: number } = {}): void {
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (const [x, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    const hgt = Math.max(1, maxY - minY), wid = Math.max(1, maxX - minX);
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const yc = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= yc && y1 > yc) || (y1 <= yc && y0 > yc)) xs.push(x0 + ((yc - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) {
          if (!this.ok(x, y, m)) continue;
          if (m.flat !== undefined) { this.b.set(x, y, r[m.flat]); continue; }
          const t = (y - minY) / hgt, u = (x - minX) / wid;
          this.b.set(x, y, r[lumIndex(0.95 - t * 0.85 - u * 0.4, x, y)]);
        }
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGBA, w = 1, m: Mask = {}): void {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (w <= 1) { if (this.ok(Math.round(x), Math.round(y), m)) this.b.set(Math.round(x), Math.round(y), c); }
      else this.disc(x, y, w / 2, c, m);
    }
  }

  /** quadratic curve */
  curve(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, c: RGBA, w = 1, m: Mask = {}): void {
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
      const x = a * x0 + b * cx + d * x1, y = a * y0 + b * cy + d * y1;
      if (w <= 1) { if (this.ok(Math.round(x), Math.round(y), m)) this.b.set(Math.round(x), Math.round(y), c); }
      else this.disc(x, y, w / 2, c, m);
    }
  }

  /** a tapered stroke along a curve, shaded along its length (tails, horns, tentacles) */
  stroke(pts: [number, number][], w0: number, w1: number, colors: RGBA[], m: Mask = {}): void {
    const segs: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let k = 0; k < n; k++) segs.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    segs.push(pts[pts.length - 1]);
    segs.forEach(([x, y], i) => {
      const t = i / Math.max(1, segs.length - 1);
      const c = colors[Math.min(colors.length - 1, Math.floor(t * colors.length))];
      this.disc(x, y, (w0 + (w1 - w0) * t) / 2, c, m);
    });
  }

  flame(cx: number, by: number, h: number, w: number, colors = FIRE): void {
    for (let y = Math.floor(by - h); y <= by; y++) {
      const s = (y - (by - h)) / h;
      const hw = w * Math.pow(Math.max(0, s), 0.55) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 3)));
      const lean = (1 - s) * (1 - s) * 1.2;
      for (let x = Math.floor(cx - hw - 2); x <= Math.ceil(cx + hw + 2); x++) {
        const d = Math.abs(x + 0.5 - (cx + lean));
        if (d > hw) continue;
        const k = d / Math.max(0.5, hw);
        let i = 0;
        if (s > 0.25 && k < 0.7) i = 1;
        if (s > 0.45 && k < 0.45) i = 2;
        if (s > 0.62 && k < 0.22) i = 3;
        this.px(x, y, colors[i]);
      }
    }
  }

  /** a leaf from (x0,y0) to the tip (x1,y1) */
  leaf(x0: number, y0: number, x1: number, y1: number, width: number, r: Ramp, vein = true): void {
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let y = Math.floor(Math.min(y0, y1) - width - 1); y <= Math.ceil(Math.max(y0, y1) + width + 1); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - width - 1); x <= Math.ceil(Math.max(x0, x1) + width + 1); x++) {
        const px = x + 0.5 - x0, py = y + 0.5 - y0;
        const t = (px * ux + py * uy) / len;
        if (t < 0 || t > 1) continue;
        const side = px * -uy + py * ux;
        const hw = width * Math.sin(Math.PI * Math.pow(t, 0.8));
        if (Math.abs(side) > hw) continue;
        const c = vein && Math.abs(side) < 0.5 && t > 0.1 && t < 0.85 ? r[3] : side < 0 ? r[1] : r[2];
        this.px(x, y, c);
      }
    }
  }

  /** part of a ring: horns, curled tails; colours run from the start angle to the end */
  ring(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number, colors: RGBA[]): void {
    for (let y = Math.floor(cy - r1 - 1); y <= Math.ceil(cy + r1 + 1); y++) {
      for (let x = Math.floor(cx - r1 - 1); x <= Math.ceil(cx + r1 + 1); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d < r0 || d > r1) continue;
        let a = Math.atan2(dy, dx);
        while (a < a0) a += Math.PI * 2;
        if (a > a1) continue;
        const t = (a - a0) / (a1 - a0);
        const ci = Math.min(colors.length - 1, Math.floor(t * colors.length));
        const edge = (d - r0) / (r1 - r0);
        this.px(x, y, edge > 0.7 ? shade(colors[ci], 0.18) : edge < 0.3 ? light(colors[ci], 0.15) : colors[ci]);
      }
    }
  }

  eye(x: number, y: number, size = 3, o: { color?: RGBA; kind?: 'round' | 'happy' | 'sleepy' | 'fierce' | 'glow' | 'dot'; shine?: boolean } = {}): void {
    const c = o.color ?? INK;
    const kind = o.kind ?? 'round';
    if (kind === 'happy') {
      this.px(x - 1, y + 1, c); this.px(x, y, c); this.px(x + 1, y, c); this.px(x + 2, y + 1, c);
      return;
    }
    if (kind === 'sleepy') {
      for (let i = -1; i <= size - 2; i++) this.px(x + i, y + 1, c);
      this.px(x - 1, y, c);
      return;
    }
    if (kind === 'dot') { this.px(x, y, c); this.px(x, y + 1, c); return; }
    const w = size >= 4 ? 3 : 2, h = size + 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if ((j === 0 || j === h - 1) && (i === 0 || i === w - 1) && size >= 4) continue;
      this.px(x + i, y + j, c);
    }
    if (o.shine !== false) {
      this.px(x, y + (size >= 4 ? 1 : 0), P.white);
      if (size >= 4) this.px(x + 1, y + 1, P.white);
    }
    if (kind === 'fierce') { this.px(x - 1, y - 1, INK); this.px(x, y - 1, INK); this.px(x + 1, y - 2, INK); this.px(x + 2, y - 2, INK); }
    if (kind === 'glow') { this.px(x + w - 1, y + h - 1, light(c, 0.5)); }
  }

  blush(x: number, y: number): void {
    const c = hex('#f4a0a8');
    this.pxOn(x, y, c); this.pxOn(x + 1, y, c);
  }

  spots(cx: number, cy: number, rx: number, ry: number, n: number, c: RGBA, seed: number, size = 1): void {
    for (let k = 0; k < n; k++) {
      const a = hash2(k, seed, 1) * Math.PI * 2, rr = Math.sqrt(hash2(k, seed, 2));
      const x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr;
      if (size <= 1) this.pxOn(x, y, c);
      else this.disc(x, y, size / 2, c, { keep: true });
    }
  }

  spark(x: number, y: number, c: RGBA = hex('#fff6a0')): void {
    this.px(x, y, c); this.px(x - 1, y, c); this.px(x + 1, y, c); this.px(x, y - 1, c); this.px(x, y + 1, c);
  }

  /** stubby leg seen from the side, with a darker hoof or paw at the bottom */
  leg(x: number, y0: number, y1: number, w: number, r: Ramp, foot?: RGBA): void {
    for (let y = y0; y <= y1; y++) for (let i = 0; i < w; i++) {
      const c = foot && y >= y1 - 1 ? foot : i === 0 ? r[1] : i === w - 1 ? r[3] : r[2];
      this.px(x + i, y, c);
    }
  }

  outline(): void {
    this.b.outline(INK);
  }
}

// ------------------------------------------------------------------------------------------------
const ART: Record<string, (p: Painter) => void> = {
  // ------------------------------------------------ ember lamb line
  embaa(p) {
    const wool = ramp('#f6ead6'), face = ramp('#6e4a48'), hoof = hex('#3a2a2c');
    p.leg(30, 38, 45, 3, face, hoof); p.leg(35, 38, 45, 3, face, hoof);
    p.ell(41, 32, 3.5, 3, wool);
    p.flame(43, 30, 6, 2.4);
    p.ell(30, 35, 11, 7.5, wool);
    p.ell(23, 29, 5, 4.5, wool); p.ell(29, 27.5, 5, 4.5, wool); p.ell(35, 28.5, 5, 4.5, wool); p.ell(39.5, 32, 4, 4, wool);
    p.leg(21, 39, 45, 3, face, hoof); p.leg(26, 39, 45, 3, face, hoof);
    p.flame(27, 26, 6, 2.6); p.flame(34, 27, 5, 2.3); p.flame(39, 29, 4, 2);
    p.ell(15.5, 31, 7, 6, face);
    p.ell(18, 25.5, 6.5, 4, wool);
    p.ell(21.5, 25.5, 2.4, 2.4, ramp('#f07a3a'));
    p.poly([[20, 29], [26, 28], [25, 32]], face);
    p.eye(12, 29, 3);
    p.blush(14, 33);
    p.px(9, 33, INK);
  },
  kilnram(p) {
    const wool = ramp('#4c4250'), face = ramp('#8a7470'), hoof = hex('#2a2028');
    p.leg(31, 38, 46, 4, face, hoof); p.leg(38, 38, 46, 4, face, hoof);
    p.flame(44, 30, 9, 3);
    p.ell(30, 32, 15, 10, wool);
    p.ell(22, 25, 6, 5, wool); p.ell(30, 23, 6, 5, wool); p.ell(38, 25, 6, 5, wool);
    p.line(22, 30, 26, 34, FIRE[1], 1, { keep: true }); p.line(26, 34, 24, 38, FIRE[1], 1, { keep: true });
    p.line(33, 29, 37, 33, FIRE[1], 1, { keep: true }); p.line(37, 33, 41, 32, FIRE[2], 1, { keep: true });
    p.leg(18, 38, 46, 4, face, hoof); p.leg(24, 39, 46, 4, face, hoof);
    p.flame(26, 22, 9, 3); p.flame(33, 21, 8, 2.8); p.flame(20, 24, 7, 2.6);
    p.ell(13, 27, 8, 7, face);
    p.ring(18, 21, 2.6, 6.6, -Math.PI * 1.1, Math.PI * 0.55, [hex('#7a2a2a'), hex('#c0402e'), hex('#f07a3a'), hex('#ffb347')]);
    p.eye(9, 25, 3, { kind: 'fierce' });
    p.px(6, 30, INK); p.px(7, 31, INK);
  },
  beaconram(p) {
    const wool = ramp('#f2d28a'), face = ramp('#c47a4c'), hoof = hex('#8a5a22');
    p.leg(32, 37, 46, 4, face, hoof); p.leg(40, 37, 46, 4, face, hoof);
    p.flame(45, 26, 12, 3);
    p.ell(30, 31, 17, 11, wool);
    p.ell(21, 23, 7, 6, wool); p.ell(30, 21, 7, 6, wool); p.ell(39, 24, 6, 5, wool);
    p.flame(22, 22, 10, 3.2); p.flame(29, 20, 11, 3.4); p.flame(36, 22, 9, 3);
    p.leg(17, 37, 46, 4, face, hoof); p.leg(24, 38, 46, 4, face, hoof);
    p.ell(12, 25, 8, 7, face);
    p.ring(17, 19, 2.6, 7, -Math.PI * 1.15, Math.PI * 0.55, [hex('#8a5a22'), hex('#c98a2c'), hex('#f2b544'), hex('#ffe9a0')]);
    p.poly([[9, 13], [12, 9], [15, 13], [12, 17]], ramp('#fff1b0'));
    p.px(12, 12, P.white); p.px(11, 13, P.white);
    p.line(12, 6, 12, 8, hex('#fff1b0')); p.line(5, 13, 7, 13, hex('#fff1b0')); p.line(17, 13, 19, 13, hex('#fff1b0'));
    p.eye(8, 23, 3, { kind: 'fierce' });
    p.px(5, 28, INK); p.px(6, 29, INK);
  },
  // ------------------------------------------------ tide narwhal line
  narlet(p) {
    const body = ramp('#5cb4e6'), belly = ramp('#eaf8ff');
    p.poly([[37, 34], [46, 28], [44, 34], [47, 40], [37, 38]], body);
    p.ell(25, 36, 13, 8.5, body);
    p.ell(23, 40, 10, 4, belly, { keep: true });
    p.spots(30, 31, 6, 3, 5, shade(hex('#5cb4e6'), 0.3), 7);
    p.ell(27, 42.5, 4.5, 2, ramp('#3e8fd2'));
    p.stroke([[13, 32], [9, 29], [5, 26]], 2.4, 1, [hex('#fff4d0'), hex('#e4c992')]);
    p.eye(15, 34, 3);
    p.blush(17, 37);
    p.px(11, 37, INK); p.px(12, 38, INK);
  },
  narwave(p) {
    const body = ramp('#3e8fd2'), belly = ramp('#e6f8ff');
    p.poly([[37, 30], [47, 22], [45, 31], [47, 39], [37, 35]], body);
    p.ell(25, 33, 16, 9, body);
    p.ell(23, 38, 12, 4, belly, { keep: true });
    p.poly([[22, 25], [28, 16], [35, 15], [33, 18], [30, 19], [31, 25]], ramp('#5cb4e6'));
    p.px(34, 15, P.white); p.px(33, 16, P.white); p.px(35, 16, P.white);
    p.ell(26, 41.5, 5, 2, ramp('#2e6cb4'));
    p.stroke([[11, 30], [6, 26], [1, 21]], 2.6, 1, [hex('#fff4d0'), hex('#e4c992'), hex('#fff4d0')]);
    p.eye(13, 30, 3, { kind: 'fierce' });
    p.px(9, 35, INK); p.px(10, 36, INK);
  },
  narvalor(p) {
    const body = ramp('#2e5aa4'), belly = ramp('#c8f0ff'), ice = ramp('#8ee6ec');
    p.poly([[38, 28], [48, 18], [46, 29], [48, 41], [38, 35]], body);
    p.ell(26, 32, 18, 11, body);
    p.ell(23, 38, 14, 5, belly, { keep: true });
    for (const [x, h] of [[18, 7], [24, 10], [30, 9], [36, 6]] as [number, number][]) p.poly([[x - 3, 24], [x, 24 - h], [x + 3, 24]], ice);
    p.ell(27, 42, 6, 2.5, ramp('#24467a'));
    p.stroke([[10, 27], [5, 21], [0, 14]], 3.2, 1, [hex('#e6f8ff'), hex('#8ee6ec'), hex('#e6f8ff'), hex('#8ee6ec')]);
    p.eye(12, 28, 3, { kind: 'fierce' });
    p.px(7, 34, INK); p.px(8, 35, INK);
    p.spark(44, 17, hex('#e6f8ff'));
  },
  // ------------------------------------------------ bloom capybara line
  sproutbara(p) {
    const fur = ramp('#b8875a'), dark = ramp('#8a6040');
    p.ell(36, 43, 3, 2.2, dark); p.ell(29, 43.5, 3, 2.2, dark);
    p.ell(29, 36, 13, 8, fur);
    p.ell(19, 44, 3, 2, dark); p.ell(24, 44, 3, 2, dark);
    p.ell(16, 33, 8.5, 6.5, fur);
    p.ell(10.5, 35.5, 4.5, 4, ramp('#a37650'));
    p.ell(20, 27.5, 2.2, 2, dark);
    p.px(7, 34, INK); p.px(7, 35, INK);
    p.eye(13, 31, 3, { kind: 'sleepy' });
    p.line(16, 27, 16, 22, P.l3);
    p.leaf(16, 23, 11, 20, 2.4, ramp('#74c45a'));
    p.leaf(16, 23, 21, 19, 2.4, ramp('#74c45a'));
  },
  bloombara(p) {
    const fur = ramp('#a8774c'), dark = ramp('#7c5232');
    p.ell(38, 43, 3.5, 2.5, dark); p.ell(31, 43.5, 3.5, 2.5, dark);
    p.ell(29, 34, 16, 10, fur);
    p.leaf(24, 27, 31, 21, 3, ramp('#6cbc5c')); p.leaf(33, 26, 40, 22, 3, ramp('#6cbc5c')); p.leaf(38, 29, 44, 27, 2.5, ramp('#4a9a52'));
    p.ell(18, 44, 3.5, 2.2, dark); p.ell(24, 44, 3.5, 2.2, dark);
    p.ell(14, 29, 9, 7.5, fur);
    p.ell(8, 32, 4.5, 4, ramp('#946642'));
    p.ell(18, 22.5, 2.3, 2, dark);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - 1.2;
      p.ell(14 + Math.cos(a) * 3.6, 18 + Math.sin(a) * 3, 2.6, 2.2, ramp('#f48fb1'));
    }
    p.disc(14, 18, 1.6, hex('#ffd56a'));
    p.px(5, 31, INK); p.px(5, 32, INK);
    p.eye(11, 27, 3, { kind: 'happy' });
    p.blush(12, 31);
  },
  grovebara(p) {
    const fur = ramp('#8a6040'), dark = ramp('#5a3c28'), rock = ramp('#9790ab');
    p.ell(40, 43, 4, 2.8, dark); p.ell(32, 43.5, 4, 2.8, dark);
    p.ell(28, 35, 19, 10, fur);
    p.ell(30, 26, 14, 6, rock);
    p.ell(30, 23.5, 12, 3.5, ramp('#4a9a52'), { keep: true });
    p.leg(29, 10, 22, 3, ramp('#805234'));
    p.ell(29, 10, 7.5, 6, ramp('#5cae5c')); p.ell(23.5, 14, 4.5, 4, ramp('#4a9a52')); p.ell(35, 14, 4.5, 4, ramp('#4a9a52'));
    p.spots(29, 10, 6, 5, 5, hex('#f48fb1'), 33);
    p.ell(17, 44, 4, 2.4, dark); p.ell(24, 44.5, 4, 2.4, dark);
    p.ell(12, 31, 9.5, 8, fur);
    p.ell(6, 34, 4.5, 4.5, ramp('#7a5236'));
    p.ell(16, 24, 2.4, 2, dark);
    p.px(3, 33, INK); p.px(3, 34, INK);
    p.eye(9, 29, 3, { kind: 'sleepy' });
  },
  // ------------------------------------------------ common kin
  nibbit(p) {
    const fur = ramp('#d9b38c'), pink = hex('#f4a0a8');
    p.ell(36.5, 36, 3.5, 3.5, ramp('#fff4e4'));
    p.ell(28, 38, 9, 7, fur);
    p.poly([[18, 26], [17, 12], [21, 10], [23, 25]], fur);
    p.poly([[22, 27], [25, 13], [29, 13], [27, 28]], fur);
    p.line(20, 24, 19, 14, pink); p.line(25, 25, 27, 16, pink);
    p.ell(19, 32, 8, 7, fur);
    p.ell(21.5, 44.5, 3, 1.8, ramp('#c09a74')); p.ell(30, 44.5, 3, 1.8, ramp('#c09a74'));
    p.eye(14, 29, 4);
    p.px(11, 33, pink); p.px(12, 33, pink);
    p.px(12, 35, P.white); p.px(13, 35, P.white); p.px(12, 36, P.white); p.px(13, 36, P.white);
    p.blush(15, 34);
  },
  burrowbit(p) {
    const fur = ramp('#b8946e'), stone = ramp('#9790ab');
    p.ell(37, 43, 5, 3, fur);
    p.ell(29, 35, 13, 10, fur);
    p.poly([[16, 22], [14, 6], [19, 4], [22, 21]], fur);
    p.poly([[21, 22], [25, 7], [30, 8], [26, 23]], fur);
    p.poly([[14, 6], [19, 4], [18, 10], [15, 11]], stone);
    p.poly([[25, 7], [30, 8], [28, 13], [25, 12]], stone);
    p.ell(17, 28, 9, 8, fur);
    p.poly([[10, 40], [20, 38], [21, 46], [9, 46]], fur);
    p.poly([[8, 46], [10, 42], [12, 46]], stone); p.poly([[12, 46], [14, 42], [16, 46]], stone); p.poly([[16, 46], [18, 42], [20, 46]], stone);
    p.eye(12, 25, 3, { kind: 'fierce' });
    p.px(9, 30, INK); p.px(9, 32, P.white); p.px(10, 32, P.white); p.px(9, 33, P.white); p.px(10, 33, P.white);
  },
  puffling(p) {
    const back = ramp('#46506e'), white = ramp('#f4f2ec'), orange = ramp('#f07a3a');
    p.ell(29, 36, 11, 9.5, back);
    p.ell(22, 37, 7.5, 8, white, { keep: true });
    p.ell(33, 36, 4.5, 5.5, ramp('#363e58'));
    p.poly([[9, 34], [16, 31], [16, 39]], orange);
    p.line(12, 33, 12, 37, hex('#f2c534'));
    p.ell(23, 45, 2.5, 1.5, orange); p.ell(28, 45, 2.5, 1.5, orange);
    p.disc(19.5, 31.5, 2.4, P.white);
    p.eye(19, 30.5, 3);
    p.curve(27, 27, 31, 22, 27, 21, hex('#c8d4ec'));
    p.curve(31, 27, 35, 23, 33, 21, hex('#c8d4ec'));
  },
  stormpuff(p) {
    const back = ramp('#363a52'), white = ramp('#e8eaf0'), orange = ramp('#f07a3a'), volt = hex('#f2c534');
    p.poly([[30, 26], [44, 12], [47, 20], [42, 30], [34, 34]], back);
    p.line(36, 22, 44, 14, ramp('#5a6080')[1]);
    p.ell(26, 33, 13, 12, back);
    p.ell(19, 35, 8.5, 9, white, { keep: true });
    p.poly([[4, 30], [13, 26], [13, 36]], orange);
    p.line(8, 29, 8, 34, volt);
    p.ell(20, 45.5, 3, 1.5, orange); p.ell(27, 45.5, 3, 1.5, orange);
    p.poly([[22, 21], [26, 14], [25, 18], [29, 15], [26, 23]], ramp('#f2c534'));
    p.poly([[38, 36], [45, 33], [42, 37], [47, 38], [39, 41]], ramp('#f2c534'));
    p.disc(15.5, 28.5, 2.5, P.white);
    p.eye(15, 27.5, 3, { kind: 'fierce' });
    p.spark(43, 9); p.spark(6, 22);
  },
  crablet(p) {
    const shell = ramp('#e86a4a'), stone = ramp('#c4bfd2');
    for (const x of [16, 20, 30, 34]) p.line(x, 40, x + (x < 25 ? -3 : 3), 45, shade(hex('#e86a4a'), 0.3));
    p.ell(25, 38, 10.5, 6, shell);
    p.ell(26, 30, 6.5, 4.2, stone);
    p.line(20, 33, 19, 29, shell[3]); p.line(23, 33, 23, 29, shell[3]);
    p.disc(19, 28, 1.8, P.white); p.disc(23, 28, 1.8, P.white);
    p.px(18, 28, INK); p.px(22, 28, INK);
    p.ell(10, 35, 4.5, 4, shell);
    p.poly([[6, 31], [10, 33], [7, 34]], ramp('#c0583e'));
    p.ell(39, 37, 3.5, 3, shell);
    p.px(23, 40, INK); p.px(24, 41, INK); p.px(25, 41, INK); p.px(26, 40, INK);
  },
  cragclaw(p) {
    const shell = ramp('#c0583e'), rock = ramp('#9790ab');
    for (const x of [16, 21, 31, 36]) p.line(x, 38, x + (x < 26 ? -4 : 4), 46, shade(hex('#c0583e'), 0.35), 2);
    p.ell(27, 35, 16, 8.5, shell);
    p.ell(28, 26, 13, 7, rock);
    p.spots(28, 25, 10, 5, 7, P.paper, 81, 2);
    p.line(21, 29, 20, 24, shell[3], 2); p.line(25, 29, 25, 23, shell[3], 2);
    p.disc(19.5, 23, 2, P.white); p.disc(25, 22, 2, P.white);
    p.px(19, 23, INK); p.px(24, 22, INK);
    p.ell(9, 28, 7, 6, shell);
    p.poly([[2, 20], [9, 24], [4, 26]], shell);
    p.poly([[3, 32], [9, 30], [6, 35]], ramp('#a8443a'));
    p.ell(42, 32, 4.5, 4, shell);
    p.line(22, 39, 30, 39, INK);
  },
  flicker(p) {
    const body = ramp('#6a5a8a'), glow = [hex('#fffbe0'), hex('#fff1b0'), hex('#ffd56a'), hex('#f2b544'), hex('#c98a2c')];
    p.ell(25, 23, 6, 3.5, ramp('#d8ecff'));
    p.ell(31, 22, 5, 3, ramp('#c4e0ff'));
    p.ell(32, 33, 7.5, 6.5, glow);
    p.ell(23, 32, 6, 5, body);
    p.ell(15, 30, 6.5, 5.5, body);
    for (const x of [18, 23, 27]) p.line(x, 36, x - 1, 40, INK);
    p.curve(13, 25, 10, 20, 6, 20, INK); p.curve(16, 25, 15, 19, 18, 17, INK);
    p.disc(6, 20, 1.4, hex('#ffd56a')); p.disc(18, 17, 1.4, hex('#ffd56a'));
    p.eye(12, 28, 4);
    p.blush(14, 33);
    p.spark(41, 29); p.spark(36, 42);
  },
  lumoth(p) {
    const fuzz = ramp('#efe3c8'), panes = [hex('#ffd56a'), hex('#5ec8c0'), hex('#f48fb1'), hex('#9068cc'), hex('#8ec8ff')];
    p.poly([[18, 22], [30, 4], [46, 6], [44, 20], [30, 30]], ramp('#4a3f63'), { flat: 2 });
    p.poly([[18, 30], [36, 28], [44, 40], [30, 42]], ramp('#4a3f63'), { flat: 2 });
    let k = 0;
    for (const [x, y] of [[29, 12], [37, 10], [42, 15], [34, 18], [27, 21], [38, 23], [26, 33], [33, 33], [39, 37]] as [number, number][]) {
      p.ell(x, y, 3.2, 2.8, ramp(panes[k++ % panes.length]), { keep: true });
    }
    p.ell(17, 31, 5.5, 10, fuzz);
    p.ell(14, 21, 5.5, 5, fuzz);
    p.curve(12, 17, 8, 10, 4, 9, INK); p.curve(15, 16, 16, 9, 20, 7, INK);
    for (let i = 0; i < 4; i++) { p.px(7 - i, 12 - i, INK); p.px(17 + i, 11 - i, INK); }
    p.eye(10, 19, 4);
    p.line(14, 40, 13, 44, INK); p.line(18, 40, 19, 44, INK);
  },
  blossnail(p) {
    const foot = ramp('#c8e4a8'), shell = ramp('#e8a088');
    p.ell(25, 41, 14, 4.2, foot);
    p.ell(29, 31, 10, 10, shell);
    p.ring(29, 31, 3, 7, -Math.PI, Math.PI, [shade(hex('#e8a088'), 0.3)]);
    p.ell(29, 31, 3, 3, shell);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - 1.6;
      p.ell(29 + Math.cos(a) * 3.4, 18 + Math.sin(a) * 2.8, 2.6, 2.2, ramp('#b88cf0'));
    }
    p.disc(29, 18, 1.5, hex('#fff1b0'));
    p.leaf(28, 21, 22, 20, 2, ramp('#74c45a'));
    p.ell(12, 36, 5, 5, foot);
    p.line(10, 32, 8, 27, foot[2]); p.line(13, 32, 14, 27, foot[2]);
    p.disc(8, 26, 1.6, INK); p.disc(14, 26, 1.6, INK);
    p.px(7, 26, P.white); p.px(13, 26, P.white);
    p.px(9, 38, INK); p.px(10, 39, INK);
  },
  mossling(p) {
    const moss = ramp('#6cbc5c'), tan = ramp('#d3a26c');
    p.ell(28, 37, 11, 9, moss);
    p.spots(28, 37, 9, 7, 14, hex('#a2de76'), 19);
    p.ell(20, 44, 3.5, 2.2, tan); p.ell(32, 44.5, 3.5, 2.2, tan);
    p.ell(18, 29, 8.5, 7.5, moss);
    p.spots(18, 27, 7, 5, 8, hex('#a2de76'), 23);
    p.disc(22.5, 22, 3, moss[2]); p.disc(22.5, 22, 1.5, moss[4]);
    p.disc(13, 23.5, 2.6, moss[2]); p.disc(13, 23.5, 1.2, moss[4]);
    p.ell(12.5, 32, 4.5, 3.5, tan);
    p.px(9, 31, INK); p.px(10, 31, INK);
    p.eye(14, 27, 3);
    p.blush(16, 31);
  },
  mossbear(p) {
    const fur = ramp('#7c5232'), tan = ramp('#c89a6a'), fern = ramp('#4a9a52');
    p.ell(39, 43, 5, 3, fur); p.ell(31, 44, 5, 3, fur);
    p.ell(29, 33, 17, 12, fur);
    for (const [x0, y0, x1, y1] of [[22, 26, 30, 18], [29, 24, 38, 18], [35, 27, 45, 24], [40, 32, 47, 33]] as number[][]) p.leaf(x0, y0, x1, y1, 3.2, fern);
    p.ell(15, 44, 5, 3, tan); p.ell(24, 45, 5, 2.6, tan);
    p.ell(13, 25, 10, 8.5, fur);
    p.disc(19, 17.5, 3.4, fur[2]); p.disc(19, 17.5, 1.7, fur[4]);
    p.disc(8, 18.5, 3, fur[2]); p.disc(8, 18.5, 1.4, fur[4]);
    p.ell(7, 29, 5, 4, tan);
    p.px(3, 28, INK); p.px(4, 28, INK);
    p.eye(10, 24, 3, { kind: 'sleepy' });
  },
  possumbra(p) {
    const fur = ramp('#6a6088'), face = ramp('#b4aac8');
    p.stroke([[37, 38], [43, 36], [45, 30], [41, 26], [38, 29]], 3.2, 2, [hex('#4a4060'), hex('#d8d0e8'), hex('#4a4060'), hex('#d8d0e8'), hex('#4a4060')]);
    p.ell(28, 37, 11, 7.5, fur);
    p.ell(21, 44.5, 2.5, 1.8, ramp('#f4a0a8')); p.ell(31, 44.5, 2.5, 1.8, ramp('#f4a0a8'));
    p.ell(16, 32, 7.5, 6, face);
    p.poly([[10, 31], [4, 34], [10, 36]], face);
    p.disc(4, 34, 1.3, hex('#f48fb1'));
    p.disc(19.5, 26, 2.6, face[2]); p.disc(19.5, 26, 1.3, hex('#f4a0a8'));
    p.ell(13.5, 31, 3, 2.4, ramp('#3a3450'), { keep: true });
    p.eye(13, 30, 3);
    p.spots(28, 44, 10, 1.5, 6, hex('#2a2440'), 9);
  },
  fawnlit(p) {
    const fur = ramp('#c9893c'), cream = ramp('#f6e3b0'), hoof = hex('#553622');
    p.leg(31, 32, 45, 2, fur, hoof); p.leg(36, 31, 45, 2, fur, hoof);
    p.ell(30, 29, 10.5, 6.5, fur);
    p.ell(27, 32, 7, 3, cream, { keep: true });
    p.spots(31, 27, 7, 3.5, 7, hex('#fff6c0'), 41);
    p.ell(40, 26, 2.5, 2, cream);
    p.leg(21, 32, 45, 2, fur, hoof); p.leg(25, 33, 45, 2, fur, hoof);
    p.poly([[18, 27], [15, 16], [20, 16], [23, 26]], fur);
    p.ell(14, 17, 6, 5, fur);
    p.ell(9, 19, 3, 2.5, cream);
    p.poly([[18, 13], [23, 10], [20, 16]], fur);
    p.line(13, 12, 12, 8, hex('#ffd56a')); p.line(12, 9, 10, 8, hex('#ffd56a')); p.line(16, 12, 17, 8, hex('#ffd56a'));
    p.px(6, 18, INK);
    p.eye(11, 15, 3);
    p.blush(12, 19);
  },
  lumistag(p) {
    const fur = ramp('#a8764c'), cream = ramp('#f6e3b0'), hoof = hex('#553622'), gold = hex('#ffd56a');
    p.leg(32, 30, 46, 3, fur, hoof); p.leg(39, 29, 46, 3, fur, hoof);
    p.ell(31, 27, 14, 8.5, fur);
    p.spots(33, 25, 10, 5, 9, hex('#fff6c0'), 52);
    p.leg(20, 31, 46, 3, fur, hoof); p.leg(26, 32, 46, 3, fur, hoof);
    p.poly([[17, 26], [13, 14], [19, 13], [24, 25]], cream);
    p.ell(12, 14, 6.5, 5.5, fur);
    p.ell(6.5, 16, 3.5, 2.8, cream);
    p.poly([[16, 10], [22, 7], [19, 13]], fur);
    p.line(11, 9, 8, 1, gold, 2); p.line(9, 4, 4, 2, gold); p.line(9, 5, 12, 1, gold);
    p.line(14, 9, 18, 1, gold, 2); p.line(17, 4, 21, 3, gold); p.line(16, 5, 14, 1, gold);
    p.leaf(4, 2, 1, 6, 1.6, ramp('#74c45a'), false); p.leaf(21, 3, 25, 6, 1.6, ramp('#74c45a'), false);
    p.px(3, 15, INK);
    p.eye(9, 12, 3);
  },
  cobblet(p) {
    const stones = [hex('#bdb7cc'), hex('#a8a2b8'), hex('#9790ab'), hex('#c8c2d6'), hex('#8c86a0')];
    for (const x of [18, 24, 31]) p.line(x, 38, x - 2, 44, INK);
    p.ell(27, 33, 11.5, 9, ramp('#9790ab'));
    for (let y = 24; y < 43; y++) for (let x = 15; x < 40; x++) {
      const cx = Math.floor(x / 5 + (Math.floor(y / 4) % 2) * 0.5), cy = Math.floor(y / 4);
      const c = stones[Math.floor(hash2(cx, cy, 5) * stones.length)];
      const edge = (x + (Math.floor(y / 4) % 2 ? 2 : 0)) % 5 === 0 || y % 4 === 0;
      p.pxOn(x, y, edge ? shade(c, 0.35) : c);
    }
    p.relight(27, 33, 11.5, 9);
    p.ell(14, 37, 5, 4, ramp('#504a66'));
    p.poly([[10, 33], [11, 29], [13, 33]], ramp('#716a88'));
    p.disc(11.5, 36, 1.2, P.white);
  },
  cobbleclad(p) {
    const stones = [hex('#bdb7cc'), hex('#a8a2b8'), hex('#9790ab'), hex('#c8c2d6'), hex('#8c86a0')];
    for (const x of [14, 21, 32, 39]) p.line(x, 38, x - 3, 46, INK, 2);
    p.ell(27, 32, 17, 11, ramp('#9790ab'));
    for (const x of [14, 20, 26, 32, 38]) p.poly([[x - 2, 22], [x - 2, 17], [x + 2, 17], [x + 2, 22]], ramp('#a8a2b8'));
    for (let y = 16; y < 44; y++) for (let x = 9; x < 45; x++) {
      const cx = Math.floor(x / 6 + (Math.floor(y / 5) % 2) * 0.5), cy = Math.floor(y / 5);
      const c = stones[Math.floor(hash2(cx, cy, 9) * stones.length)];
      const edge = (x + (Math.floor(y / 5) % 2 ? 3 : 0)) % 6 === 0 || y % 5 === 0;
      p.pxOn(x, y, edge ? shade(c, 0.35) : c);
    }
    p.relight(27, 30, 17, 13);
    p.line(27, 10, 27, 17, INK); p.poly([[27, 10], [33, 12], [27, 14]], ramp('#e0524a'));
    p.ell(9, 35, 6, 5, ramp('#504a66'));
    p.poly([[3, 31], [5, 25], [8, 31]], ramp('#716a88'));
    p.disc(6, 34, 1.4, P.white);
    p.poly([[18, 33], [18, 29], [22, 29], [22, 33]], ramp('#2b2440'), { flat: 2 });
  },
  flitter(p) {
    const fur = ramp('#5a4a7a'), wing = ramp('#3e3260');
    p.poly([[18, 26], [4, 20], [2, 30], [6, 28], [8, 33], [12, 30], [15, 34], [19, 31]], wing);
    p.poly([[30, 26], [44, 20], [46, 30], [42, 28], [40, 33], [36, 30], [33, 34], [29, 31]], wing);
    p.ell(24, 30, 6.5, 7.5, fur);
    p.poly([[18, 22], [17, 13], [23, 20]], fur); p.poly([[25, 20], [31, 13], [30, 22]], fur);
    p.line(19, 20, 18, 16, hex('#f4a0a8')); p.line(29, 20, 30, 16, hex('#f4a0a8'));
    p.eye(20, 26, 3, { color: hex('#ffd56a'), shine: false }); p.eye(26, 26, 3, { color: hex('#ffd56a'), shine: false });
    p.px(23, 32, P.white); p.px(23, 33, P.white);
    p.line(22, 37, 21, 40, INK); p.line(26, 37, 27, 40, INK);
  },
  echowing(p) {
    const fur = ramp('#4a3c6a'), wing = ramp('#2e2648'), ring = hex('#b8a8e8');
    p.poly([[18, 24], [1, 12], [0, 30], [4, 27], [6, 34], [10, 30], [13, 36], [19, 31]], wing);
    p.poly([[30, 24], [47, 12], [48, 30], [44, 27], [42, 34], [38, 30], [35, 36], [29, 31]], wing);
    p.ell(24, 29, 8, 9.5, fur);
    p.poly([[17, 21], [12, 5], [22, 17]], fur); p.poly([[26, 17], [36, 5], [31, 21]], fur);
    p.poly([[17, 18], [14, 9], [20, 16]], ramp('#f4a0a8')); p.poly([[28, 16], [34, 9], [30, 18]], ramp('#f4a0a8'));
    p.eye(20, 25, 3, { color: hex('#ffd56a'), shine: false, kind: 'fierce' }); p.eye(26, 25, 3, { color: hex('#ffd56a'), shine: false });
    p.px(22, 32, P.white); p.px(26, 32, P.white);
    p.ring(10, 6, 5, 6, Math.PI * 0.9, Math.PI * 1.5, [ring]); p.ring(38, 6, 5, 6, -Math.PI * 0.5, Math.PI * 0.1, [ring]);
    p.line(22, 38, 21, 42, INK); p.line(26, 38, 27, 42, INK);
  },
  lampcap(p) {
    const stem = ramp('#efe3c8'), cap = [hex('#fffbe0'), hex('#ffe9a0'), hex('#ffc85a'), hex('#e89a3a'), hex('#b8662a')];
    p.ell(20, 45, 3, 1.6, stem); p.ell(28, 45, 3, 1.6, stem);
    p.ell(24, 38, 7.5, 7, stem);
    p.ell(24, 27, 14, 8.5, cap);
    p.poly([[10, 28], [38, 28], [36, 31], [12, 31]], ramp('#c98a2c'), { flat: 3 });
    p.spots(24, 24, 10, 4.5, 6, P.white, 61, 2.5);
    p.eye(20, 36, 3); p.eye(26, 36, 3);
    p.px(23, 41, INK); p.px(24, 42, INK); p.px(25, 41, INK);
    p.blush(18, 40); p.blush(28, 40);
  },
  coalpup(p) {
    const coat = ramp('#3e363e'), ember = hex('#f07a3a');
    p.ring(38, 30, 2.5, 4.5, -Math.PI * 1.2, Math.PI * 0.2, [coat[2], coat[1], ember, hex('#ffd56a')]);
    p.ell(28, 37, 10, 7, coat);
    p.line(24, 34, 28, 37, ember, 1, { keep: true }); p.line(31, 33, 34, 36, ember, 1, { keep: true });
    p.ell(20, 44.5, 3, 1.8, ramp('#f07a3a')); p.ell(32, 44.5, 3, 1.8, ramp('#f07a3a'));
    p.ell(17, 31, 7.5, 6.5, coat);
    p.ell(11, 34, 4, 3.2, coat);
    p.disc(8, 33, 1.3, INK);
    p.poly([[18, 25], [24, 23], [24, 32]], coat); p.line(21, 26, 22, 30, ember);
    p.eye(14, 29, 3, { color: hex('#ffd56a') });
    p.px(10, 36, ember);
  },
  furnhound(p) {
    const coat = ramp('#5a4a4c'), grate = ramp('#2b2440');
    p.leg(32, 36, 46, 4, coat, INK); p.leg(39, 35, 46, 4, coat, INK);
    p.flame(42, 26, 10, 3); p.flame(36, 24, 9, 3);
    p.ell(29, 31, 15, 9, coat);
    p.flame(26, 22, 10, 3.2); p.flame(19, 20, 9, 3);
    p.leg(16, 36, 46, 4, coat, INK); p.leg(22, 37, 46, 4, coat, INK);
    p.poly([[13, 27], [23, 27], [22, 37], [14, 37]], grate, { flat: 2 });
    for (let y = 28; y < 37; y++) for (let x = 14; x < 22; x++) if (x % 3 !== 0) p.px(x, y, FIRE[Math.min(3, Math.floor(((37 - y) / 9) * 4))]);
    p.ell(10, 22, 8, 7, coat);
    p.poly([[4, 24], [0, 26], [5, 28]], coat);
    p.poly([[13, 16], [20, 11], [17, 19]], coat);
    p.eye(7, 20, 3, { kind: 'fierce', color: hex('#ffd56a') });
    p.line(2, 27, 6, 26, FIRE[2]);
    p.disc(4, 11, 2, hex('#8a8090')); p.disc(2, 7, 1.5, hex('#a8a0b0'));
  },
  slagnewt(p) {
    const skin = ramp('#5a4a52'), lava = hex('#f07a3a');
    p.stroke([[33, 37], [40, 35], [45, 30], [47, 25]], 5, 1.5, [skin[2], skin[2], skin[3]]);
    p.leg(32, 38, 44, 3, skin); p.leg(18, 39, 45, 3, skin);
    p.ell(24, 36, 12, 6.5, skin);
    p.line(18, 34, 23, 37, lava, 1, { keep: true }); p.line(26, 33, 31, 36, lava, 1, { keep: true }); p.line(23, 37, 26, 40, FIRE[2], 1, { keep: true });
    for (const x of [18, 23, 28, 33]) p.poly([[x - 2, 31], [x, 27], [x + 2, 31]], ramp('#f07a3a'));
    p.leg(26, 40, 46, 3, skin); p.leg(13, 40, 46, 3, skin);
    p.ell(11, 33, 7, 5, skin);
    p.eye(9, 30, 3, { color: hex('#ffd56a') });
    p.line(5, 35, 9, 36, INK);
  },
  zippet(p) {
    const fur = ramp('#f2c534'), cream = ramp('#fff1b0');
    p.poly([[37, 34], [43, 30], [40, 28], [46, 22], [44, 30], [47, 30], [40, 37]], ramp('#f2b544'));
    p.ell(27, 37, 12, 5.5, fur);
    p.ell(26, 40, 9, 2.5, cream, { keep: true });
    for (const x of [22, 26, 30]) p.line(x, 32, x + 1, 29, fur[1]);
    p.ell(19, 44, 2.5, 1.6, fur); p.ell(33, 44, 2.5, 1.6, fur);
    p.ell(13, 33, 6.5, 5, fur);
    p.disc(16, 27.5, 2.2, fur[2]); p.disc(16, 27.5, 1, hex('#f4a0a8'));
    p.px(7, 34, INK);
    p.eye(11, 31, 3);
    p.blush(13, 35);
    p.spark(6, 26, P.white); p.spark(30, 25);
  },
  stormink(p) {
    const fur = ramp('#4a4a78'), volt = hex('#f2c534');
    p.stroke([[36, 31], [42, 27], [46, 20], [44, 15]], 6, 3, [fur[2], fur[1], fur[2]]);
    p.poly([[43, 13], [46, 16], [44, 17], [47, 21], [43, 18]], ramp('#f2c534'));
    p.leg(33, 34, 41, 3, fur); p.leg(17, 35, 42, 3, fur);
    p.ell(25, 31, 15, 6.5, fur);
    p.line(16, 30, 22, 27, volt, 1, { keep: true }); p.line(22, 27, 24, 31, volt, 1, { keep: true }); p.line(24, 31, 32, 28, volt, 1, { keep: true });
    p.leg(37, 35, 44, 3, fur); p.leg(12, 35, 44, 3, fur);
    p.ell(9, 27, 7, 5.5, fur);
    p.disc(12, 21.5, 2.4, fur[2]);
    p.px(3, 28, INK);
    p.eye(7, 25, 3, { kind: 'fierce' });
    p.spark(2, 20); p.spark(28, 20); p.spark(20, 41, P.white);
  },
  jellizap(p) {
    const bell = [hex('#e6f4ff'), hex('#bfe2ff'), hex('#8ec8ff'), hex('#5a90d8'), hex('#3e64b0')];
    for (const [x, sway] of [[15, -2], [20, 2], [25, -2], [30, 2], [34, -1]] as [number, number][]) {
      p.curve(x, 27, x + sway * 2, 36, x - sway, 46, hex('#8ec8ff'), 1);
    }
    p.ell(24, 20, 13, 10, bell);
    p.poly([[11, 22], [37, 22], [35, 28], [13, 28]], ramp('#8ec8ff'), { flat: 3 });
    p.line(18, 14, 22, 18, hex('#f2c534')); p.line(22, 18, 20, 21, hex('#f2c534')); p.line(20, 21, 26, 17, hex('#f2c534'));
    p.eye(17, 21, 3); p.eye(28, 21, 3);
    p.px(22, 25, INK); p.px(23, 26, INK); p.px(24, 25, INK);
    p.spark(10, 38); p.spark(37, 41);
  },
  frostbun(p) {
    const fur = ramp('#eef8ff'), ice = ramp('#8ee6ec');
    p.ell(36, 37, 3.5, 3.5, fur);
    p.ell(28, 38, 9, 7.5, fur);
    p.poly([[18, 26], [16, 11], [21, 9], [23, 25]], fur);
    p.poly([[22, 27], [26, 12], [31, 13], [27, 28]], fur);
    p.poly([[16, 11], [21, 9], [20, 15], [17, 16]], ice); p.poly([[26, 12], [31, 13], [29, 17], [26, 17]], ice);
    p.ell(19, 31, 7.5, 6.5, fur);
    p.ell(21.5, 45, 3, 1.6, fur); p.ell(30, 45, 3, 1.6, fur);
    p.eye(15, 29, 4, { color: hex('#3e64b0') });
    p.px(12, 33, hex('#f4a0a8'));
    p.spark(40, 27, hex('#c8f4ff')); p.spark(9, 40, hex('#c8f4ff'));
    p.blush(16, 34);
  },
  wispling(p) {
    const body = [hex('#c8a8f0'), hex('#9a78d0'), hex('#6a4a9a'), hex('#4a3272'), hex('#2e1f4e')];
    p.stroke([[30, 33], [35, 38], [41, 39], [44, 35]], 9, 1.5, [body[2], body[3], body[3]]);
    p.ell(24, 27, 9.5, 10, body);
    p.ell(23, 26, 5, 5.5, ramp('#d8c8f8'), { keep: true });
    p.ell(19.5, 26, 2.5, 3.5, ramp('#2b2440'), { flat: 2 }); p.ell(26.5, 26, 2.5, 3.5, ramp('#2b2440'), { flat: 2 });
    p.px(19, 24, P.white); p.px(26, 24, P.white);
    p.px(22, 31, INK); p.px(23, 31, INK);
    p.flame(24, 18, 6, 2.5, [hex('#6a4a9a'), hex('#9a78d0'), hex('#c8a8f0'), hex('#f0e8ff')]);
  },
  wispire(p) {
    const dark = [hex('#9a78d0'), hex('#6a4a9a'), hex('#4a3272'), hex('#2e1f4e'), hex('#1c1232')];
    const bright = [hex('#fffbe0'), hex('#fff1b0'), hex('#ffd56a'), hex('#f2b544'), hex('#c98a2c')];
    p.stroke([[30, 34], [36, 40], [43, 41], [47, 36]], 12, 2, [dark[2], dark[3], dark[3]]);
    p.ell(24, 27, 13, 13, dark);
    for (let y = 14; y < 41; y++) for (let x = 11; x < 38; x++) {
      const wave = 24 + Math.sin((y - 14) / 4) * 3;
      if (x < wave) p.pxOn(x, y, bright[(x + y) % 7 === 0 ? 1 : 2]);
    }
    p.relight(24, 27, 13, 13);
    p.flame(18, 15, 9, 3, [hex('#c98a2c'), hex('#f2b544'), hex('#ffd56a'), hex('#fffbe0')]);
    p.flame(28, 15, 9, 3, [hex('#2e1f4e'), hex('#6a4a9a'), hex('#9a78d0'), hex('#f0e8ff')]);
    p.ell(18.5, 27, 2.5, 3.5, ramp('#2b2440'), { flat: 2 }); p.ell(29.5, 27, 2.5, 3.5, ramp('#fff1b0'), { flat: 1 });
    p.px(18, 25, P.white); p.px(29, 25, INK);
  },
  shadelynx(p) {
    const fur = ramp('#3a3450'), fog = hex('#b8b0d0');
    p.leg(33, 36, 45, 3, fur); p.leg(39, 35, 45, 3, fur);
    p.ell(43, 28, 2.5, 3, ramp('#d8d0e8'));
    p.ell(29, 32, 14, 8, fur);
    p.leg(18, 36, 45, 3, fur); p.leg(24, 37, 45, 3, fur);
    p.ell(13, 26, 8.5, 7.5, fur);
    p.poly([[13, 20], [15, 9], [19, 19]], fur); p.poly([[6, 21], [5, 10], [11, 19]], fur);
    p.line(15, 9, 16, 5, INK); p.line(5, 10, 4, 6, INK);
    p.ell(8, 29, 4, 3, ramp('#5a5274'));
    p.eye(7, 24, 3, { color: hex('#ffd56a'), kind: 'fierce', shine: false });
    p.eye(13, 24, 3, { color: hex('#ffd56a'), shine: false });
    for (const [x, y] of [[14, 45], [22, 46], [31, 45], [40, 46], [9, 44]] as [number, number][]) { p.line(x - 3, y, x + 3, y, fog); p.px(x, y - 1, fog); }
  },
  // ------------------------------------------------ legends
  tempestra(p) {
    const cloud = ramp('#4a4466'), dark = ramp('#2e2846'), volt = hex('#c8a8ff');
    p.poly([[22, 18], [2, 2], [0, 14], [6, 13], [2, 22], [10, 19], [8, 28], [20, 26]], dark);
    p.poly([[30, 18], [46, 1], [48, 14], [42, 13], [47, 22], [38, 19], [41, 28], [30, 26]], dark);
    p.stroke([[26, 30], [32, 36], [40, 40], [46, 37], [44, 32]], 9, 2, [cloud[2], cloud[3], dark[2]]);
    p.ell(25, 25, 9, 11, cloud);
    p.ell(16, 13, 7, 6, cloud);
    p.poly([[10, 14], [2, 17], [10, 17]], ramp('#c8c0e0'));
    p.poly([[18, 8], [20, 0], [23, 9]], ramp('#6a4a9a'));
    p.eye(13, 11, 3, { color: hex('#e0b8ff'), kind: 'fierce', shine: false });
    p.line(4, 31, 9, 34, volt); p.line(9, 34, 6, 38, volt); p.line(6, 38, 12, 42, volt);
    p.line(36, 30, 41, 26, volt);
    p.curve(28, 34, 22, 40, 14, 38, hex('#8a80b0')); p.curve(32, 38, 26, 45, 18, 44, hex('#8a80b0'));
  },
  lumora(p) {
    const body = [hex('#ffffff'), hex('#fff8e4'), hex('#f6ead0'), hex('#d8c8a8'), hex('#b0a08a')];
    const teal = ramp('#5ec8c0'), gold = hex('#ffd56a');
    p.stroke([[30, 34], [37, 38], [44, 36], [47, 30]], 10, 3, [body[2], body[2], body[3]]);
    p.poly([[44, 31], [48, 22], [47, 32], [48, 40]], teal);
    p.ell(25, 31, 14, 10, body);
    p.ell(23, 36, 11, 4, teal, { keep: true });
    p.poly([[22, 24], [30, 10], [36, 12], [32, 24]], teal);
    p.line(30, 11, 32, 22, gold); p.line(33, 12, 34, 20, gold);
    p.ell(10, 26, 8, 6.5, body);
    p.ell(5, 29, 4, 3, body);
    p.disc(9, 18, 2.4, gold); p.px(8, 17, P.white);
    p.line(9, 13, 9, 15, gold); p.line(4, 18, 6, 18, gold); p.line(12, 18, 14, 18, gold);
    p.eye(8, 24, 3, { color: hex('#2e6cb4') });
    p.poly([[18, 38], [24, 46], [28, 39]], teal);
    p.spark(38, 6); p.spark(2, 36, hex('#e6fff8'));
  },
};

// ------------------------------------------------------------------------------------------------
function hueShift(c: RGBA, deg: number): RGBA {
  const [r, g, b, a] = parts(c);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 24) return c; // leave greys and ink alone
  const l = (max + min) / 510, d = (max - min) / 255;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === r) h = ((g - b) / (max - min)) % 6;
  else if (max === g) h = (b - r) / (max - min) + 2;
  else h = (r - g) / (max - min) + 4;
  h = (h * 60 + deg + 360) % 360;
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - C / 2;
  const [r1, g1, b1] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
  return rgba(Math.round((r1 + m) * 255), Math.round((g1 + m) * 255), Math.round((b1 + m) * 255), a);
}

const bufCache = new Map<string, PixelBuffer>();

/** the 48x48 portrait of a species (radiant kin get a hue-shifted coat) */
export function creatureBuffer(id: string, radiant = false): PixelBuffer {
  const key = `${id}:${radiant ? 1 : 0}`;
  let b = bufCache.get(key);
  if (b) return b;
  const p = new Painter();
  (ART[id] ?? unknownArt)(p);
  p.outline();
  b = p.b;
  if (radiant) {
    const shift = 150 + Math.floor(hash2(id.length, id.charCodeAt(0), 3) * 60);
    const out = b.clone();
    for (let y = 0; y < KS; y++) for (let x = 0; x < KS; x++) if (out.alpha(x, y)) out.set(x, y, hueShift(out.get(x, y), shift));
    b = out;
  }
  bufCache.set(key, b);
  return b;
}

function unknownArt(p: Painter): void {
  p.ell(24, 32, 12, 12, ramp('#8a7f9a'));
  p.eye(20, 28, 3); p.eye(27, 28, 3);
}

export const HAS_ART = (id: string): boolean => id in ART;
