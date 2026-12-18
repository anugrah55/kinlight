// A loaded map: ground pre-rendered into a few animation frames, props and buildings as sprites,
// and the collision questions the overworld asks.
import { LEGEND, drawGround, makeProp, groundWalkable, propSolid, T, ANIM_FRAMES, type Ground, type PropKind } from '../art/tiles.ts';
import { makeBuilding, doorTile } from '../art/buildings.ts';
import { PixelBuffer } from '../engine/pixel.ts';
import { toCanvas, type Img } from '../engine/canvas.ts';
import type { MapDef, BuildingDef, WarpDef } from '../maps/types.ts';

export interface PropInst { x: number; y: number; kind: PropKind; img: Img; ox: number; oy: number; solid: boolean }
export interface BuildingInst { def: BuildingDef; img: Img; ox: number; oy: number; door: { x: number; y: number } }

const ANIMATED: Ground[] = ['water', 'tall', 'flower', 'marsh', 'lava'];

export class World {
  readonly def: MapDef;
  readonly w: number;
  readonly h: number;
  readonly ground: Ground[][];
  readonly props: (PropInst | null)[][];
  readonly footprint: (BuildingInst | null)[][];
  readonly frames: Img[] = [];
  readonly propList: PropInst[] = [];
  readonly buildings: BuildingInst[] = [];

  constructor(def: MapDef, flag: (f: string) => boolean) {
    this.def = def;
    this.h = def.rows.length;
    this.w = def.rows[0].length;
    this.ground = def.rows.map((row) => [...row].map((ch) => LEGEND[ch]?.g ?? 'grass'));
    const propKinds: (PropKind | null)[][] = def.rows.map((row) => [...row].map((ch) => LEGEND[ch]?.prop ?? null));
    this.props = propKinds.map((row) => row.map(() => null));
    this.footprint = this.ground.map((row) => row.map(() => null));

    // ground: draw frame 0 fully, then only the animated tiles for the other frames
    const base = new PixelBuffer(this.w * T, this.h * T);
    const at = (x: number, y: number) => (dx: number, dy: number) => this.groundAt(x + dx, y + dy);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      drawGround(base, x * T, y * T, this.ground[y][x], { tx: x, ty: y, frame: 0, at: at(x, y) });
    }
    this.frames.push(toCanvas(base));
    for (let f = 1; f < ANIM_FRAMES; f++) {
      const b = base.clone();
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const gk = this.ground[y][x];
        if (ANIMATED.includes(gk)) drawGround(b, x * T, y * T, gk, { tx: x, ty: y, frame: f, at: at(x, y) });
      }
      this.frames.push(toCanvas(b));
    }

    const propAt = (x: number, y: number) => (dx: number, dy: number) => propKinds[y + dy]?.[x + dx] ?? null;
    const spriteCache = new Map<string, Img>();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const k = propKinds[y][x];
      if (!k) continue;
      const variant = (x * 7 + y * 13) % 5;
      const joins = k === 'fence' || k === 'table' || k === 'counter' || k === 'lanterntable';
      const near = propAt(x, y);
      const key = joins ? `${k}:${near(-1, 0) === k}:${near(1, 0) === k}` : `${k}:${variant}`;
      const s = makeProp(k, variant, near);
      let img = spriteCache.get(key);
      if (!img) { img = toCanvas(s.buf); spriteCache.set(key, img); }
      const inst: PropInst = { x, y, kind: k, img, ox: s.ox, oy: s.oy, solid: propSolid(k) };
      this.props[y][x] = inst;
      this.propList.push(inst);
    }

    for (const bd of def.buildings || []) {
      const lit = bd.lit || (bd.litFlag ? flag(bd.litFlag) : false);
      const s = makeBuilding(bd.kind, bd.w, bd.h, { roof: bd.roof, lit, variant: bd.variant });
      const d = doorTile(bd.kind, bd.w, bd.h);
      const inst: BuildingInst = { def: bd, img: toCanvas(s.buf), ox: s.ox, oy: s.oy, door: { x: bd.x + d.dx, y: bd.y + d.dy } };
      this.buildings.push(inst);
      for (let j = bd.y; j < bd.y + bd.h; j++) for (let i = bd.x; i < bd.x + bd.w; i++) if (this.inBounds(i, j)) this.footprint[j][i] = inst;
    }
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  groundAt(x: number, y: number): Ground {
    if (!this.inBounds(x, y)) return this.def.kind === 'indoor' ? 'void' : this.ground[Math.max(0, Math.min(this.h - 1, y))][Math.max(0, Math.min(this.w - 1, x))];
    return this.ground[y][x];
  }

  doorAt(x: number, y: number): BuildingInst | null {
    const b = this.inBounds(x, y) ? this.footprint[y][x] : null;
    return b && b.door.x === x && b.door.y === y ? b : null;
  }

  /** blocked by terrain, a prop or a building (doors are open) */
  blocked(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    if (!groundWalkable(this.ground[y][x])) return true;
    const p = this.props[y][x];
    if (p && p.solid) return true;
    const b = this.footprint[y][x];
    if (b && !(b.door.x === x && b.door.y === y)) return true;
    return false;
  }

  warpAt(x: number, y: number): WarpDef | null {
    return (this.def.warps || []).find((w) => w.x === x && w.y === y) ?? null;
  }

  propAt(x: number, y: number): PropInst | null {
    return this.inBounds(x, y) ? this.props[y][x] : null;
  }
}
