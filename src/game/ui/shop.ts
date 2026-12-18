// The Waystation counter: buy and sell.
import type { Scene } from '../../engine/scene.ts';
import { W } from '../../engine/screen.ts';
import { drawText, drawTextRight, wrap } from '../../engine/font.ts';
import { drawWindow, drawCursor, drawTab, INK, MUTED } from './frame.ts';
import { g, sv } from '../game.ts';
import { item as itemInfo, ITEM_ORDER } from '../../../shared/items.ts';
import { addItem, removeItem, count } from '../inventory.ts';

export class ShopScene implements Scene {
  overlay = true;
  private i = 0;
  private qty = 1;
  private picking = false;
  private t = 0;
  private note = '';
  private noteT = 0;
  private readonly items: string[];
  private readonly selling: boolean;
  exit?: () => void;

  constructor(items: string[], selling: boolean) {
    this.items = items;
    this.selling = selling;
  }

  private list(): string[] {
    if (!this.selling) return this.items;
    return ITEM_ORDER.filter((id) => count(id) > 0 && itemInfo(id).kind !== 'key');
  }

  private price(id: string): number {
    const p = itemInfo(id).price;
    return this.selling ? Math.floor(p / 2) : p;
  }

  private max(id: string): number {
    if (this.selling) return count(id);
    return Math.max(0, Math.min(99, Math.floor(sv().money / this.price(id))));
  }

  update(dt: number): void {
    this.t += dt;
    if (this.noteT > 0) this.noteT -= dt;
    const inp = g.input, list = this.list();
    if (!list.length) { if (inp.pressed('a') || inp.pressed('b')) { inp.consume(); g.scenes.pop(this); } return; }
    if (this.i >= list.length) this.i = list.length - 1;
    const id = list[this.i];
    if (this.picking) {
      const m = this.max(id);
      if (inp.repeat('up')) { this.qty = this.qty >= m ? 1 : this.qty + 1; g.audio.sfx('tick'); }
      if (inp.repeat('down')) { this.qty = this.qty <= 1 ? Math.max(1, m) : this.qty - 1; g.audio.sfx('tick'); }
      if (inp.repeat('right')) { this.qty = Math.min(Math.max(1, m), this.qty + 10); g.audio.sfx('tick'); }
      if (inp.repeat('left')) { this.qty = Math.max(1, this.qty - 10); g.audio.sfx('tick'); }
      if (inp.pressed('b')) { inp.consume(); this.picking = false; g.audio.sfx('back'); return; }
      if (inp.pressed('a')) {
        inp.consume();
        const total = this.price(id) * this.qty;
        if (this.selling) { removeItem(id, this.qty); sv().money += total; }
        else { sv().money -= total; addItem(id, this.qty); }
        g.audio.sfx('coin');
        this.note = this.selling ? `Sold for $${total}.` : `Thank you! That's ${this.qty} ${itemInfo(id).name}${this.qty > 1 ? 's' : ''}.`;
        this.noteT = 2;
        this.picking = false;
      }
      return;
    }
    if (inp.repeat('down')) { this.i = (this.i + 1) % list.length; g.audio.sfx('tick'); }
    if (inp.repeat('up')) { this.i = (this.i + list.length - 1) % list.length; g.audio.sfx('tick'); }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); return; }
    if (inp.pressed('a')) {
      inp.consume();
      if (this.max(id) < 1) { g.audio.sfx('error'); this.note = 'You can\'t afford that.'; this.noteT = 1.6; return; }
      g.audio.sfx('ok');
      this.qty = 1;
      this.picking = true;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const list = this.list();
    const x = 150, w = W - x - 6;
    drawWindow(ctx, x, 6, w, 122);
    drawTab(ctx, x + 8, 0, this.selling ? 'Sell' : 'Buy');
    drawWindow(ctx, 6, 6, 92, 20, { rivets: false });
    drawText(ctx, `$${sv().money}`, 14, 12, INK);
    if (!list.length) drawText(ctx, 'Nothing to sell.', x + 14, 20, MUTED);
    list.slice(0, 8).forEach((id, k) => {
      const y = 16 + k * 13;
      drawText(ctx, itemInfo(id).name, x + 18, y, INK);
      drawTextRight(ctx, `$${this.price(id)}`, x + w - 10, y, INK);
      if (k === this.i) drawCursor(ctx, x + 6, y, this.t);
    });
    drawWindow(ctx, 6, 130, W - 12, 46);
    const id = list[this.i];
    if (this.noteT > 0) drawText(ctx, this.note, 16, 138, INK);
    else if (id && this.picking) {
      drawText(ctx, `How many? ▲▼  ×${this.qty}   Total $${this.price(id) * this.qty}`, 16, 138, INK);
      drawText(ctx, `You have ${count(id)}.`, 16, 150, MUTED);
    } else if (id) wrap(itemInfo(id).desc, W - 36).slice(0, 3).forEach((l, k) => drawText(ctx, l, 16, 138 + k * 10, INK));
  }
}

export function openShop(items: string[], selling: boolean): Promise<void> {
  return new Promise((r) => { const s = new ShopScene(items, selling); s.exit = r; g.scenes.push(s); });
}
