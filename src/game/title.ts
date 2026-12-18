// Title screen, save slots and making your keeper.
import type { Scene } from '../engine/scene.ts';
import { W, H } from '../engine/screen.ts';
import { drawText, drawTextCenter, textWidth } from '../engine/font.ts';
import { drawWindow, drawCursor, drawTab, INK, MUTED } from './ui/frame.ts';
import { charFrames, PLAYER_STYLES, HAIR_COLORS, SKIN_TONES, SHIRT_COLORS, defaultPlayerLook, type Look } from '../art/chars.ts';
import { toCanvas, type Img } from '../engine/canvas.ts';
import { kinImg } from './kinimg.ts';
import { g } from './game.ts';
import { fx } from './fx.ts';
import { SLOTS, slotSummary, loadSlot, newSave, writeSlot, deleteSlot, pinSlot, pinnedSlot, formatTime, type SaveData } from './save.ts';
import { Overworld, setCurrent } from './overworld.ts';
import { runScript } from './scripts.ts';
import { ChoiceScene, TextEntryScene, DialogScene } from './ui/dialog.ts';
import { getMap } from '../maps/index.ts';
import { net, wireOverworld } from './net.ts';
import { validCode } from '../../shared/protocol.ts';

const PANTS = ['#3c62b0', '#2a427a', '#4a3f63', '#7e5434', '#418a4a', '#545a7a'];

function bigText(s: string, color: string, outline: string): Img {
  const w = textWidth(s) + 2, h = 11;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  for (const [dx, dy] of [[0, 0], [2, 0], [0, 2], [2, 2], [1, 0], [0, 1], [2, 1], [1, 2]]) drawText(x, s, dx, dy, outline);
  drawText(x, s, 1, 1, color);
  return c;
}

export function startGame(slot: number, save: SaveData, isNew: boolean): void {
  g.slot = slot;
  g.save = save;
  pinSlot(slot);
  g.audio.setVolumes(save.options.music, save.options.sfx);
  const ow = new Overworld();
  setCurrent(ow);
  wireOverworld(ow);
  g.scenes.reset(ow);
  void fx.fadeTo(0, 0.6);
  if (isNew) void ow.run(() => runScript('intro', ow));
  // a shared link (?room=CODE) or the room from last time
  const code = (g.params.get('room') ?? '').toUpperCase();
  if (validCode(code)) net.join(code);
  else if (save.room && validCode(save.room)) net.join(save.room);
}

export class TitleScene implements Scene {
  private t = 0;
  private logo = bigText('KINLIGHT', '#ffd56a', '#2b2440');
  private stars = Array.from({ length: 50 }, (_, i) => [((i * 97) % 320), ((i * 53) % 90), (i % 5) / 5]);
  private busy = false;

  constructor() {
    g.audio.music('title');
  }

  update(dt: number): void {
    this.t += dt;
    if (this.busy) return;
    const inp = g.input;
    if (inp.pressed('a') || inp.pressed('menu')) {
      inp.consume();
      g.audio.sfx('ok');
      this.busy = true;
      g.scenes.push(new SlotScene(() => { this.busy = false; }));
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // night sky
    const grd = ctx.createLinearGradient(0, 0, 0, 120);
    grd.addColorStop(0, '#0d0b1a'); grd.addColorStop(1, '#2a2450');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, p] of this.stars) {
      const tw = Math.sin(this.t * 2 + p * 9) > 0.4;
      ctx.fillStyle = tw ? '#ffffff' : '#8a80b0';
      ctx.fillRect(x, y, 1, 1);
    }
    // the sea
    for (let y = 120; y < H; y += 3) {
      ctx.fillStyle = y % 6 ? '#1c3a6e' : '#244e8a';
      ctx.fillRect(0, y, W, 3);
    }
    for (let i = 0; i < 18; i++) {
      const x = (i * 41 + this.t * 8 * (1 + (i % 3))) % (W + 20) - 10, y = 124 + (i * 7) % 52;
      ctx.fillStyle = '#5cb4e6';
      ctx.fillRect(Math.round(x), y, 6, 1);
    }
    // the island and lighthouse
    ctx.fillStyle = '#16122a';
    ctx.beginPath(); ctx.moveTo(196, 124); ctx.quadraticCurveTo(250, 100, 320, 108); ctx.lineTo(320, 128); ctx.lineTo(196, 128); ctx.fill();
    ctx.fillStyle = '#e8e0d0'; ctx.fillRect(262, 52, 14, 56);
    ctx.fillStyle = '#c0402e'; for (let y = 60; y < 108; y += 14) ctx.fillRect(262, y, 14, 6);
    ctx.fillStyle = '#2b2440'; ctx.fillRect(259, 44, 20, 8); ctx.fillRect(264, 38, 10, 6);
    ctx.fillStyle = '#ffe9a0'; ctx.fillRect(263, 46, 12, 5);
    // sweeping beam
    const a = this.t * 0.9;
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.06 * Math.sin(this.t * 3);
    ctx.fillStyle = '#fff1b0';
    ctx.beginPath();
    ctx.moveTo(269, 48);
    ctx.lineTo(269 + Math.cos(a) * 420, 48 + Math.sin(a) * 60 - 22);
    ctx.lineTo(269 + Math.cos(a) * 420, 48 + Math.sin(a) * 60 + 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // logo
    const lw = this.logo.width * 3;
    ctx.drawImage(this.logo, Math.round((W - lw) / 2) - 40, 28 + Math.round(Math.sin(this.t * 1.5) * 2), lw, this.logo.height * 3);
    drawTextCenter(ctx, 'A two-keeper adventure', W / 2 - 40, 68, '#c8c0e0');
    // kin peeking
    ctx.drawImage(kinImg('flicker'), 24, 98 + Math.round(Math.sin(this.t * 2.4) * 3));
    if (Math.floor(this.t * 2) % 2 === 0 && !this.busy) drawTextCenter(ctx, 'Press Z or Enter', W / 2 - 40, 150, '#ffe9a0');
    drawText(ctx, '© 2026 Anugrah', 4, H - 10, '#6d6188');
  }
}

/** pick one of three save slots */
class SlotScene implements Scene {
  overlay = true;
  private i: number;
  private t = 0;
  private busy = false;
  private readonly back: () => void;

  constructor(back: () => void) {
    this.back = back;
    this.i = pinnedSlot() ?? 0;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.busy) return;
    const inp = g.input;
    if (inp.repeat('down')) { this.i = (this.i + 1) % SLOTS; g.audio.sfx('tick'); }
    if (inp.repeat('up')) { this.i = (this.i + SLOTS - 1) % SLOTS; g.audio.sfx('tick'); }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); this.back(); return; }
    if (inp.pressed('a')) { inp.consume(); g.audio.sfx('ok'); this.busy = true; void this.choose().finally(() => { this.busy = false; }); }
  }

  private ask(text: string, options: string[], cancel: number): Promise<number> {
    return new Promise((r) => {
      const box = new DialogScene(text, { hold: true }, () => {
        g.scenes.push(new ChoiceScene(options, (n) => { g.scenes.pop(box); r(n < 0 ? cancel : n); }, { cancel }));
      });
      g.scenes.push(box);
    });
  }

  private async choose(): Promise<void> {
    const slot = this.i;
    const sum = slotSummary(slot);
    if (sum) {
      const c = await this.ask(`${sum.name}'s journey.`, ['Continue', 'Start over', 'Back'], 2);
      if (c === 0) {
        const save = loadSlot(slot);
        if (!save) return;
        await fx.fadeTo(1, 0.4);
        startGame(slot, save, false);
        return;
      }
      if (c === 1) {
        const sure = await this.ask(`Erase ${sum.name}'s journey for good?`, ['No', 'Erase it'], 0);
        if (sure !== 1) return;
        deleteSlot(slot);
      } else return;
    }
    const name = await new Promise<string | null>((r) => g.scenes.push(new TextEntryScene('What is your name, keeper?', '', 10, r)));
    if (!name) return;
    const look = await new Promise<Look | null>((r) => g.scenes.push(new CreatorScene(slot, r)));
    if (!look) return;
    const save = newSave(name, look);
    writeSlot(slot, save);
    await fx.fadeTo(1, 0.5);
    startGame(slot, save, true);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.busy && g.scenes.top !== this && !(g.scenes.top instanceof DialogScene) && !(g.scenes.top instanceof ChoiceScene)) return;
    const x = 40, w = W - 80;
    drawTab(ctx, x + 6, 14, 'Choose a journey');
    for (let s = 0; s < SLOTS; s++) {
      const y = 26 + s * 34, sel = s === this.i;
      drawWindow(ctx, x, y, w, 30, { fill: sel ? '#fff6dc' : '#efe3c8', rivets: sel });
      const sum = slotSummary(s);
      if (sum) {
        ctx.drawImage(toCanvas(charFrames(sum.look).down[0]), x + 8, y + 5);
        drawText(ctx, sum.name, x + 30, y + 5, INK);
        drawText(ctx, `${getMapName(sum.place)}  ·  ${formatTime(sum.playTime)}`, x + 30, y + 17, MUTED);
        drawText(ctx, `Prisms ${sum.prisms}/4   Kin ${sum.caught}`, x + w - 104, y + 5, INK);
      } else {
        drawText(ctx, 'Empty: start a new journey', x + 30, y + 11, MUTED);
      }
      if (sel) drawCursor(ctx, x - 10, y + 11, this.t);
    }
    drawText(ctx, 'Each player keeps their own journey on their own Mac.', 26, 132, '#c8c0e0');
  }
}

function getMapName(id: string): string {
  try { return getMap(id).name; } catch { return id; }
}

/** choose how your keeper looks */
class CreatorScene implements Scene {
  overlay = false;
  private row = 0;
  private t = 0;
  private v = { style: 0, hair: 1, skin: 1, shirt: 0, pants: 0 };
  private readonly done: (l: Look | null) => void;

  constructor(slot: number, done: (l: Look | null) => void) {
    this.done = done;
    const d = defaultPlayerLook(slot);
    this.v = {
      style: Math.max(0, PLAYER_STYLES.indexOf(d.style)), hair: Math.max(0, HAIR_COLORS.indexOf(d.hair)),
      skin: Math.max(0, SKIN_TONES.indexOf(d.skin)), shirt: Math.max(0, SHIRT_COLORS.indexOf(d.shirt)), pants: Math.max(0, PANTS.indexOf(d.pants)),
    };
  }

  private look(): Look {
    return { style: PLAYER_STYLES[this.v.style], hair: HAIR_COLORS[this.v.hair], skin: SKIN_TONES[this.v.skin], shirt: SHIRT_COLORS[this.v.shirt], pants: PANTS[this.v.pants] };
  }

  update(dt: number): void {
    this.t += dt;
    const inp = g.input;
    const rows = 6;
    if (inp.repeat('down')) { this.row = (this.row + 1) % rows; g.audio.sfx('tick'); }
    if (inp.repeat('up')) { this.row = (this.row + rows - 1) % rows; g.audio.sfx('tick'); }
    const d = inp.repeat('right') ? 1 : inp.repeat('left') ? -1 : 0;
    if (d && this.row < 5) {
      const keys = ['style', 'hair', 'skin', 'shirt', 'pants'] as const;
      const lens = [PLAYER_STYLES.length, HAIR_COLORS.length, SKIN_TONES.length, SHIRT_COLORS.length, PANTS.length];
      const k = keys[this.row];
      this.v[k] = (this.v[k] + d + lens[this.row]) % lens[this.row];
      g.audio.sfx('tick');
    }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); this.done(null); return; }
    if (inp.pressed('a') && this.row === 5) { inp.consume(); g.audio.sfx('ok'); g.scenes.pop(this); this.done(this.look()); }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#2b2440';
    ctx.fillRect(0, 0, W, H);
    drawTab(ctx, 10, 8, 'Your keeper');
    drawWindow(ctx, 14, 24, 110, 140, { fill: '#efe3c8' });
    const frames = charFrames(this.look());
    const dirs = ['down', 'left', 'up', 'right'] as const;
    const dir = dirs[Math.floor(this.t / 1.2) % 4];
    const f = frames[dir][Math.floor(this.t * 4) % 2 ? 1 : 2];
    ctx.drawImage(toCanvas(f), 37, 46, 64, 80);
    drawWindow(ctx, 132, 24, 176, 140);
    const labels = ['Hair', 'Hair colour', 'Skin', 'Top', 'Trousers', 'Done!'];
    const vals = [PLAYER_STYLES[this.v.style], HAIR_COLORS[this.v.hair], SKIN_TONES[this.v.skin], SHIRT_COLORS[this.v.shirt], PANTS[this.v.pants]];
    labels.forEach((l, i) => {
      const y = 36 + i * 20;
      drawText(ctx, l, 152, y, INK);
      if (i === 0) drawText(ctx, `◀ ${vals[0]} ▶`, 232, y, INK);
      else if (i < 5) {
        drawText(ctx, '◀', 232, y, INK);
        ctx.fillStyle = '#2b2440'; ctx.fillRect(243, y, 22, 9);
        ctx.fillStyle = vals[i]; ctx.fillRect(244, y + 1, 20, 7);
        drawText(ctx, '▶', 270, y, INK);
      }
      if (i === this.row) drawCursor(ctx, 140, y, this.t);
    });
    drawText(ctx, '▲▼ pick  ◀▶ change', 152, 152, MUTED);
  }
}
