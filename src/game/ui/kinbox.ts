// The Kin Box: move kin between your team and storage.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight } from '../../engine/font.ts';
import { drawWindow, drawTab, drawBar, hpColor, INK, MUTED, PAPER2 } from './frame.ts';
import { kinImg } from '../kinimg.ts';
import { g, sv } from '../game.ts';
import { stats, kinName, type Kin } from '../../../shared/creature.ts';
import { SummaryScene } from './summary.ts';

export class KinBoxScene implements Scene {
  private col = 0;
  private i = 0;
  private scroll = 0;
  private t = 0;
  private note = '';
  private noteT = 0;
  exit?: () => void;

  private list(): Kin[] {
    return this.col === 0 ? sv().party : sv().box;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.noteT > 0) this.noteT -= dt;
    const inp = g.input, s = sv();
    if (inp.repeat('right') && this.col === 0) { this.col = 1; this.i = Math.min(this.i, Math.max(0, s.box.length - 1)); g.audio.sfx('tick'); }
    if (inp.repeat('left') && this.col === 1) { this.col = 0; this.i = Math.min(this.i, s.party.length - 1); g.audio.sfx('tick'); }
    const n = this.list().length;
    if (inp.repeat('down') && this.i < n - 1) { this.i++; g.audio.sfx('tick'); }
    if (inp.repeat('up') && this.i > 0) { this.i--; g.audio.sfx('tick'); }
    if (this.col === 1) {
      if (this.i < this.scroll) this.scroll = this.i;
      if (this.i >= this.scroll + 9) this.scroll = this.i - 8;
    }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); return; }
    if (inp.pressed('menu') && n) {
      inp.consume();
      g.scenes.push(new SummaryScene(this.list(), this.i));
      return;
    }
    if (inp.pressed('a') && n) {
      inp.consume();
      if (this.col === 0) {
        const healthyLeft = s.party.filter((k, j) => j !== this.i && k.hp > 0).length;
        if (s.party.length <= 1 || healthyLeft === 0) return this.say('You need at least one kin who can battle on your team.');
        const [k] = s.party.splice(this.i, 1);
        s.box.push(k);
        this.say(`${kinName(k)} went into the Kin Box.`, false);
        this.i = Math.min(this.i, s.party.length - 1);
      } else {
        if (s.party.length >= 6) return this.say('Your team is full. Put someone in the box first.');
        const [k] = s.box.splice(this.i, 1);
        s.party.push(k);
        this.say(`${kinName(k)} joined your team.`, false);
        this.i = Math.max(0, Math.min(this.i, s.box.length - 1));
      }
      g.audio.sfx('ok');
    }
  }

  private say(s: string, bad = true): void {
    this.note = s;
    this.noteT = 2;
    if (bad) g.audio.sfx('error');
  }

  private row(ctx: CanvasRenderingContext2D, k: Kin, x: number, y: number, sel: boolean): void {
    if (sel) { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 2, y - 2, 140, 15); }
    ctx.drawImage(kinImg(k.species, k.radiant), 8, 8, 32, 32, x, y - 2, 16, 16);
    drawText(ctx, kinName(k), x + 20, y, INK);
    drawTextRight(ctx, `Lv${k.level}`, x + 134, y, INK);
    const max = stats(k).hp;
    drawBar(ctx, x + 20, y + 10, 60, 1, max ? k.hp / max : 0, hpColor(max ? k.hp / max : 0));
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const s = sv();
    ctx.fillStyle = '#553622';
    ctx.fillRect(0, 0, W, H);
    drawWindow(ctx, 6, 18, 150, 132, { fill: this.col === 0 ? '#fff6dc' : PAPER2 });
    drawTab(ctx, 12, 8, `Team ${s.party.length}/6`);
    s.party.forEach((k, j) => this.row(ctx, k, 14, 28 + j * 19, this.col === 0 && j === this.i));
    drawWindow(ctx, 162, 18, 152, 132, { fill: this.col === 1 ? '#fff6dc' : PAPER2 });
    drawTab(ctx, 168, 8, `Kin Box ${s.box.length}`);
    if (!s.box.length) drawText(ctx, 'Empty', 176, 30, MUTED);
    s.box.slice(this.scroll, this.scroll + 9).forEach((k, j) => this.row(ctx, k, 170, 28 + j * 13.5, this.col === 1 && this.scroll + j === this.i));
    drawWindow(ctx, 6, 154, W - 12, 22, { rivets: false });
    drawText(ctx, this.noteT > 0 ? this.note : 'A: move   Enter: summary   X: done', 14, 160, this.noteT > 0 ? INK : MUTED);
  }
}

export function openKinBox(): Promise<void> {
  return new Promise((r) => { const s = new KinBoxScene(); s.exit = r; g.scenes.push(s); });
}
