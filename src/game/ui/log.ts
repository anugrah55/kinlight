// The Kin Log: every kin you have seen, with the full entry once you have befriended one.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight, wrap, LINE_H } from '../../engine/font.ts';
import { drawWindow, drawTab, drawPanel, INK, MUTED, PAPER2 } from './frame.ts';
import { kinImg, kinSilhouette } from '../kinimg.ts';
import { g, sv } from '../game.ts';
import { SPECIES_ORDER, species } from '../../../shared/species.ts';
import { TYPE_COLORS } from '../../art/palette.ts';
import { TYPE_NAMES } from '../../../shared/types.ts';

export class LogScene implements Scene {
  private i = 0;
  private scroll = 0;
  private t = 0;
  exit?: () => void;

  update(dt: number): void {
    this.t += dt;
    const inp = g.input, n = SPECIES_ORDER.length;
    if (inp.repeat('down') && this.i < n - 1) { this.i++; g.audio.sfx('tick'); }
    if (inp.repeat('up') && this.i > 0) { this.i--; g.audio.sfx('tick'); }
    if (inp.repeat('right')) { this.i = Math.min(n - 1, this.i + 8); g.audio.sfx('tick'); }
    if (inp.repeat('left')) { this.i = Math.max(0, this.i - 8); g.audio.sfx('tick'); }
    if (this.i < this.scroll) this.scroll = this.i;
    if (this.i >= this.scroll + 12) this.scroll = this.i - 11;
    if (inp.pressed('b') || inp.pressed('a')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const s = sv();
    ctx.fillStyle = '#2a427a';
    ctx.fillRect(0, 0, W, H);
    drawTab(ctx, 8, 5, 'Kin Log', '#8fb8ff');
    drawText(ctx, `Seen ${s.seen.length}   Befriended ${s.caught.length}`, 90, 7, '#e6f0ff');
    drawWindow(ctx, 6, 20, 130, 156);
    SPECIES_ORDER.slice(this.scroll, this.scroll + 12).forEach((id, k) => {
      const idx = this.scroll + k;
      const y = 26 + k * 12;
      const seen = s.seen.includes(id), caught = s.caught.includes(id);
      if (idx === this.i) { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(10, y - 1, 122, 11); }
      drawText(ctx, String(idx + 1).padStart(3, '0'), 14, y, MUTED);
      drawText(ctx, seen ? species(id).name : '-----', 36, y, INK);
      if (caught) drawText(ctx, '★', 122, y, '#c98a2c');
    });
    const id = SPECIES_ORDER[this.i], sp = species(id);
    const seen = s.seen.includes(id), caught = s.caught.includes(id);
    drawWindow(ctx, 142, 20, 172, 156, { fill: PAPER2 });
    if (!seen) {
      drawText(ctx, 'Not seen yet.', 156, 30, MUTED);
      return;
    }
    ctx.drawImage(caught ? kinImg(id) : kinSilhouette(id, '#4a3f63'), 154, 26, 96, 96);
    drawText(ctx, sp.name, 252, 30, INK);
    sp.types.forEach((t, i) => {
      drawPanel(ctx, 252, 44 + i * 13, 44, 11, TYPE_COLORS[t] ?? '#ccc');
      drawText(ctx, TYPE_NAMES[t], 256, 45 + i * 13, INK);
    });
    if (caught) wrap(sp.desc, 156).slice(0, 5).forEach((l, i) => drawText(ctx, l, 150, 124 + i * LINE_H, INK));
    else drawText(ctx, 'Befriend one to learn more.', 150, 128, MUTED);
    void drawTextRight;
  }
}

export function openLog(): Promise<void> {
  return new Promise((r) => { const s = new LogScene(); s.exit = r; g.scenes.push(s); });
}
