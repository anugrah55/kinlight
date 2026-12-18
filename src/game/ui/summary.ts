// A kin's details: who it is, its stats and its moves. Left/right turns pages, up/down changes kin.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight, wrap, LINE_H } from '../../engine/font.ts';
import { drawWindow, drawBar, drawPanel, drawTab, hpColor, drawCursor, INK, MUTED, PAPER2 } from './frame.ts';
import { kinImg } from '../kinimg.ts';
import { g } from '../game.ts';
import { TYPE_COLORS } from '../../art/palette.ts';
import { TYPE_NAMES } from '../../../shared/types.ts';
import { species } from '../../../shared/species.ts';
import { MOVES } from '../../../shared/moves.ts';
import { stats, maxSp, xpToNext, kinName, type Kin } from '../../../shared/creature.ts';

const PAGES = ['About', 'Stats', 'Moves'];

export class SummaryScene implements Scene {
  private page = 0;
  private idx: number;
  private moveSel = 0;
  private t = 0;
  private readonly list: Kin[];
  exit?: () => void;

  constructor(list: Kin[], idx: number) {
    this.list = list;
    this.idx = idx;
  }

  update(dt: number): void {
    this.t += dt;
    const inp = g.input;
    if (inp.repeat('right')) { this.page = (this.page + 1) % PAGES.length; g.audio.sfx('tick'); }
    if (inp.repeat('left')) { this.page = (this.page + PAGES.length - 1) % PAGES.length; g.audio.sfx('tick'); }
    if (this.page === 2) {
      const n = this.list[this.idx].moves.length;
      if (inp.repeat('down')) { this.moveSel = (this.moveSel + 1) % n; g.audio.sfx('tick'); }
      if (inp.repeat('up')) { this.moveSel = (this.moveSel + n - 1) % n; g.audio.sfx('tick'); }
    } else {
      if (inp.repeat('down') && this.idx < this.list.length - 1) { this.idx++; this.moveSel = 0; g.audio.sfx('tick'); }
      if (inp.repeat('up') && this.idx > 0) { this.idx--; this.moveSel = 0; g.audio.sfx('tick'); }
    }
    if (inp.pressed('b') || inp.pressed('a')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const k = this.list[this.idx];
    const sp = species(k.species);
    const st = stats(k);
    const main = TYPE_COLORS[sp.types[0]] ?? '#8a7f9a';
    ctx.fillStyle = '#2b2440';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = main;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 0, 118, H);
    ctx.globalAlpha = 1;
    let tx = 124;
    PAGES.forEach((p, i) => { tx += drawTab(ctx, tx, 5, p, i === this.page ? '#f2b544' : '#a89cc0') + 3; });
    // left column: portrait and name
    drawWindow(ctx, 6, 6, 108, 168);
    ctx.drawImage(kinImg(k.species, k.radiant), 11, 18 + Math.round(Math.sin(this.t * 2) * 1.5), 96, 96);
    drawText(ctx, kinName(k), 14, 118, INK);
    drawText(ctx, `Lv${k.level}`, 14, 130, INK);
    if (k.radiant) drawText(ctx, '★ radiant', 50, 130, '#c98a2c');
    sp.types.forEach((t, i) => {
      drawPanel(ctx, 14 + i * 46, 144, 42, 11, TYPE_COLORS[t] ?? '#ccc');
      drawText(ctx, TYPE_NAMES[t], 18 + i * 46, 145, INK);
    });
    const frac = st.hp ? k.hp / st.hp : 0;
    drawBar(ctx, 14, 162, 92, 4, frac, hpColor(frac));
    drawText(ctx, `${this.idx + 1}/${this.list.length}`, 86, 118, MUTED);

    drawWindow(ctx, 120, 20, 194, 154);
    const x = 130;
    if (this.page === 0) {
      drawText(ctx, sp.name, x, 28, INK);
      drawText(ctx, `Keeper: ${k.ot}`, x, 42, INK);
      drawText(ctx, `Met: ${k.met ?? 'unknown'}`, x, 54, INK);
      const xp = xpToNext(k);
      drawText(ctx, `XP to next level: ${Math.max(0, xp.need - xp.into)}`, x, 68, INK);
      drawBar(ctx, x, 80, 172, 3, xp.need ? xp.into / xp.need : 1, '#8ec8ff');
      wrap(sp.desc, 174).slice(0, 6).forEach((l, i) => drawText(ctx, l, x, 92 + i * LINE_H, INK));
      if (sp.evo) drawText(ctx, `Grows at level ${sp.evo.level}`, x, 158, MUTED);
    } else if (this.page === 1) {
      const rows: [string, number, number][] = [['HP', st.hp, 255], ['Attack', st.atk, 200], ['Defence', st.def, 200], ['Speed', st.spd, 200]];
      drawText(ctx, `HP now ${k.hp}/${st.hp}`, x, 28, INK);
      rows.forEach(([name, v, cap], i) => {
        const y = 46 + i * 18;
        drawText(ctx, name, x, y, INK);
        drawTextRight(ctx, String(v), x + 92, y, INK);
        drawBar(ctx, x + 100, y + 2, 72, 4, v / cap, '#f2b544');
      });
      drawText(ctx, `SP: ${maxSp(k.level)} (refills every battle)`, x, 124, INK);
      drawText(ctx, 'Most moves cost SP. Bump and', x, 140, MUTED);
      drawText(ctx, 'Swipe are always free.', x, 150, MUTED);
    } else {
      k.moves.forEach((id, i) => {
        const m = MOVES[id];
        const y = 28 + i * 16;
        drawPanel(ctx, x, y + 1, 4, 8, TYPE_COLORS[m.type] ?? '#ccc');
        drawText(ctx, m.name, x + 18, y, INK);
        drawTextRight(ctx, `SP ${m.sp}`, x + 176, y, INK);
        if (i === this.moveSel) drawCursor(ctx, x + 6, y, this.t);
      });
      const m = MOVES[k.moves[this.moveSel]];
      drawWindow(ctx, 124, 96, 186, 74, { fill: PAPER2, rivets: false });
      drawText(ctx, `${TYPE_NAMES[m.type as keyof typeof TYPE_NAMES] ?? m.type}   ${m.power ? `Power ${m.power}` : 'Status'}   ${m.acc ? `Acc ${m.acc}%` : 'Never misses'}`, x, 102, INK);
      wrap(m.desc, 172).slice(0, 5).forEach((l, i) => drawText(ctx, l, x, 116 + i * LINE_H, INK));
    }
    drawText(ctx, '◀ ▶ page   ▲ ▼ kin', 128, H - 12, '#c8c0e0');
  }
}
