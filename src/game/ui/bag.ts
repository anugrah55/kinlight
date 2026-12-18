// The bag: pockets for everyday items, lanterns and key items.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight, wrap } from '../../engine/font.ts';
import { drawWindow, drawCursor, drawTab, INK, MUTED, PAPER2 } from './frame.ts';
import { g, sv } from '../game.ts';
import { ITEM_ORDER, item as itemInfo, type ItemKind } from '../../../shared/items.ts';

const POCKETS: { name: string; kinds: ItemKind[] }[] = [
  { name: 'Items', kinds: ['heal', 'cure', 'revive', 'ward'] },
  { name: 'Lanterns', kinds: ['lantern'] },
  { name: 'Key items', kinds: ['key'] },
];

export class BagScene implements Scene {
  private pocket = 0;
  private i = 0;
  private scroll = 0;
  private t = 0;
  private readonly battle: boolean;
  private readonly done: (id: string | null) => void;

  constructor(battle: boolean, done: (id: string | null) => void) {
    this.battle = battle;
    this.done = done;
  }

  private pockets() {
    return this.battle ? POCKETS.slice(0, 2) : POCKETS;
  }

  private list(): string[] {
    const bag = sv().bag;
    const kinds = this.pockets()[this.pocket].kinds;
    return ITEM_ORDER.filter((id) => (bag[id] ?? 0) > 0 && kinds.includes(itemInfo(id).kind) && !(this.battle && itemInfo(id).kind === 'ward'));
  }

  update(dt: number): void {
    this.t += dt;
    const inp = g.input;
    const list = this.list();
    const np = this.pockets().length;
    if (inp.repeat('right')) { this.pocket = (this.pocket + 1) % np; this.i = 0; this.scroll = 0; g.audio.sfx('tick'); }
    if (inp.repeat('left')) { this.pocket = (this.pocket + np - 1) % np; this.i = 0; this.scroll = 0; g.audio.sfx('tick'); }
    if (inp.repeat('down') && this.i < list.length - 1) { this.i++; g.audio.sfx('tick'); }
    if (inp.repeat('up') && this.i > 0) { this.i--; g.audio.sfx('tick'); }
    if (this.i < this.scroll) this.scroll = this.i;
    if (this.i >= this.scroll + 7) this.scroll = this.i - 6;
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); this.done(null); return; }
    if (inp.pressed('a') && list[this.i]) { inp.consume(); g.audio.sfx('ok'); g.scenes.pop(this); this.done(list[this.i]); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#5a3c28';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#634430';
    for (let y = 0; y < H; y += 12) ctx.fillRect(0, y, W, 6);
    let tx = 8;
    this.pockets().forEach((p, k) => { tx += drawTab(ctx, tx, 5, p.name, k === this.pocket ? '#f2b544' : '#c8b8a0') + 4; });
    drawText(ctx, `$${sv().money}`, W - 60, 7, '#ffe9a0');
    drawWindow(ctx, 8, 22, 200, 112);
    const list = this.list();
    if (!list.length) drawText(ctx, 'Nothing in this pocket.', 22, 32, MUTED);
    list.slice(this.scroll, this.scroll + 7).forEach((id, k) => {
      const y = 30 + k * 14;
      const it = itemInfo(id);
      drawText(ctx, it.name, 26, y, INK);
      if (it.kind !== 'key') drawTextRight(ctx, `×${sv().bag[id]}`, 198, y, INK);
      if (this.scroll + k === this.i) drawCursor(ctx, 14, y, this.t);
    });
    drawWindow(ctx, 214, 22, 98, 112, { fill: PAPER2 });
    drawWindow(ctx, 8, 138, 304, 38);
    const cur = list[this.i];
    if (cur) {
      const it = itemInfo(cur);
      wrap(it.desc, 284).slice(0, 3).forEach((l, k) => drawText(ctx, l, 18, 145 + k * 10, INK));
      drawText(ctx, it.kind === 'key' ? 'Key item' : `$${it.price}`, 224, 32, INK);
      if (this.battle) drawText(ctx, 'A: use', 224, 120, MUTED);
    }
    drawText(ctx, '◀ ▶ pockets', 224, 104, MUTED);
  }
}

export function pickItem(o: { battle: boolean }): Promise<string | null> {
  return new Promise((r) => g.scenes.push(new BagScene(o.battle, r)));
}
