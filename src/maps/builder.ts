// Helpers for laying out maps in code: fill areas, draw paths, scatter decoration, stamp ASCII blocks.
import { hash2 } from '../../shared/rng.ts';

export class MapBuilder {
  readonly w: number;
  readonly h: number;
  private g: string[][];

  constructor(w: number, h: number, fill = '.') {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): string {
    return this.inside(x, y) ? this.g[y][x] : '';
  }

  set(x: number, y: number, ch: string): this {
    if (this.inside(x, y)) this.g[y][x] = ch;
    return this;
  }

  fill(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, ch);
    return this;
  }

  /** a ring of one character around the edge, with openings left for exits */
  border(ch: string, thick = 1, gaps: { side: 'n' | 's' | 'e' | 'w'; from: number; to: number }[] = []): this {
    const open = (side: string, i: number) => gaps.some((gp) => gp.side === side && i >= gp.from && i <= gp.to);
    for (let t = 0; t < thick; t++) {
      for (let x = 0; x < this.w; x++) {
        if (!open('n', x)) this.set(x, t, ch);
        if (!open('s', x)) this.set(x, this.h - 1 - t, ch);
      }
      for (let y = 0; y < this.h; y++) {
        if (!open('w', y)) this.set(t, y, ch);
        if (!open('e', y)) this.set(this.w - 1 - t, y, ch);
      }
    }
    return this;
  }

  /** an orthogonal path through points, `width` tiles wide */
  path(points: [number, number][], width = 2, ch = '='): this {
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i], [x1, y1] = points[i + 1];
      const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
      this.fill(xa, ya, xb - xa + width, yb - ya + width, ch);
    }
    return this;
  }

  /** sprinkle a character over cells that currently hold `on` */
  scatter(ch: string, n: number, x: number, y: number, w: number, h: number, seed: number, on = '.'): this {
    let placed = 0;
    for (let k = 0; k < n * 20 && placed < n; k++) {
      const i = x + Math.floor(hash2(k, seed, 1) * w), j = y + Math.floor(hash2(k, seed, 2) * h);
      if (this.get(i, j) === on) { this.set(i, j, ch); placed++; }
    }
    return this;
  }

  /** an irregular blob (tall grass patches, ponds) */
  blob(cx: number, cy: number, rx: number, ry: number, ch: string, seed: number, on?: string): this {
    for (let j = Math.floor(cy - ry - 1); j <= cy + ry + 1; j++) for (let i = Math.floor(cx - rx - 1); i <= cx + rx + 1; i++) {
      const dx = (i - cx) / rx, dy = (j - cy) / ry;
      const wob = 0.82 + hash2(i, j, seed) * 0.36;
      if (dx * dx + dy * dy <= wob && (!on || this.get(i, j) === on)) this.set(i, j, ch);
    }
    return this;
  }

  /** copy an ASCII block in; '?' keeps what was there */
  stamp(x: number, y: number, lines: string[]): this {
    lines.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '?') this.set(x + i, y + j, ch); }));
    return this;
  }

  /** replace one character with another inside an area */
  swap(from: string, to: string, x = 0, y = 0, w = this.w, h = this.h): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.get(i, j) === from) this.set(i, j, to);
    return this;
  }

  rows(): string[] {
    return this.g.map((r) => r.join(''));
  }
}
