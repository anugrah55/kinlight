// Options: text speed and volumes.
import type { Scene } from '../../engine/scene.ts';
import { W } from '../../engine/screen.ts';
import { drawText, drawTextRight } from '../../engine/font.ts';
import { drawWindow, drawCursor, drawBar, drawTab, INK, MUTED } from './frame.ts';
import { g, sv } from '../game.ts';

const SPEED_NAMES = ['Slow', 'Normal', 'Fast', 'Instant'];

export class OptionsScene implements Scene {
  overlay = true;
  private i = 0;
  private t = 0;
  exit?: () => void;

  update(dt: number): void {
    this.t += dt;
    const inp = g.input, o = sv().options;
    if (inp.repeat('down')) { this.i = (this.i + 1) % 3; g.audio.sfx('tick'); }
    if (inp.repeat('up')) { this.i = (this.i + 2) % 3; g.audio.sfx('tick'); }
    const d = inp.repeat('right') ? 1 : inp.repeat('left') ? -1 : 0;
    if (d) {
      if (this.i === 0) o.textSpeed = Math.max(0, Math.min(3, o.textSpeed + d));
      if (this.i === 1) o.music = Math.max(0, Math.min(1, Math.round((o.music + d * 0.1) * 10) / 10));
      if (this.i === 2) o.sfx = Math.max(0, Math.min(1, Math.round((o.sfx + d * 0.1) * 10) / 10));
      g.audio.setVolumes(o.music, o.sfx);
      g.audio.sfx('tick');
    }
    if (inp.pressed('b') || inp.pressed('a')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const o = sv().options, x = 70, y = 40, w = W - 140;
    drawWindow(ctx, x, y, w, 80);
    drawTab(ctx, x + 8, y - 10, 'Options');
    const rows: [string, () => void][] = [
      ['Text speed', () => drawTextRight(ctx, `◀ ${SPEED_NAMES[o.textSpeed]} ▶`, x + w - 12, y + 12, INK)],
      ['Music', () => drawBar(ctx, x + w - 92, y + 30, 80, 4, o.music, '#f2b544')],
      ['Sound effects', () => drawBar(ctx, x + w - 92, y + 48, 80, 4, o.sfx, '#f2b544')],
    ];
    rows.forEach(([name, val], i) => {
      drawText(ctx, name, x + 22, y + 12 + i * 18, INK);
      val();
      if (i === this.i) drawCursor(ctx, x + 10, y + 12 + i * 18, this.t);
    });
    drawText(ctx, '◀ ▶ change   X done', x + 22, y + 66, MUTED);
  }
}

export function openOptions(): Promise<void> {
  return new Promise((r) => { const s = new OptionsScene(); s.exit = r; g.scenes.push(s); });
}
