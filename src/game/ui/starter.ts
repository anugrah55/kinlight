// Choosing a first kin: three lanterns on Grandma Wren's table, each with a sleepy kin inside.
import type { Scene } from '../../engine/scene.ts';
import { W } from '../../engine/screen.ts';
import { drawText, drawTextCenter, wrap } from '../../engine/font.ts';
import { drawWindow, drawPanel, INK, MUTED } from './frame.ts';
import { kinImg } from '../kinimg.ts';
import { g } from '../game.ts';
import { species } from '../../../shared/species.ts';
import { TYPE_NAMES } from '../../../shared/types.ts';
import { TYPE_COLORS } from '../../art/palette.ts';

export class StarterScene implements Scene {
  overlay = true;
  private i = 0;
  private t = 0;
  private readonly ids: string[];
  private readonly done: (id: string | null) => void;

  constructor(ids: string[], done: (id: string | null) => void) {
    this.ids = ids;
    this.done = done;
  }

  update(dt: number): void {
    this.t += dt;
    const inp = g.input;
    if (inp.repeat('right')) { this.i = (this.i + 1) % this.ids.length; g.audio.sfx('tick'); }
    if (inp.repeat('left')) { this.i = (this.i + this.ids.length - 1) % this.ids.length; g.audio.sfx('tick'); }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); this.done(null); return; }
    if (inp.pressed('a')) { inp.consume(); g.audio.sfx('ok'); g.scenes.pop(this); this.done(this.ids[this.i]); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(13,11,26,0.55)';
    ctx.fillRect(0, 0, W, 180);
    this.ids.forEach((id, i) => {
      const x = 22 + i * 96, y = 14, sel = i === this.i;
      const sp = species(id);
      drawWindow(ctx, x, y - (sel ? 3 : 0), 84, 96, { fill: sel ? '#fff6dc' : '#efe3c8', rivets: sel });
      if (sel) {
        ctx.globalAlpha = 0.35 + Math.sin(this.t * 4) * 0.1;
        ctx.fillStyle = '#ffe9a0';
        ctx.beginPath(); ctx.arc(x + 42, y + 38, 26, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      const bob = sel ? Math.round(Math.sin(this.t * 5) * 1.5) : 0;
      ctx.drawImage(kinImg(id), x + 18, y + 12 + bob - (sel ? 3 : 0));
      drawTextCenter(ctx, sp.name, x + 42, y + 66 - (sel ? 3 : 0), INK);
      const t = sp.types[0];
      drawPanel(ctx, x + 22, y + 78 - (sel ? 3 : 0), 40, 11, TYPE_COLORS[t] ?? '#ccc');
      drawTextCenter(ctx, TYPE_NAMES[t], x + 42, y + 79 - (sel ? 3 : 0), INK);
    });
    const sp = species(this.ids[this.i]);
    drawWindow(ctx, 6, 116, W - 12, 60);
    wrap(sp.desc, W - 36).slice(0, 3).forEach((l, k) => drawText(ctx, l, 16, 124 + k * 10, INK));
    drawText(ctx, '◀ ▶ look   Z choose   X step back', 16, 160, MUTED);
  }
}

export function chooseStarter(ids: string[]): Promise<string | null> {
  return new Promise((r) => g.scenes.push(new StarterScene(ids, r)));
}
