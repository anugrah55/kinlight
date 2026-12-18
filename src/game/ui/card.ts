// The keeper's card: name, money, time played, kin befriended and the Lens Prisms collected.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight } from '../../engine/font.ts';
import { drawWindow, drawTab, INK, MUTED, PAPER2 } from './frame.ts';
import { charFrames } from '../../art/chars.ts';
import { toCanvas } from '../../engine/canvas.ts';
import { g, sv } from '../game.ts';
import { formatTime } from '../save.ts';
import { PRISMS, item as itemInfo } from '../../../shared/items.ts';

const PRISM_COLORS = ['#5ccf6a', '#e8534a', '#f2c534', '#9068cc'];

export class CardScene implements Scene {
  private t = 0;
  private readonly fig = toCanvas(charFrames(sv().look).down[0]);
  exit?: () => void;

  update(dt: number): void {
    this.t += dt;
    if (g.input.pressed('a') || g.input.pressed('b')) { g.input.consume(); g.audio.sfx('back'); g.scenes.pop(this); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const s = sv();
    ctx.fillStyle = '#1f5a5c';
    ctx.fillRect(0, 0, W, H);
    drawWindow(ctx, 20, 14, W - 40, H - 28, { fill: '#e6fff8' });
    drawTab(ctx, 30, 6, 'Keeper card', '#3fb0a0');
    ctx.fillStyle = PAPER2;
    ctx.fillRect(34, 30, 64, 80);
    ctx.drawImage(this.fig, 42, 38, 48, 60);
    drawText(ctx, s.name, 110, 32, INK);
    drawText(ctx, `ID ${s.id.slice(0, 6).toUpperCase()}`, 110, 44, MUTED);
    const rows: [string, string][] = [
      ['Money', `$${s.money}`],
      ['Time played', formatTime(s.playTime)],
      ['Kin seen', String(s.seen.length)],
      ['Kin befriended', String(s.caught.length)],
    ];
    rows.forEach(([a, b], i) => {
      drawText(ctx, a, 110, 60 + i * 12, INK);
      drawTextRight(ctx, b, W - 34, 60 + i * 12, INK);
    });
    drawText(ctx, 'Lens Prisms', 34, 120, INK);
    PRISMS.forEach((p, i) => {
      const x = 110 + i * 44, y = 116;
      const have = (s.bag[p] ?? 0) > 0;
      ctx.fillStyle = '#2b2440';
      ctx.beginPath(); ctx.moveTo(x + 8, y - 1); ctx.lineTo(x + 17, y + 8); ctx.lineTo(x + 8, y + 17); ctx.lineTo(x - 1, y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = have ? PRISM_COLORS[i] : '#c8c2d6';
      ctx.beginPath(); ctx.moveTo(x + 8, y + 1); ctx.lineTo(x + 15, y + 8); ctx.lineTo(x + 8, y + 15); ctx.lineTo(x + 1, y + 8); ctx.closePath(); ctx.fill();
      if (have) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 6, y + 5, 2, 2); }
      if (have && Math.floor(this.t * 2 + i) % 4 === 0) drawText(ctx, '·', x + 13, y - 3, '#ffffff');
      drawText(ctx, have ? itemInfo(p).name.split(' ')[0] : '???', x - 2, y + 20, MUTED);
    });
  }
}

export function openCard(): Promise<void> {
  return new Promise((r) => { const s = new CardScene(); s.exit = r; g.scenes.push(s); });
}
