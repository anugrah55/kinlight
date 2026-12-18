// Text box with a typewriter effect, speaker tags, choices and name entry.
import type { Scene } from '../../engine/scene.ts';
import { drawText, wrap, LINE_H, textWidth } from '../../engine/font.ts';
import { W, H } from '../../engine/screen.ts';
import { drawWindow, drawTab, drawCursor, INK, MUTED } from './frame.ts';
import { g } from '../game.ts';

export const BOX = { x: 6, y: 130, w: 308, h: 46 };
const LINES_PER_PAGE = 3;

const SPEEDS = [28, 55, 110, 9999];

export interface SayOpts {
  speaker?: string;
  /** keep the box up after typing without waiting for a key (questions) */
  hold?: boolean;
  /** close on its own after this many seconds once typed (battle text) */
  auto?: number;
  /** draw over the bottom of the battle screen */
  battle?: boolean;
}

export class DialogScene implements Scene {
  overlay = true;
  private pages: string[][];
  private page = 0;
  private shown = 0;
  private t = 0;
  private waitT = 0;
  closed = false;
  private resolve: () => void;
  readonly opts: SayOpts;

  constructor(text: string, opts: SayOpts, resolve: () => void) {
    this.opts = opts;
    this.resolve = resolve;
    const lines = wrap(fill(text), BOX.w - 20);
    this.pages = [];
    for (let i = 0; i < lines.length; i += LINES_PER_PAGE) this.pages.push(lines.slice(i, i + LINES_PER_PAGE));
    if (!this.pages.length) this.pages.push(['']);
  }

  private pageLen(): number {
    return this.pages[this.page].join('').length;
  }

  get typed(): boolean {
    return this.page === this.pages.length - 1 && this.shown >= this.pageLen();
  }

  update(dt: number): void {
    this.t += dt;
    const speed = SPEEDS[g.save?.options.textSpeed ?? 1];
    const before = Math.floor(this.shown);
    if (this.shown < this.pageLen()) this.shown = Math.min(this.pageLen(), this.shown + speed * dt);
    if (Math.floor(this.shown) > before && Math.floor(this.shown) % 3 === 0) g.audio.sfx('blip');
    const go = g.input.pressed('a') || g.input.pressed('menu') || (g.input.pressed('b') && !this.opts.hold);
    if (this.shown < this.pageLen()) {
      if (go) { this.shown = this.pageLen(); g.input.consume(); }
      return;
    }
    if (this.opts.hold && this.page === this.pages.length - 1) { this.finish(false); return; }
    if (this.opts.auto !== undefined && this.page === this.pages.length - 1) {
      this.waitT += dt;
      if (this.waitT >= this.opts.auto || go) { g.input.consume(); this.finish(true); }
      return;
    }
    if (go) {
      g.input.consume();
      g.audio.sfx('tick');
      if (this.page < this.pages.length - 1) { this.page++; this.shown = 0; }
      else this.finish(true);
    }
  }

  private finish(pop: boolean): void {
    if (this.closed) return;
    this.closed = true;
    if (pop) g.scenes.pop(this);
    this.resolve();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    drawWindow(ctx, BOX.x, BOX.y, BOX.w, BOX.h);
    if (this.opts.speaker) drawTab(ctx, BOX.x + 8, BOX.y - 10, this.opts.speaker);
    let left = Math.floor(this.shown);
    const lines = this.pages[this.page];
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].slice(0, Math.max(0, left));
      left -= lines[i].length;
      drawText(ctx, s, BOX.x + 10, BOX.y + 8 + i * LINE_H + (this.opts.speaker ? 1 : 0), INK);
    }
    if (this.shown >= this.pageLen() && !this.opts.hold && this.opts.auto === undefined) {
      const bob = Math.floor(this.t * 3) % 2;
      drawText(ctx, '▼', BOX.x + BOX.w - 14, BOX.y + BOX.h - 12 + bob, INK);
    }
  }
}

/** a list of options in a small window; resolves with the index, or -1 when cancelled */
export class ChoiceScene implements Scene {
  overlay = true;
  private i = 0;
  private t = 0;
  private resolve: (n: number) => void;
  private options: string[];
  private x: number;
  private y: number;
  private w: number;
  private cancel: number;

  constructor(options: string[], resolve: (n: number) => void, opts: { x?: number; y?: number; cancel?: number; start?: number } = {}) {
    this.options = options;
    this.resolve = resolve;
    this.w = Math.max(...options.map((o) => textWidth(o))) + 26;
    const h = options.length * 12 + 10;
    this.x = opts.x ?? W - this.w - 8;
    this.y = opts.y ?? BOX.y - h - 2;
    this.cancel = opts.cancel ?? -1;
    this.i = opts.start ?? 0;
  }

  update(dt: number): void {
    this.t += dt;
    const n = this.options.length;
    if (g.input.repeat('down')) { this.i = (this.i + 1) % n; g.audio.sfx('tick'); }
    if (g.input.repeat('up')) { this.i = (this.i + n - 1) % n; g.audio.sfx('tick'); }
    if (g.input.pressed('a')) { g.input.consume(); g.audio.sfx('ok'); this.done(this.i); }
    else if (g.input.pressed('b')) { g.input.consume(); g.audio.sfx('back'); this.done(this.cancel >= 0 ? this.cancel : -1); }
  }

  private done(n: number): void {
    g.scenes.pop(this);
    this.resolve(n);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const h = this.options.length * 12 + 10;
    drawWindow(ctx, this.x, this.y, this.w, h);
    this.options.forEach((o, k) => drawText(ctx, o, this.x + 16, this.y + 6 + k * 12, INK));
    drawCursor(ctx, this.x + 6, this.y + 6 + this.i * 12, this.t);
  }
}

/** typed text entry (names); resolves with the text, or null when cancelled */
export class TextEntryScene implements Scene {
  overlay = true;
  private text: string;
  private t = 0;
  private resolve: (s: string | null) => void;
  private prompt: string;
  private max: number;

  constructor(prompt: string, initial: string, max: number, resolve: (s: string | null) => void) {
    this.prompt = prompt;
    this.text = initial;
    this.max = max;
    this.resolve = resolve;
    g.input.textMode = true;
    g.input.takeTyped();
  }

  update(dt: number): void {
    this.t += dt;
    for (const ch of g.input.takeTyped()) {
      if (ch === '\b') this.text = this.text.slice(0, -1);
      else if (ch === '\n') { if (this.text.trim()) return this.done(this.text.trim()); }
      else if (ch === '\x1b') return this.done(null);
      else if (this.text.length < this.max && /[A-Za-z0-9 .'\-!?]/.test(ch)) this.text += ch;
    }
    g.input.consume();
  }

  private done(v: string | null): void {
    g.input.textMode = false;
    g.scenes.pop(this);
    this.resolve(v);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const w = 200, h = 54, x = (W - w) / 2, y = (H - h) / 2;
    drawWindow(ctx, x, y, w, h);
    drawText(ctx, this.prompt, x + 10, y + 8, INK);
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(x + 10, y + 22, w - 20, 14);
    drawText(ctx, this.text + (Math.floor(this.t * 2) % 2 ? '_' : ' '), x + 14, y + 25, INK);
    drawText(ctx, 'Type, then press Enter', x + 10, y + 40, MUTED);
  }
}

/** replace {name} style tokens */
function fill(s: string): string {
  return s.replace(/\{name\}/g, g.save?.name || 'Keeper');
}
