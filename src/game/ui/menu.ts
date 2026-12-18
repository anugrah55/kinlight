// The start menu: a row of icons along the bottom of the screen.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextCenter, drawTextRight } from '../../engine/font.ts';
import { drawWindow, drawTab, INK, MUTED } from './frame.ts';
import { PixelBuffer, hex } from '../../engine/pixel.ts';
import { cached, type Img } from '../../engine/canvas.ts';
import { g, sv } from '../game.ts';
import { writeSlot, formatTime } from '../save.ts';
import { pickFromParty, type PartyEntry } from './party.ts';
import { pickItem } from './bag.ts';
import { SummaryScene } from './summary.ts';
import { openOptions } from './options.ts';
import { openCard } from './card.ts';
import { openLog } from './log.ts';
import { openLink } from './link.ts';
import { say, ask } from '../script.ts';
import { item as itemInfo } from '../../../shared/items.ts';
import { stats, kinName, type Kin } from '../../../shared/creature.ts';
import { removeItem } from '../inventory.ts';
import type { Overworld } from '../overworld.ts';

const ICONS: Record<string, { rows: string[]; pal: Record<string, string> }> = {
  Team: { rows: ['..##...##..', '.####.####.', '.####.####.', '..##...##..', '##.......##', '##..###..##', '...#####...', '..#######..', '..#######..', '...#####...'], pal: { '#': '#e0584c' } },
  Bag: { rows: ['...#####...', '..#.....#..', '..#.....#..', '.#########.', '#ooooooooo#', '#ooo###ooo#', '#ooo#y#ooo#', '#ooooooooo#', '#ooooooooo#', '.#########.'], pal: { '#': '#7c5232', o: '#d39d62', y: '#ffd56a' } },
  Log: { rows: ['###########', '#oooo#oooo#', '#o##o#o##o#', '#oooo#oooo#', '#o##o#o##o#', '#oooo#oooo#', '#o##o#o##o#', '#oooo#oooo#', '###########'], pal: { '#': '#3c62b0', o: '#fbf5e6' } },
  Card: { rows: ['###########', '#ooooooooo#', '#o##ooxxxo#', '#o##oooooo#', '#o##ooxxxo#', '#ooooooooo#', '#oxxxxxxxo#', '#ooooooooo#', '###########'], pal: { '#': '#3fb0a0', o: '#e6fff8', x: '#4a3f63' } },
  Link: { rows: ['.###.......', '#...#......', '#...#......', '#...######.', '.###.#...#.', '.....#...#.', '.....#...#.', '.....######', '.........#.'], pal: { '#': '#f2b544' } },
  Save: { rows: ['........##.', '.......#o#.', '......#oo#.', '.....#oo#..', '....#oo#...', '...#oo#....', '..#oo#.....', '..##.......', '.#.........', '#..........'], pal: { '#': '#4a3f63', o: '#fbf5e6' } },
  Options: { rows: ['....###....', '.##.#o#.##.', '.#o##o##o#.', '..#ooooo#..', '###oo#oo###', '#ooo#.#ooo#', '###oo#oo###', '..#ooooo#..', '.#o##o##o#.', '.##.#o#.##.', '....###....'], pal: { '#': '#727a9a', o: '#bdb7cc' } },
};
const ORDER = ['Team', 'Bag', 'Log', 'Card', 'Link', 'Save', 'Options'];

function icon(name: string): Img {
  return cached(`icon:${name}`, () => {
    const d = ICONS[name];
    const b = new PixelBuffer(13, 13);
    const pal: Record<string, number> = {};
    for (const [k, v] of Object.entries(d.pal)) pal[k] = hex(v);
    b.grid(1, 1, d.rows, pal);
    b.outline(hex('#2b2440'));
    return b;
  });
}

export class MenuScene implements Scene {
  overlay = true;
  private i = 0;
  private t = 0;
  private busy = false;
  private readonly ow: Overworld;

  constructor(ow: Overworld, start = 0) {
    this.ow = ow;
    this.i = start;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.busy) return;
    const inp = g.input;
    if (inp.repeat('right')) { this.i = (this.i + 1) % ORDER.length; g.audio.sfx('tick'); }
    if (inp.repeat('left')) { this.i = (this.i + ORDER.length - 1) % ORDER.length; g.audio.sfx('tick'); }
    if (inp.pressed('b') || inp.pressed('menu')) { inp.consume(); g.audio.sfx('back'); g.scenes.pop(this); return; }
    if (inp.pressed('a')) {
      inp.consume();
      g.audio.sfx('ok');
      this.busy = true;
      void this.open(ORDER[this.i]).finally(() => { this.busy = false; });
    }
  }

  private async open(name: string): Promise<void> {
    switch (name) {
      case 'Team': return openTeam();
      case 'Bag': return openBag();
      case 'Log': return openLog();
      case 'Card': return openCard();
      case 'Link': g.scenes.pop(this); return openLink(this.ow);
      case 'Save': return saveGame();
      case 'Options': return openOptions();
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.busy && g.scenes.top !== this) return;
    const n = ORDER.length, gap = 30, w = n * gap + 10, x0 = Math.floor((W - w) / 2), y0 = H - 30;
    drawWindow(ctx, x0, y0, w, 26);
    ORDER.forEach((name, i) => {
      const x = x0 + 8 + i * gap, sel = i === this.i;
      const lift = sel ? 2 + Math.round(Math.sin(this.t * 6)) : 0;
      if (sel) { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 2, y0 + 5 - lift, 17, 17); }
      ctx.drawImage(icon(name), x, y0 + 7 - lift);
    });
    const label = ORDER[this.i];
    const lx = x0 + 8 + this.i * gap + 6;
    drawTab(ctx, Math.max(4, Math.min(W - 60, lx - label.length * 3 - 5)), y0 - 13, label);
    const s = sv();
    drawWindow(ctx, W - 92, 4, 88, 30, { rivets: false });
    drawText(ctx, s.name, W - 84, 9, INK);
    drawTextRight(ctx, `$${s.money}`, W - 12, 9, INK);
    drawText(ctx, formatTime(s.playTime), W - 84, 20, MUTED);
    void drawTextCenter;
  }
}

export function openMenu(ow: Overworld): void {
  g.scenes.push(new MenuScene(ow));
}

export function partyEntries(list: Kin[]): PartyEntry[] {
  return list.map((k) => ({ species: k.species, name: kinName(k), level: k.level, hp: k.hp, maxHp: stats(k).hp, status: k.status, radiant: k.radiant }));
}

async function openTeam(): Promise<void> {
  const s = sv();
  let start = 0;
  for (;;) {
    if (!s.party.length) { await say('You don\'t have any kin yet.'); return; }
    const i = await pickFromParty({ title: 'Team', entries: partyEntries(s.party), canCancel: true, mode: 'view', start });
    if (i < 0) return;
    start = i;
    const c = await ask(`${kinName(s.party[i])}?`, ['Summary', 'Move', 'Cancel'], { cancel: 2 });
    if (c === 0) {
      await new Promise<void>((r) => { const sc = new SummaryScene(s.party, i); sc.exit = r; g.scenes.push(sc); });
    } else if (c === 1) {
      const j = await pickFromParty({ title: 'Move to where?', entries: partyEntries(s.party), canCancel: true, mode: 'swap', start: i, marked: i });
      if (j >= 0 && j !== i) { [s.party[i], s.party[j]] = [s.party[j], s.party[i]]; start = j; }
    }
  }
}

async function openBag(): Promise<void> {
  const s = sv();
  for (;;) {
    const id = await pickItem({ battle: false });
    if (!id) return;
    const it = itemInfo(id);
    if (it.kind === 'key' || it.kind === 'lantern') { await say(it.desc); continue; }
    if (it.kind === 'ward') {
      if (s.ward > 0) { await say('A Smoke Bell is already ringing.'); continue; }
      removeItem(id);
      s.ward = it.power ?? 120;
      g.audio.sfx('sparkle');
      await say('You rang the Smoke Bell. A gentle haze keeps weaker wild kin away.');
      return;
    }
    if (!s.party.length) { await say('There\'s nobody to use it on.'); continue; }
    const i = await pickFromParty({ title: `Use ${it.name} on...`, entries: partyEntries(s.party), canCancel: true, mode: 'item' });
    if (i < 0) continue;
    const k = s.party[i], max = stats(k).hp;
    if (it.kind === 'heal') {
      if (k.hp <= 0 || k.hp >= max) { await say('It won\'t have any effect.'); continue; }
      const before = k.hp;
      k.hp = Math.min(max, k.hp + (it.power ?? 20));
      removeItem(id);
      g.audio.sfx('heal');
      await say(`${kinName(k)} got ${k.hp - before} HP back.`);
    } else if (it.kind === 'cure') {
      if (!k.status || k.hp <= 0) { await say('It won\'t have any effect.'); continue; }
      k.status = null;
      removeItem(id);
      g.audio.sfx('heal');
      await say(`${kinName(k)} feels like itself again.`);
    } else if (it.kind === 'revive') {
      if (k.hp > 0) { await say('It won\'t have any effect.'); continue; }
      k.hp = Math.max(1, Math.floor(max * (it.power ?? 0.5)));
      k.status = null;
      removeItem(id);
      g.audio.sfx('heal');
      await say(`${kinName(k)} is back on its feet!`);
    }
  }
}

export async function saveGame(): Promise<void> {
  const s = sv();
  if (await ask('Save your journey?', ['Save', 'Cancel'], { cancel: 1 }) !== 0) return;
  const ok = writeSlot(g.slot, s);
  g.audio.sfx(ok ? 'save' : 'error');
  await say(ok ? `${s.name} saved the journey.` : 'Saving failed. Is the browser storage full?');
}
