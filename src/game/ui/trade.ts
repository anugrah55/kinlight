// Screens for playing together: waiting on an answer, and the trade table.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight, drawTextCenter } from '../../engine/font.ts';
import { drawWindow, drawTab, drawCursor, drawBar, hpColor, INK, MUTED, PAPER2 } from './frame.ts';
import { kinImg } from '../kinimg.ts';
import { g, sv } from '../game.ts';
import { stats, kinName, type Kin } from '../../../shared/creature.ts';
import { MOVES } from '../../../shared/moves.ts';
import type { TradeView } from '../../../shared/protocol.ts';

export interface WaitResult { kind: 'yes' | 'no' | 'busy' | 'cancelled' | 'error'; msg?: string; byOther?: boolean }

/** "Waiting for ... to answer" with X to give up */
export class WaitScene implements Scene {
  overlay = true;
  readonly done: Promise<WaitResult>;
  private resolve!: (r: WaitResult) => void;
  private t = 0;
  private finished = false;
  private readonly text: string;
  private readonly onCancel: () => void;

  constructor(text: string, onCancel: () => void) {
    this.text = text;
    this.onCancel = onCancel;
    this.done = new Promise((r) => { this.resolve = r; });
  }

  finish(kind: WaitResult['kind'], msg?: string): void {
    if (this.finished) return;
    this.finished = true;
    g.scenes.pop(this);
    this.resolve({ kind, msg, byOther: kind === 'cancelled' });
  }

  update(dt: number): void {
    this.t += dt;
    if (this.t > 65) { this.onCancel(); this.finish('error', 'No answer came. Try again later.'); return; }
    if (g.input.pressed('b')) {
      g.input.consume();
      g.audio.sfx('back');
      this.onCancel();
      if (!this.finished) { this.finished = true; g.scenes.pop(this); this.resolve({ kind: 'cancelled', byOther: false }); }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    drawWindow(ctx, 6, H - 46, W - 12, 40);
    drawText(ctx, this.text + '.'.repeat(Math.floor(this.t * 2) % 4), 16, H - 38, INK);
    drawText(ctx, 'X: stop waiting', 16, H - 22, MUTED);
  }
}

/** the trade table: pick a kin to offer, see what the other keeper offers, both confirm */
export class TradeScene implements Scene {
  private i = 0;
  private t = 0;
  private view: TradeView;
  private otherName: string;
  private note = '';
  private noteT = 0;
  private closing = false;
  private readonly onClose: () => void;
  readonly send: (m: { t: 'offer'; kin: Kin | null } | { t: 'confirm'; yes: boolean } | { t: 'leaveTrade' }) => void;

  constructor(name: string, view: TradeView, send: TradeScene['send'], onClose: () => void) {
    this.otherName = name;
    this.view = view;
    this.send = send;
    this.onClose = onClose;
  }

  private all(): Kin[] {
    return [...sv().party, ...sv().box];
  }

  update2(_with: string, name: string, view: TradeView): void {
    const changed = (view.theirs?.uid ?? null) !== (this.view.theirs?.uid ?? null);
    this.otherName = name;
    this.view = view;
    if (changed && view.theirs) { this.say(`${name} offers ${kinName(view.theirs)}.`); g.audio.sfx('blip'); }
  }

  close(reason: string, good = false): void {
    if (this.closing) return;
    this.closing = true;
    g.audio.sfx(good ? 'caught' : 'back');
    this.say(reason);
    this.noteT = 2.2;
  }

  private say(s: string): void {
    this.note = s;
    this.noteT = 2.4;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.noteT > 0) { this.noteT -= dt; if (this.noteT <= 0 && this.closing) { g.scenes.pop(this); this.onClose(); } }
    if (this.closing) return;
    const inp = g.input, list = this.all();
    if (inp.repeat('down') && this.i < list.length - 1) { this.i++; g.audio.sfx('tick'); }
    if (inp.repeat('up') && this.i > 0) { this.i--; g.audio.sfx('tick'); }
    if (inp.pressed('b')) { inp.consume(); this.send({ t: 'leaveTrade' }); this.close('You left the trade.'); return; }
    if (inp.pressed('a') && list[this.i]) {
      inp.consume();
      const k = list[this.i];
      const s = sv();
      const fighters = s.party.filter((p) => p.hp > 0 && p.uid !== k.uid).length;
      if (s.party.some((p) => p.uid === k.uid) && fighters === 0) { g.audio.sfx('error'); this.say('Keep at least one kin who can battle on your team.'); return; }
      g.audio.sfx('ok');
      this.send({ t: 'offer', kin: this.view.mine === k.uid ? null : k });
    }
    if (inp.pressed('menu')) {
      inp.consume();
      if (!this.view.mine || !this.view.theirs) { g.audio.sfx('error'); this.say('Both keepers need to put up a kin first.'); return; }
      g.audio.sfx('ok');
      this.send({ t: 'confirm', yes: !this.view.myOk });
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#2e4a3c';
    ctx.fillRect(0, 0, W, H);
    drawTab(ctx, 8, 4, `Trading with ${this.otherName}`);
    // my kin
    drawWindow(ctx, 6, 18, 150, 130);
    const list = this.all();
    const start = Math.max(0, Math.min(this.i - 4, list.length - 9));
    list.slice(start, start + 9).forEach((k, j) => {
      const idx = start + j, y = 25 + j * 13;
      if (idx === this.i) drawCursor(ctx, 12, y, this.t);
      ctx.drawImage(kinImg(k.species, k.radiant), 8, 8, 32, 32, 20, y - 3, 13, 13);
      drawText(ctx, kinName(k), 36, y, this.view.mine === k.uid ? '#c9651e' : INK);
      drawTextRight(ctx, `Lv${k.level}`, 150, y, MUTED);
    });
    // their offer
    drawWindow(ctx, 162, 18, 152, 130, { fill: PAPER2 });
    const th = this.view.theirs;
    if (th) {
      ctx.drawImage(kinImg(th.species, th.radiant), 170, 22);
      drawText(ctx, kinName(th), 220, 26, INK);
      drawText(ctx, `Lv${th.level}`, 220, 38, INK);
      const mx = stats(th).hp;
      drawBar(ctx, 220, 52, 86, 3, mx ? th.hp / mx : 0, hpColor(mx ? th.hp / mx : 0));
      th.moves.slice(0, 4).forEach((m, j) => drawText(ctx, MOVES[m]?.name ?? m, 172, 76 + j * 11, INK));
      drawText(ctx, this.view.theirOk ? 'Ready!' : 'Deciding...', 220, 132, this.view.theirOk ? '#3c8a3c' : MUTED);
    } else {
      drawTextCenter(ctx, `${this.otherName} is choosing...`, 238, 76, MUTED);
    }
    drawWindow(ctx, 6, 152, W - 12, 24, { rivets: false });
    const help = this.view.mine && this.view.theirs ? (this.view.myOk ? 'Waiting for them to confirm. Enter: undo' : 'Enter: confirm the trade') : 'Z: offer the chosen kin';
    drawText(ctx, this.noteT > 0 ? this.note : `${help}   X: leave`, 14, 159, this.noteT > 0 ? INK : MUTED);
  }
}

export function openTrade(otherId: string, name: string, view: TradeView, onClose: () => void): TradeScene {
  void otherId;
  // imported lazily to avoid a module cycle with net.ts
  const s = new TradeScene(name, view, (m) => sendFn?.(m), onClose);
  g.scenes.push(s);
  return s;
}

let sendFn: ((m: unknown) => void) | null = null;
export function setTradeSender(f: (m: unknown) => void): void {
  sendFn = f;
}
