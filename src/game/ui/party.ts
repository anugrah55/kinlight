// The team screen: six cards with portraits and HP. Used from the menu and inside battles.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight } from '../../engine/font.ts';
import { drawWindow, drawBar, hpColor, drawPanel, drawTab, INK, MUTED, PAPER } from './frame.ts';
import { kinImg } from '../kinimg.ts';
import { g } from '../game.ts';
import type { Status } from '../../../shared/moves.ts';

export interface PartyEntry { species: string; name: string; level: number; hp: number; maxHp: number; status: Status | null; radiant?: boolean }

export interface PartyOpts {
  title: string;
  entries: PartyEntry[];
  canCancel: boolean;
  mode: 'view' | 'switch' | 'replace' | 'item' | 'swap';
  active?: number;
  start?: number;
  /** card picked first while choosing where to swap it */
  marked?: number;
}

const TAGS: Record<Status, [string, string]> = { burn: ['BRN', '#f07a3a'], jolt: ['JLT', '#f2c534'], sleep: ['SLP', '#9a90b8'], blight: ['BLT', '#9068cc'] };

export class PartyScene implements Scene {
  private i: number;
  private t = 0;
  private toast = '';
  private toastT = 0;
  private readonly o: PartyOpts;
  private readonly done: (n: number) => void;

  constructor(o: PartyOpts, done: (n: number) => void) {
    this.o = o;
    this.done = done;
    this.i = Math.max(0, Math.min(o.entries.length - 1, o.start ?? 0));
  }

  private say(s: string): void {
    this.toast = s;
    this.toastT = 1.6;
    g.audio.sfx('error');
  }

  update(dt: number): void {
    this.t += dt;
    if (this.toastT > 0) this.toastT -= dt;
    const inp = g.input, n = this.o.entries.length;
    if (!n) {
      if (inp.pressed('b') || inp.pressed('a')) { inp.consume(); g.scenes.pop(this); this.done(-1); }
      return;
    }
    const move = (to: number) => { if (to >= 0 && to < n && to !== this.i) { this.i = to; g.audio.sfx('tick'); } };
    if (inp.repeat('right') && this.i % 2 === 0) move(this.i + 1);
    if (inp.repeat('left') && this.i % 2 === 1) move(this.i - 1);
    if (inp.repeat('down')) move(this.i + 2);
    if (inp.repeat('up')) move(this.i - 2);
    if (inp.pressed('b') && this.o.canCancel) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); this.done(-1); return; }
    if (inp.pressed('a')) {
      inp.consume();
      const e = this.o.entries[this.i];
      if (this.o.mode === 'switch' || this.o.mode === 'replace') {
        if (this.i === this.o.active) return this.say(`${e.name} is already out there!`);
        if (e.hp <= 0) return this.say(`${e.name} is too worn out to battle.`);
      }
      g.audio.sfx('ok');
      g.scenes.pop(this);
      this.done(this.i);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#3a2f5c';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#41356a';
    for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < W; x += 8) ctx.fillRect(x, y, 4, 4);
    drawTab(ctx, 8, 5, this.o.title);
    this.o.entries.forEach((e, i) => this.card(ctx, e, i));
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    for (let i = this.o.entries.length; i < 6; i++) {
      const x = 6 + (i % 2) * 156, y = 22 + Math.floor(i / 2) * 52;
      ctx.strokeRect(x + 0.5, y + 0.5, 151, 49);
    }
    if (this.toastT > 0) {
      drawWindow(ctx, 40, H - 26, W - 80, 20);
      drawText(ctx, this.toast, 50, H - 20, INK);
    } else if (this.o.canCancel) {
      drawText(ctx, 'X: back', W - 46, 7, '#c8c0e0');
    }
  }

  private card(ctx: CanvasRenderingContext2D, e: PartyEntry, i: number): void {
    const x = 6 + (i % 2) * 156, y = 22 + Math.floor(i / 2) * 52;
    const sel = i === this.i;
    const fainted = e.hp <= 0;
    drawWindow(ctx, x, y + (sel ? -1 : 0), 152, 50, { fill: sel ? '#fff6dc' : fainted ? '#e6d8d0' : PAPER, rivets: false });
    if (this.o.marked === i) {
      ctx.strokeStyle = '#f2b544';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, 148, 46);
      ctx.lineWidth = 1;
    }
    ctx.globalAlpha = fainted ? 0.45 : 1;
    ctx.drawImage(kinImg(e.species, e.radiant), x + 1, y + 1 + (sel ? Math.round(Math.sin(this.t * 6)) : 0));
    ctx.globalAlpha = 1;
    drawText(ctx, e.name, x + 52, y + 6, INK);
    drawTextRight(ctx, `Lv${e.level}`, x + 146, y + 6, INK);
    const frac = e.maxHp ? e.hp / e.maxHp : 0;
    drawBar(ctx, x + 52, y + 21, 92, 4, frac, hpColor(frac));
    drawTextRight(ctx, `${e.hp}/${e.maxHp}`, x + 146, y + 29, MUTED);
    if (fainted) {
      drawPanel(ctx, x + 52, y + 30, 30, 9, '#c8b8c8');
      drawText(ctx, 'WORN', x + 54, y + 30, INK);
    } else if (e.status) {
      drawPanel(ctx, x + 52, y + 30, 21, 9, TAGS[e.status][1]);
      drawText(ctx, TAGS[e.status][0], x + 54, y + 30, INK);
    }
    if (this.o.active === i) drawText(ctx, '★', x + 140, y + 38, '#f2b544');
  }
}

export function pickFromParty(o: PartyOpts): Promise<number> {
  return new Promise((r) => g.scenes.push(new PartyScene(o, r)));
}
