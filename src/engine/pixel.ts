// A plain RGBA pixel buffer. All of the game's art is drawn into these by code (no image files),
// which keeps it pure TypeScript: the browser turns a buffer into a canvas, and a Node script can
// write the same buffer out as a PNG so the art can be checked without a browser.

export type RGBA = number; // 0xRRGGBBAA

export function hex(s: string): RGBA {
  let h = s.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 6) h += 'ff';
  return parseInt(h, 16) >>> 0;
}

export const CLEAR: RGBA = 0;

export function rgba(r: number, g: number, b: number, a = 255): RGBA {
  return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0;
}

export function parts(c: RGBA): [number, number, number, number] {
  return [(c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255, c & 255];
}

/** mix two colours, t=0 gives a, t=1 gives b */
export function mix(a: RGBA, b: RGBA, t: number): RGBA {
  const pa = parts(a), pb = parts(b);
  return rgba(
    Math.round(pa[0] + (pb[0] - pa[0]) * t),
    Math.round(pa[1] + (pb[1] - pa[1]) * t),
    Math.round(pa[2] + (pb[2] - pa[2]) * t),
    Math.round(pa[3] + (pb[3] - pa[3]) * t),
  );
}

/** darken towards a cool shadow hue rather than flat black, which reads better in pixel art */
export function shade(c: RGBA, amt: number): RGBA {
  const [r, g, b, a] = parts(c);
  const sr = r * (1 - amt) + 30 * amt * 0.35;
  const sg = g * (1 - amt) + 20 * amt * 0.35;
  const sb = b * (1 - amt) + 70 * amt * 0.35;
  return rgba(Math.round(sr), Math.round(sg), Math.round(sb), a);
}

/** lighten towards a warm highlight */
export function light(c: RGBA, amt: number): RGBA {
  const [r, g, b, a] = parts(c);
  return rgba(
    Math.round(r + (255 - r) * amt),
    Math.round(g + (250 - g) * amt),
    Math.round(b + (225 - b) * amt),
    a,
  );
}

export function toCss(c: RGBA): string {
  const [r, g, b, a] = parts(c);
  return `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
}

export class PixelBuffer {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): RGBA {
    if (!this.inside(x, y)) return 0;
    const i = (y * this.w + x) * 4, d = this.data;
    return ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
  }

  alpha(x: number, y: number): number {
    if (!this.inside(x, y)) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }

  /** overwrite a pixel */
  set(x: number, y: number, c: RGBA): void {
    x |= 0; y |= 0;
    if (!this.inside(x, y)) return;
    const i = (y * this.w + x) * 4, d = this.data;
    d[i] = c >>> 24; d[i + 1] = (c >>> 16) & 255; d[i + 2] = (c >>> 8) & 255; d[i + 3] = c & 255;
  }

  /** alpha-blend a pixel over what is there */
  blend(x: number, y: number, c: RGBA): void {
    const a = c & 255;
    if (a === 255) return this.set(x, y, c);
    if (a === 0) return;
    const under = this.get(x, y);
    const ua = under & 255;
    if (ua === 0) return this.set(x, y, c);
    const t = a / 255;
    const m = mix(under, (c | 255) >>> 0, t);
    this.set(x, y, ((m & 0xffffff00) | Math.max(ua, a)) >>> 0);
  }

  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  /** draw a string grid: each char is looked up in the palette, '.' or ' ' is transparent */
  grid(x: number, y: number, rows: readonly string[], pal: Record<string, RGBA>, flip = false): void {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        const c = pal[ch];
        if (c === undefined) continue;
        this.set(flip ? x + row.length - 1 - i : x + i, y + j, c);
      }
    }
  }

  /** copy another buffer in, skipping transparent pixels */
  draw(src: PixelBuffer, dx: number, dy: number, flip = false): void {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flip ? src.w - 1 - x : x, y);
        if ((c & 255) === 0) continue;
        this.blend(dx + x, dy + y, c);
      }
    }
  }

  clone(): PixelBuffer {
    const b = new PixelBuffer(this.w, this.h);
    b.data.set(this.data);
    return b;
  }

  /** replace every pixel of one colour with another (palette swaps) */
  recolor(map: Map<RGBA, RGBA>): PixelBuffer {
    const b = this.clone();
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      const r = map.get(c);
      if (r !== undefined) b.set(x, y, r);
    }
    return b;
  }

  /** 1px outline around everything opaque, in one colour */
  outline(c: RGBA): void {
    const src = this.clone();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src.alpha(x, y) > 0) continue;
      if (src.alpha(x - 1, y) > 0 || src.alpha(x + 1, y) > 0 || src.alpha(x, y - 1) > 0 || src.alpha(x, y + 1) > 0) this.set(x, y, c);
    }
  }
}
