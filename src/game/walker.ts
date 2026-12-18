// Anything that walks the grid: the player, NPCs, and the other player in the room.
import { charFrames, type Look } from '../art/chars.ts';
import { toCanvas, type Img } from '../engine/canvas.ts';
import type { Dir } from '../engine/input.ts';
import { dirDelta } from '../engine/input.ts';
import { drawText, textWidth } from '../engine/font.ts';

const imgCache = new Map<string, Record<Dir, Img[]>>();

function framesFor(look: Look): Record<Dir, Img[]> {
  const key = JSON.stringify(look);
  let f = imgCache.get(key);
  if (!f) {
    const raw = charFrames(look);
    f = { up: raw.up.map(toCanvas), down: raw.down.map(toCanvas), left: raw.left.map(toCanvas), right: raw.right.map(toCanvas) };
    imgCache.set(key, f);
  }
  return f;
}

export type Emote = '!' | '?' | '♥' | '…' | '♪' | '★';

export class Walker {
  x: number;
  y: number;
  px: number;
  py: number;
  dir: Dir;
  moving = false;
  private t = 0;
  private fromX = 0;
  private fromY = 0;
  private toX = 0;
  private toY = 0;
  private speed = 4;
  private jump = false;
  private foot = 0;
  look: Look;
  private frames: Record<Dir, Img[]>;
  emote: { e: Emote; t: number } | null = null;
  tag: string | null = null;
  tagColor = '#ffffff';
  hidden = false;

  constructor(look: Look, x: number, y: number, dir: Dir = 'down') {
    this.look = look;
    this.frames = framesFor(look);
    this.x = x; this.y = y;
    this.px = x * 16; this.py = y * 16;
    this.dir = dir;
  }

  setLook(look: Look): void {
    this.look = look;
    this.frames = framesFor(look);
  }

  place(x: number, y: number, dir?: Dir): void {
    this.x = x; this.y = y; this.px = x * 16; this.py = y * 16;
    this.moving = false;
    if (dir) this.dir = dir;
  }

  /** start moving `dist` tiles in a direction (dist 2 with jump for ledges) */
  go(dir: Dir, speed = 4, dist = 1, jump = false): void {
    const [dx, dy] = dirDelta(dir);
    this.dir = dir;
    this.fromX = this.x; this.fromY = this.y;
    this.toX = this.x + dx * dist; this.toY = this.y + dy * dist;
    this.x = this.toX; this.y = this.toY; // claim the destination tile right away
    this.speed = speed / dist;
    this.jump = jump;
    this.t = 0;
    this.moving = true;
  }

  /** returns true on the step the walker arrives */
  update(dt: number): boolean {
    if (this.emote) { this.emote.t -= dt; if (this.emote.t <= 0) this.emote = null; }
    if (!this.moving) return false;
    this.t += dt * this.speed;
    if (this.t >= 1) {
      this.t = 1;
      this.moving = false;
      this.foot ^= 1;
    }
    this.px = (this.fromX + (this.toX - this.fromX) * this.t) * 16;
    this.py = (this.fromY + (this.toY - this.fromY) * this.t) * 16;
    return !this.moving;
  }

  /** how far into the current step (0..1), for the arc of a ledge jump */
  get progress(): number {
    return this.moving ? this.t : 1;
  }

  get jumping(): boolean {
    return this.moving && this.jump;
  }

  frame(): Img {
    const set = this.frames[this.dir];
    if (this.moving && this.t < 0.5 && !this.jump) return set[1 + this.foot];
    return set[0];
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    if (this.hidden) return;
    const sx = Math.round(this.px - camX), sy = Math.round(this.py - camY);
    const lift = this.jumping ? Math.round(Math.sin(this.t * Math.PI) * 8) : 0;
    ctx.fillStyle = 'rgba(30,26,48,0.28)';
    ctx.beginPath();
    ctx.ellipse(sx + 8, sy + 14.5, 5.5 - lift * 0.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(this.frame(), sx, sy - 5 - lift);
  }

  drawOverlay(ctx: CanvasRenderingContext2D, camX: number, camY: number, t: number): void {
    if (this.hidden) return;
    const sx = Math.round(this.px - camX), sy = Math.round(this.py - camY);
    if (this.tag) {
      const w = textWidth(this.tag) + 6;
      ctx.fillStyle = 'rgba(20,16,32,0.6)';
      ctx.fillRect(sx + 8 - w / 2, sy - 17, w, 10);
      drawText(ctx, this.tag, sx + 8 - w / 2 + 3, sy - 16, this.tagColor);
    }
    if (this.emote) {
      const bob = Math.round(Math.sin(t * 10) * 1);
      const bx = sx + 3, by = sy - 22 + bob - (this.tag ? 10 : 0);
      ctx.fillStyle = '#2b2440';
      ctx.fillRect(bx - 1, by - 1, 12, 12);
      ctx.fillStyle = '#fbf5e6';
      ctx.fillRect(bx, by, 10, 10);
      ctx.fillRect(bx + 3, by + 10, 3, 2);
      const c = this.emote.e === '♥' ? '#e0524a' : this.emote.e === '!' ? '#e0524a' : '#2b2440';
      drawText(ctx, this.emote.e, bx + (this.emote.e === '!' ? 4 : 2), by + 1, c);
    }
  }
}
