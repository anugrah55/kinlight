// The battle screen: plays the engine's events back as animation and text, and asks the player for
// actions. It works the same whether the battle runs locally (wild kin, trainers) or on the server.
import type { Scene } from '../../engine/scene.ts';
import { W, H } from '../../engine/screen.ts';
import { drawText, drawTextRight, textWidth, wrap, LINE_H } from '../../engine/font.ts';
import { drawWindow, drawBar, drawCursor, hpColor, drawPanel, INK, MUTED, PAPER2 } from '../ui/frame.ts';
import { battleBackground, BG_H, FOE_SPOT, MY_SPOT } from './bg.ts';
import { kinImg, kinSilhouette } from '../kinimg.ts';
import { charFrames, type Look } from '../../art/chars.ts';
import { toCanvas, type Img } from '../../engine/canvas.ts';
import { g, sv } from '../game.ts';
import { fx } from '../fx.ts';
import { wait } from '../tasks.ts';
import { ChoiceScene, TextEntryScene } from '../ui/dialog.ts';
import { pickFromParty, type PartyEntry } from '../ui/party.ts';
import { pickItem } from '../ui/bag.ts';
import { MOVES } from '../../../shared/moves.ts';
import type { Status, StatId } from '../../../shared/moves.ts';
import { item as itemInfo } from '../../../shared/items.ts';
import { TYPE_NAMES } from '../../../shared/types.ts';
import { TYPE_COLORS } from '../../art/palette.ts';
import { posKey, trainerAt, type BattleEvent, type Action, type Pos, type BKin, type BattleKind } from '../../../shared/battle.ts';
import { gainXp, kinName, xpToNext, xpYield, calcStats, maxSp, type Kin } from '../../../shared/creature.ts';
import { removeItem, count, addKin, aName } from '../inventory.ts';
import type { BattleDriver } from './driver.ts';
import type { BattleBg } from '../../maps/types.ts';

export type BattleResult = 'win' | 'lose' | 'run' | 'caught' | 'draw' | 'forfeit';

export interface BattleOpts {
  kind: BattleKind;
  bg: BattleBg;
  driver: BattleDriver;
  side: number;
  slot: number;
  music: string;
  foeName?: string;
  foeLook?: Look;
  trainerLose?: string;
  prize?: number;
  /** the wild kin as a full record, so it can join the team when befriended */
  wild?: Kin;
  /** a friendly battle: losing is not a blackout (the first rival battle) */
  friendly?: boolean;
}

interface Disp {
  pos: Pos;
  species: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  shown: number;
  status: Status | null;
  radiant: boolean;
  boss: number;
  visible: boolean;
  ox: number;
  oy: number;
  alpha: number;
  flash: number;
  scale: number;
  tint: string | null;
}

interface Particle { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; color: string; size: number }

const SPEEDS = [40, 70, 140, 9999];
const STATUS_WORD: Record<Status, string> = { burn: 'burned', jolt: 'jolted', sleep: 'asleep', blight: 'blighted' };
const STATUS_TAG: Record<Status, [string, string]> = { burn: ['BRN', '#f07a3a'], jolt: ['JLT', '#f2c534'], sleep: ['SLP', '#9a90b8'], blight: ['BLT', '#9068cc'] };
const STAT_NAME: Record<StatId, string> = { atk: 'Attack', def: 'Defence', spd: 'Speed' };

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lanternSprite(): Img {
  const c = document.createElement('canvas');
  c.width = 10; c.height = 14;
  const x = c.getContext('2d')!;
  x.fillStyle = INK; x.fillRect(3, 0, 4, 2); x.fillRect(1, 2, 8, 12);
  x.fillStyle = '#c98a2c'; x.fillRect(2, 3, 6, 1); x.fillRect(2, 12, 6, 1);
  x.fillStyle = '#ffe9a0'; x.fillRect(2, 4, 6, 8);
  x.fillStyle = '#fffbe0'; x.fillRect(3, 5, 2, 4);
  return c;
}

export class BattleScene implements Scene {
  private readonly o: BattleOpts;
  private readonly driver: BattleDriver;
  private readonly side: number;
  private readonly slot: number;
  private t = 0;
  private disp = new Map<string, Disp>();
  private tweens: { t: number; d: number; fn: (k: number) => void; done: () => void }[] = [];
  private parts: Particle[] = [];
  private bolts: { pts: [number, number][]; life: number }[] = [];
  // message box
  private text = '';
  private shown = 0;
  private msgMode: 'auto' | 'key' = 'auto';
  private msgT = 0;
  private msgDone: (() => void) | null = null;
  private persistent = '';
  // menus
  private menu: { kind: 'action' | 'move'; i: number; done: (n: number) => void } | null = null;
  private actionLabels: string[] = [];
  // intro figures
  private trainerFig: { img: Img; x: number; alpha: number } | null = null;
  private playerFig: { img: Img; x: number } | null = null;
  private lantern: { x: number; y: number; ring: number; glow: number; broken: boolean; img: Img } | null = null;
  private introDone = false;
  /** kin that levelled up this battle (checked for growth afterwards) */
  readonly levelled = new Set<string>();

  constructor(o: BattleOpts) {
    this.o = o;
    this.driver = o.driver;
    this.side = o.side;
    this.slot = o.slot;
    const back = charFrames(sv().look).up[0];
    this.playerFig = { img: toCanvas(back), x: MY_SPOT.x - 32 };
    if (o.foeLook) this.trainerFig = { img: toCanvas(charFrames(o.foeLook).down[0]), x: FOE_SPOT.x - 24, alpha: 1 };
  }

  // ------------------------------------------------------------------ helpers
  private me(): BKin | null {
    const tr = trainerAt(this.driver.state, { side: this.side, slot: this.slot });
    return tr && tr.active >= 0 ? tr.party[tr.active] ?? null : null;
  }

  private myTrainer() {
    return trainerAt(this.driver.state, { side: this.side, slot: this.slot })!;
  }

  private saveKin(uid: string): Kin | undefined {
    return sv().party.find((k) => k.uid === uid);
  }

  private who(p: Pos, start = true): string {
    const d = this.disp.get(posKey(p));
    const name = d?.name ?? 'It';
    if (p.side === this.side) {
      if (p.slot === this.slot) return name;
      const ally = trainerAt(this.driver.state, p)?.name ?? 'Ally';
      return `${ally}'s ${name}`;
    }
    if (this.o.kind === 'wild') return `${start ? 'Wild' : 'wild'} ${name}`;
    if (this.o.kind === 'pvp') return `${this.o.foeName ?? 'Rival'}'s ${name}`;
    if (this.o.kind === 'raid') return `${start ? 'The' : 'the'} squall ${name}`;
    return `${start ? 'Foe' : 'foe'} ${name}`;
  }

  private spot(p: Pos): { x: number; y: number; scale: number } {
    if (p.side === this.side) {
      if (p.slot === this.slot) return { x: MY_SPOT.x, y: MY_SPOT.y, scale: 2 };
      return { x: 158, y: 116, scale: 1 };
    }
    const d = this.disp.get(posKey(p));
    if (d && d.boss > 1) return { x: FOE_SPOT.x, y: FOE_SPOT.y + 6, scale: 2 };
    return p.slot === 0 ? { x: FOE_SPOT.x, y: FOE_SPOT.y, scale: 1 } : { x: 286, y: 76, scale: 1 };
  }

  private center(p: Pos): { x: number; y: number } {
    const s = this.spot(p);
    return { x: s.x, y: s.y - 22 * s.scale };
  }

  tween(d: number, fn: (k: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.push({ t: 0, d, fn, done }));
  }

  msg(s: string, mode: 'auto' | 'key' = 'auto'): Promise<void> {
    this.text = s;
    this.shown = 0;
    this.msgMode = mode;
    this.msgT = 0;
    this.persistent = '';
    return new Promise((r) => { this.msgDone = r; });
  }

  private choose(options: string[], cancel = -1): Promise<number> {
    return new Promise((r) => g.scenes.push(new ChoiceScene(options, r, { cancel, x: W - Math.max(...options.map(textWidth)) - 34, y: 134 - options.length * 12 - 12 })));
  }

  private async yesNo(q: string): Promise<boolean> {
    this.text = q; this.shown = q.length; this.msgDone = null; this.persistent = q;
    const n = await this.choose(['Yes', 'No'], 1);
    this.persistent = '';
    return n === 0;
  }

  // ------------------------------------------------------------------ main flow
  async run(): Promise<BattleResult> {
    await this.intro();
    await this.play(this.driver.initial);
    this.introDone = true;
    while (!this.driver.state.over) {
      const need = this.driver.state.need.find((n) => n.side === this.side && n.slot === this.slot);
      if (need) {
        const a = need.kind === 'replace' ? await this.chooseReplacement() : await this.chooseAction();
        this.driver.act(a);
        if (!this.driver.local && a.kind !== 'forfeit') this.persistent = this.o.kind === 'raid' ? 'Waiting for your partner...' : `Waiting for ${this.o.foeName ?? 'the other player'}...`;
      } else if (this.driver.local) {
        break;
      } else {
        this.persistent = `Waiting for ${this.o.foeName ?? 'the other player'}...`;
      }
      const events = await this.driver.next();
      this.persistent = '';
      await this.play(events);
    }
    return this.outro();
  }

  private async intro(): Promise<void> {
    const st = this.driver.state;
    // show the foe right away for wild battles; trainers send theirs out after their line
    if (this.o.kind === 'wild') {
      const foe = st.sides[1 - this.side][0];
      const k = foe.party[foe.active];
      const d = this.makeDisp({ side: 1 - this.side, slot: 0 }, k);
      d.ox = 130;
      await this.tween(0.55, (t) => { d.ox = Math.round(130 * (1 - t)); });
      const where = this.o.bg === 'cave' ? 'swoops out of the dark!' : this.o.bg === 'beach' ? 'scuttles out of the sand!' : this.o.bg === 'forest' ? 'rustles out of the undergrowth!' : 'bursts out of the tall grass!';
      await this.msg(`${k.name} ${where}`);
    } else if (this.trainerFig) {
      const tf = this.trainerFig;
      tf.x = W + 10;
      await this.tween(0.5, (t) => { tf.x = Math.round(lerp(W + 10, FOE_SPOT.x - 24, t)); });
      await this.msg(this.o.kind === 'pvp' ? `${this.o.foeName} wants to battle!` : `${this.o.foeName} challenges you!`, 'key');
      await this.tween(0.35, (t) => { tf.x = Math.round(lerp(FOE_SPOT.x - 24, W + 10, t)); });
      this.trainerFig = null;
    } else {
      await this.msg(this.o.kind === 'raid' ? 'A squall kin roars out of the storm!' : 'The battle begins!');
    }
  }

  private makeDisp(p: Pos, k: { species: string; name: string; level: number; hp: number; maxHp: number; status: Status | null; radiant?: boolean; boss?: number }): Disp {
    const d: Disp = {
      pos: p, species: k.species, name: k.name, level: k.level, hp: k.hp, maxHp: k.maxHp, shown: k.hp,
      status: k.status, radiant: !!k.radiant, boss: k.boss ?? 0, visible: true, ox: 0, oy: 0, alpha: 1, flash: 0, scale: 1, tint: null,
    };
    this.disp.set(posKey(p), d);
    return d;
  }

  private async play(events: BattleEvent[]): Promise<void> {
    for (const e of events) await this.playOne(e);
  }

  private async playOne(e: BattleEvent): Promise<void> {
    switch (e.t) {
      case 'send': return this.evSend(e);
      case 'recall': {
        const d = this.disp.get(posKey(e.who));
        await this.msg(e.who.side === this.side ? `${d?.name}, come back!` : `${this.o.foeName ?? 'The foe'} calls ${d?.name} back.`);
        if (d) await this.tween(0.3, (t) => { d.alpha = 1 - t; d.tint = '#ffffff'; });
        if (d) d.visible = false;
        return;
      }
      case 'move': {
        const m = MOVES[e.move];
        if (e.flail) await this.msg(`${this.who(e.who)} has no SP left and flails about!`);
        else await this.msg(`${this.who(e.who)} uses ${m.name}!`);
        await this.animateMove(e.who, m.id);
        return;
      }
      case 'miss': await this.msg(`${this.who(e.target)} dodged it!`); return;
      case 'dmg': return this.evDamage(e);
      case 'heal': {
        const d = this.disp.get(posKey(e.target));
        if (!d) return;
        d.hp = e.hp;
        g.audio.sfx('heal');
        await this.drainTo(d);
        if (e.amount > 0) await this.msg(`${this.who(e.target)} got some HP back!`);
        return;
      }
      case 'status': {
        const d = this.disp.get(posKey(e.target));
        const n = this.who(e.target);
        if (e.fail === 'has') { await this.msg(`${n} is already ${d?.status ? STATUS_WORD[d.status] : 'affected'}!`); return; }
        if (e.fail === 'immune') { await this.msg(`It has no effect on ${this.who(e.target, false)}.`); return; }
        if (d) d.status = e.status;
        if (!e.status) { await this.msg(`${n} is feeling like itself again!`); return; }
        g.audio.sfx('statDown');
        if (d) await this.pulse(d, STATUS_TAG[e.status][1]);
        const line = { burn: `${n} was burned!`, jolt: `${n} is jolted! It may seize up.`, sleep: `${n} fell asleep!`, blight: `${n} is blighted!` }[e.status];
        await this.msg(line);
        return;
      }
      case 'stat': {
        const n = this.who(e.target);
        const d = this.disp.get(posKey(e.target));
        if (e.capped) { await this.msg(`${n}'s ${STAT_NAME[e.stat]} can't go any ${e.delta > 0 ? 'higher' : 'lower'}!`); return; }
        g.audio.sfx(e.delta > 0 ? 'statUp' : 'statDown');
        if (d) await this.pulse(d, e.delta > 0 ? '#ffb347' : '#7ab4f0');
        await this.msg(`${n}'s ${STAT_NAME[e.stat]} ${e.delta > 0 ? 'rose' : 'fell'}${Math.abs(e.delta) > 1 ? ' sharply' : ''}!`);
        return;
      }
      case 'faint': {
        const d = this.disp.get(posKey(e.target));
        if (!d) return;
        g.audio.sfx('faint');
        await this.tween(0.5, (t) => { d.oy = Math.round(t * 18); d.alpha = 1 - t; });
        d.visible = false;
        await this.msg(`${this.who(e.target)} is worn out!`);
        if (e.target.side !== this.side) await this.awardXp(d, e.participants);
        return;
      }
      case 'skip': await this.msg(e.reason === 'sleep' ? `${this.who(e.who)} is fast asleep.` : `${this.who(e.who)} seized up from the jolt!`); return;
      case 'wake': {
        const d = this.disp.get(posKey(e.who));
        if (d) d.status = null;
        await this.msg(`${this.who(e.who)} woke up!`);
        return;
      }
      case 'catch': return this.evCatch(e);
      case 'run':
        if (e.success) { g.audio.sfx('run'); await this.msg('You slipped away safely!'); }
        else await this.msg(`The ${this.disp.get(posKey({ side: 1 - this.side, slot: 0 }))?.name ?? 'kin'} cut you off! No escape!`);
        return;
      case 'item': {
        const it = itemInfo(e.item);
        const tr = trainerAt(this.driver.state, e.who);
        const k = tr?.party[e.target];
        await this.msg(`${e.who.side === this.side ? sv().name : tr?.name ?? 'The foe'} used ${aName(it.name)}${k ? ` on ${k.name}` : ''}!`);
        if (k && tr && tr.active === e.target) {
          const d = this.disp.get(posKey(e.who));
          if (d) { d.status = k.status; }
        }
        return;
      }
      case 'text': await this.msg(e.s); return;
      case 'end': return;
    }
  }

  private async evSend(e: Extract<BattleEvent, { t: 'send' }>): Promise<void> {
    const mine = e.who.side === this.side;
    const old = this.disp.get(posKey(e.who));
    if (!mine && this.o.kind === 'wild' && old && !this.introDone) return; // shown during the intro
    if (mine && e.who.slot === this.slot && this.playerFig) {
      const pf = this.playerFig;
      await this.msg(`Go for it, ${e.kin.name}!`);
      await this.tween(0.3, (t) => { pf.x = Math.round(lerp(MY_SPOT.x - 32, -80, t)); });
      this.playerFig = null;
    } else if (mine && e.who.slot === this.slot) {
      await this.msg(`Your turn, ${e.kin.name}!`);
    } else if (mine) {
      await this.msg(`${trainerAt(this.driver.state, e.who)?.name ?? 'Your ally'} sends out ${e.kin.name}!`);
    } else if (this.o.kind !== 'wild') {
      await this.msg(`${this.o.foeName ?? 'The foe'} sends out ${e.kin.name}!`);
    }
    const d = this.makeDisp(e.who, e.kin);
    d.alpha = 0; d.tint = '#ffffff'; d.scale = 0.2;
    g.audio.sfx('whoosh');
    const c = this.center(e.who);
    this.burst(c.x, c.y, ['#fff6c0', '#ffd56a', '#ffffff'], 12, 1.4);
    await this.tween(0.35, (t) => { d.alpha = t; d.scale = 0.2 + 0.8 * t; });
    d.tint = null; d.scale = 1;
  }

  private async evDamage(e: Extract<BattleEvent, { t: 'dmg' }>): Promise<void> {
    const d = this.disp.get(posKey(e.target));
    if (!d) return;
    const n = this.who(e.target);
    if (e.src === 'burn') await this.msg(`${n} is hurt by its burn!`);
    else if (e.src === 'blight') await this.msg(`${n} is hurt by the blight!`);
    if (!e.src || e.src === 'recoil') {
      g.audio.sfx(e.eff > 1 ? 'hitStrong' : e.eff < 1 ? 'hitWeak' : 'hit');
      if (e.eff > 1 || e.crit) fx.shake(0.25, 2);
      await this.tween(0.45, (t) => { d.flash = Math.floor(t * 8) % 2; });
      d.flash = 0;
    }
    d.hp = e.hp;
    await this.drainTo(d);
    if (e.src === 'recoil') { await this.msg(`${n} is hurt by the recoil!`); return; }
    if (e.src) return;
    if (e.crit) await this.msg('Right on a weak spot!');
    if (e.eff === 0) await this.msg(`${n} is not affected at all...`);
    else if (e.eff > 1) await this.msg('A strong hit!');
    else if (e.eff < 1) await this.msg('It barely made a dent...');
  }

  private async drainTo(d: Disp): Promise<void> {
    const from = d.shown, to = d.hp;
    if (from === to) return;
    const dur = Math.min(1.1, Math.max(0.25, (Math.abs(to - from) / d.maxHp) * 1.4));
    await this.tween(dur, (t) => { d.shown = lerp(from, to, t); });
    d.shown = to;
  }

  private async pulse(d: Disp, color: string): Promise<void> {
    await this.tween(0.5, (t) => { d.tint = Math.floor(t * 6) % 2 ? color : null; });
    d.tint = null;
  }

  // ------------------------------------------------------------------ effects
  private burst(x: number, y: number, colors: string[], n: number, speed = 1, grav = 0): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (20 + Math.random() * 50) * speed;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: grav, life: 0.5 + Math.random() * 0.3, max: 0.8, color: colors[i % colors.length], size: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  private async animateMove(user: Pos, moveId: string): Promise<void> {
    const m = MOVES[moveId];
    const ud = this.disp.get(posKey(user));
    if (!ud) return;
    const mine = user.side === this.side;
    const foes = [...this.disp.values()].filter((d) => d.pos.side !== user.side && d.visible);
    const target = m.target === 'self' ? ud : foes[0];
    if (m.power > 0) {
      const dir = mine ? 1 : -1;
      await this.tween(0.12, (t) => { ud.ox = Math.round(dir * 10 * t); });
      await this.tween(0.12, (t) => { ud.ox = Math.round(dir * 10 * (1 - t)); });
    }
    const hitList = m.target === 'allFoes' ? foes : target ? [target] : [];
    for (const td of hitList) {
      const c = this.center(td.pos);
      const tc = TYPE_COLORS[m.type] ?? '#ffffff';
      switch (m.type) {
        case 'ember': for (let i = 0; i < 16; i++) this.parts.push({ x: c.x + (Math.random() - 0.5) * 24, y: c.y + 10, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 50, g: 0, life: 0.6, max: 0.6, color: ['#ffd56a', '#f07a3a', '#c8402e'][i % 3], size: 2 }); break;
        case 'tide': this.burst(c.x, c.y, ['#9edcf6', '#5cb4e6', '#ffffff'], 18, 1.2, 160); break;
        case 'bloom': for (let i = 0; i < 12; i++) this.parts.push({ x: c.x + Math.cos(i) * 20, y: c.y + Math.sin(i) * 16, vx: -Math.sin(i) * 40, vy: Math.cos(i) * 40, g: 0, life: 0.6, max: 0.6, color: i % 2 ? '#74c45a' : '#a2de76', size: 2 }); break;
        case 'volt':
          for (let k = 0; k < 3; k++) {
            const pts: [number, number][] = [];
            let x = c.x + (Math.random() - 0.5) * 20, y = c.y - 30;
            for (let s = 0; s < 6; s++) { pts.push([x, y]); x += (Math.random() - 0.5) * 12; y += 9; }
            this.bolts.push({ pts, life: 0.35 });
          }
          this.burst(c.x, c.y, ['#fff6a0', '#ffffff'], 10, 1);
          break;
        case 'stone': for (let i = 0; i < 8; i++) this.parts.push({ x: c.x + (Math.random() - 0.5) * 30, y: c.y - 40 - Math.random() * 20, vx: 0, vy: 60, g: 260, life: 0.55, max: 0.55, color: ['#bdb7cc', '#9790ab', '#716a88'][i % 3], size: 3 }); break;
        case 'gale': for (let i = 0; i < 10; i++) this.parts.push({ x: c.x - 40, y: c.y - 16 + i * 3.5, vx: 160 + Math.random() * 60, vy: 0, g: 0, life: 0.5, max: 0.5, color: i % 2 ? '#e6f6ff' : '#bfe2ff', size: 1 }); break;
        case 'frost': this.burst(c.x, c.y, ['#e6f8ff', '#8ee6ec', '#ffffff'], 16, 1.1); break;
        case 'shade': for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; this.parts.push({ x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 24, vx: -Math.cos(a) * 55, vy: -Math.sin(a) * 45, g: 0, life: 0.55, max: 0.55, color: i % 2 ? '#6a4a9a' : '#2e1f4e', size: 3 }); } break;
        case 'glow': this.burst(c.x, c.y, ['#fffbe0', '#ffd56a', '#ffffff'], 18, 1.3); break;
        default: this.burst(c.x, c.y, ['#ffffff', tc, '#ffe9a0'], 8, 0.9);
      }
    }
    if (m.power === 0 && m.target === 'self') this.burst(this.center(user).x, this.center(user).y, ['#ffffff', TYPE_COLORS[m.type] ?? '#ffffff'], 10, 0.7);
    await wait(0.35);
  }

  private async evCatch(e: Extract<BattleEvent, { t: 'catch' }>): Promise<void> {
    const d = this.disp.get(posKey(e.target));
    if (!d) return;
    const s = this.spot(e.target);
    const L = { x: 60, y: 120, ring: 0, glow: 0, broken: false, img: lanternSprite() };
    this.lantern = L;
    await this.msg(`${sv().name} raises ${aName(itemInfo(e.item).name)}!`);
    g.audio.sfx('throw');
    await this.tween(0.55, (t) => { L.x = lerp(60, s.x, t); L.y = lerp(120, s.y - 52, t) - Math.sin(t * Math.PI) * 28; });
    g.audio.sfx('sparkle');
    await this.tween(0.6, (t) => { L.glow = t; d.tint = '#fff6c0'; d.scale = 1 - t * 0.95; d.oy = -Math.round(t * 18); });
    d.visible = false;
    await this.tween(0.3, (t) => { L.y = lerp(s.y - 52, s.y - 14, t); });
    const target = e.success ? 1 : e.fill;
    for (let i = 1; i <= 4; i++) {
      const goal = Math.min(target, i / 4);
      if (goal <= L.ring + 0.001) break;
      const from = L.ring;
      await this.tween(0.42, (t) => { L.ring = lerp(from, goal, t); });
      g.audio.sfx('lanternTick');
      await wait(0.18);
    }
    if (e.success) {
      fx.flash('#fff6c0', 0.8);
      this.burst(L.x, L.y, ['#fffbe0', '#ffd56a'], 16, 1);
      void g.audio.jingle('j_caught');
      await this.msg(`${d.name} settled into the lantern's glow!`, 'key');
      return;
    }
    L.broken = true;
    g.audio.sfx('fail');
    d.visible = true; d.tint = null; d.scale = 1; d.oy = 0;
    this.burst(L.x, L.y, ['#ffe9a0', '#c98a2c'], 12, 1.2, 120);
    this.lantern = null;
    const line = e.fill < 0.3 ? `${d.name} burst out of the light at once!` : e.fill < 0.6 ? `${d.name} wriggled free of the light!` : 'Argh! So close!';
    await this.msg(line);
  }

  // ------------------------------------------------------------------ experience
  private async awardXp(foe: Disp, uids: string[]): Promise<void> {
    if (!this.driver.local || this.o.kind === 'pvp') return;
    const tr = this.myTrainer();
    const alive = uids.filter((u) => tr.party.some((b) => b.uid === u && b.hp > 0));
    const kin = alive.map((u) => this.saveKin(u)).filter((k): k is Kin => !!k);
    if (!kin.length) return;
    const total = xpYield(foe.species, foe.level, this.o.kind === 'trainer');
    const each = Math.max(1, Math.floor(total / kin.length));
    for (const k of kin) {
      await this.msg(`${kinName(k)} gained ${each} XP!`);
      const ups = gainXp(k, each);
      for (const up of ups) {
        this.levelled.add(k.uid);
        this.syncBattleKin(k);
        void g.audio.jingle('j_level');
        await this.msg(`${kinName(k)} grew to level ${up.level}!`, 'key');
        for (const m of up.learned) { this.syncBattleKin(k); await this.msg(`${kinName(k)} learned ${MOVES[m].name}!`, 'key'); }
        for (const m of up.offered) await this.offerMove(k, m);
      }
    }
  }

  /** after a level-up, refresh the battle copy of this kin */
  private syncBattleKin(k: Kin): void {
    const b = this.myTrainer().party.find((x) => x.uid === k.uid);
    if (!b) return;
    const s = calcStats(k.species, k.level, k.genes);
    const gained = s.hp - b.maxHp;
    b.level = k.level; b.atk = s.atk; b.def = s.def; b.spd = s.spd;
    b.maxHp = s.hp;
    if (b.hp > 0) b.hp = Math.min(s.hp, b.hp + gained);
    const msp = maxSp(k.level);
    b.sp = Math.min(msp, b.sp + (msp - b.maxSp));
    b.maxSp = msp;
    b.moves = [...k.moves];
    const tr = this.myTrainer();
    if (tr.party[tr.active] === b) {
      const d = this.disp.get(posKey({ side: this.side, slot: this.slot }));
      if (d) { d.level = b.level; d.maxHp = b.maxHp; d.hp = b.hp; d.shown = b.hp; }
    }
  }

  private async offerMove(k: Kin, moveId: string): Promise<void> {
    const name = kinName(k), mv = MOVES[moveId];
    await this.msg(`${name} wants to learn ${mv.name}, but it already knows four moves.`, 'key');
    if (!(await this.yesNo(`Forget a move to make room for ${mv.name}?`))) {
      await this.msg(`${name} did not learn ${mv.name}.`);
      return;
    }
    this.text = 'Which move should it forget?'; this.shown = this.text.length; this.persistent = this.text;
    const i = await this.choose([...k.moves.map((m) => MOVES[m].name), 'Keep them all'], 4);
    this.persistent = '';
    if (i < 0 || i >= 4) { await this.msg(`${name} did not learn ${mv.name}.`); return; }
    const old = MOVES[k.moves[i]].name;
    k.moves[i] = moveId;
    this.syncBattleKin(k);
    await this.msg(`${name} forgot ${old} and learned ${mv.name}!`, 'key');
  }

  // ------------------------------------------------------------------ choosing
  private chooseMenu(kind: 'action' | 'move', start = 0): Promise<number> {
    return new Promise((r) => { this.menu = { kind, i: start, done: r }; });
  }

  private lastAction = 0;
  private lastMove = 0;

  private async chooseAction(): Promise<Action> {
    const kind = this.o.kind;
    this.actionLabels = ['Moves', 'Bag', 'Team', kind === 'wild' ? 'Lantern' : '', kind === 'wild' ? 'Run' : kind === 'pvp' || kind === 'raid' ? 'Give up' : ''];
    for (;;) {
      const me = this.me();
      if (!me) return { kind: 'move', move: 0 };
      const c = await this.chooseMenu('action', this.lastAction);
      this.lastAction = c;
      if (c === 0) {
        const m = await this.chooseMenu('move', Math.min(this.lastMove, me.moves.length - 1));
        if (m < 0) continue;
        this.lastMove = m;
        return { kind: 'move', move: m };
      }
      if (c === 1) {
        if (kind === 'pvp' || kind === 'raid') { await this.msg('Items are put away for this battle.'); continue; }
        const it = await pickItem({ battle: true });
        if (!it) continue;
        const info = itemInfo(it);
        if (info.kind === 'lantern') {
          if (kind !== 'wild') { await this.msg('You can\'t befriend another keeper\'s kin!'); continue; }
          removeItem(it);
          return { kind: 'catch', item: it, power: info.power ?? 1 };
        }
        const target = await pickFromParty({ title: `Use ${info.name} on...`, entries: this.partyEntries(), canCancel: true, mode: 'item' });
        if (target < 0) continue;
        const k = this.myTrainer().party[target];
        const useless = (info.kind === 'heal' && (k.hp <= 0 || k.hp >= k.maxHp)) || (info.kind === 'cure' && (!k.status || k.hp <= 0)) || (info.kind === 'revive' && k.hp > 0);
        if (useless) { await this.msg('It won\'t have any effect.'); continue; }
        removeItem(it);
        return { kind: 'item', item: it, target };
      }
      if (c === 2) {
        const i = await pickFromParty({ title: 'Switch to which kin?', entries: this.partyEntries(), canCancel: true, mode: 'switch', active: this.myTrainer().active });
        if (i < 0) continue;
        return { kind: 'switch', to: i };
      }
      if (c === 3) {
        const owned = ['lantern', 'brightlantern', 'starlantern'].filter((id) => count(id) > 0);
        if (!owned.length) { await this.msg('You don\'t have any lanterns left!'); continue; }
        let pick = owned[0];
        if (owned.length > 1) {
          this.text = 'Which lantern?'; this.shown = this.text.length; this.persistent = this.text;
          const n = await this.choose([...owned.map((id) => `${itemInfo(id).name} ×${count(id)}`), 'Cancel'], owned.length);
          this.persistent = '';
          if (n < 0 || n >= owned.length) continue;
          pick = owned[n];
        }
        removeItem(pick);
        return { kind: 'catch', item: pick, power: itemInfo(pick).power ?? 1 };
      }
      if (c === 4) {
        if (kind === 'wild') return { kind: 'run' };
        if (kind === 'pvp' || kind === 'raid') { if (await this.yesNo('Give up this battle?')) return { kind: 'forfeit' }; continue; }
      }
    }
  }

  private partyEntries(): PartyEntry[] {
    return this.myTrainer().party.map((b) => ({ species: b.species, name: b.name, level: b.level, hp: b.hp, maxHp: b.maxHp, status: b.status, radiant: b.radiant }));
  }

  private async chooseReplacement(): Promise<Action> {
    const tr = this.myTrainer();
    for (;;) {
      const i = await pickFromParty({ title: 'Who will go next?', entries: this.partyEntries(), canCancel: false, mode: 'replace', active: tr.active });
      if (i >= 0 && tr.party[i].hp > 0 && i !== tr.active) return { kind: 'switch', to: i };
    }
  }

  // ------------------------------------------------------------------ the end
  private async outro(): Promise<BattleResult> {
    const st = this.driver.state;
    let res: BattleResult = (st.result as BattleResult) ?? 'draw';
    if (this.o.kind === 'pvp' || this.o.kind === 'raid') {
      res = st.winner === null ? 'draw' : st.winner === this.side ? 'win' : 'lose';
      if (st.result === 'forfeit' && st.winner !== this.side) res = 'forfeit';
    }
    const s = sv();
    if (this.driver.local) {
      for (const b of this.myTrainer().party) {
        const k = this.saveKin(b.uid);
        if (k) { k.hp = Math.max(0, Math.min(b.hp, b.maxHp)); k.status = b.hp > 0 ? b.status : null; }
      }
    }
    if (res === 'caught' && this.o.wild) {
      const w = this.o.wild;
      const b = st.sides[1 - this.side][0].party[0];
      w.hp = b.hp; w.status = b.status;
      w.ot = s.name;
      const where = addKin(w);
      await this.msg(where === 'party' ? `${kinName(w)} joined your team!` : `${kinName(w)} was sent to your Kin Box.`, 'key');
      if (await this.yesNo(`Give ${kinName(w)} a nickname?`)) {
        const nick = await new Promise<string | null>((r) => g.scenes.push(new TextEntryScene(`Nickname for ${kinName(w)}?`, '', 12, r)));
        if (nick) w.nick = nick;
      }
    } else if (res === 'win') {
      g.audio.music('victory');
      if (this.o.kind === 'trainer') {
        if (this.o.foeLook) {
          const tf = { img: toCanvas(charFrames(this.o.foeLook).down[0]), x: W + 10, alpha: 1 };
          this.trainerFig = tf;
          await this.tween(0.45, (t) => { tf.x = Math.round(lerp(W + 10, FOE_SPOT.x - 24, t)); });
        }
        await this.msg(`You beat ${this.o.foeName}!`, 'key');
        if (this.o.trainerLose) await this.msg(this.o.trainerLose, 'key');
        if (this.o.prize) {
          s.money += this.o.prize;
          g.audio.sfx('coin');
          await this.msg(`You earned $${this.o.prize} for winning!`, 'key');
        }
      } else if (this.o.kind === 'pvp') {
        await this.msg(`You won the battle against ${this.o.foeName}!`, 'key');
      } else if (this.o.kind === 'raid') {
        await this.msg('The storm drains out of the squall kin. You did it together!', 'key');
      }
    } else if (res === 'lose' || res === 'forfeit') {
      if (this.o.kind === 'pvp') await this.msg(res === 'forfeit' ? 'You gave up the battle.' : `${this.o.foeName} won the battle!`, 'key');
      else if (this.o.friendly) await this.msg('Your kin did their best!', 'key');
      else await this.msg('Your kin have no strength left to battle...', 'key');
    } else if (res === 'draw') {
      await this.msg('The battle ended in a draw!', 'key');
    }
    return res;
  }

  // ------------------------------------------------------------------ update
  update(dt: number): void {
    this.t += dt;
    for (const tw of [...this.tweens]) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.d);
      tw.fn(k);
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.done(); }
    }
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    const inp = g.input;
    if (this.msgDone) {
      const speed = SPEEDS[sv().options.textSpeed ?? 1];
      if (this.shown < this.text.length) {
        this.shown = Math.min(this.text.length, this.shown + speed * dt);
        if (inp.pressed('a')) { inp.consume(); this.shown = this.text.length; }
      } else {
        this.msgT += dt;
        const go = inp.pressed('a') || inp.pressed('b') || (this.msgMode === 'auto' && this.msgT > 1.1);
        if (go) {
          inp.consume();
          const r = this.msgDone;
          this.msgDone = null;
          if (this.msgMode === 'key') g.audio.sfx('tick');
          r();
        }
      }
      return;
    }
    if (this.menu) this.updateMenu();
  }

  private updateMenu(): void {
    const m = this.menu!;
    const inp = g.input;
    if (m.kind === 'action') {
      const valid = (i: number) => !!this.actionLabels[i];
      const move = (di: number) => { let i = m.i; for (let k = 0; k < 6; k++) { i = (i + di + 6) % 6; if (valid(i)) break; } if (valid(i) && i !== m.i) { m.i = i; g.audio.sfx('tick'); } };
      // layout: column 0 = 0,1,2 ; column 1 = 3,4
      if (inp.repeat('down')) move(1);
      if (inp.repeat('up')) move(-1);
      if (inp.repeat('right') && m.i < 3 && valid(m.i + 3)) { m.i += 3; g.audio.sfx('tick'); }
      if (inp.repeat('left') && m.i >= 3) { m.i -= 3; g.audio.sfx('tick'); }
      if (inp.pressed('a')) { inp.consume(); g.audio.sfx('ok'); this.menu = null; m.done(m.i); }
      return;
    }
    const me = this.me();
    const n = me ? me.moves.length : 1;
    if (inp.repeat('right') && m.i % 2 === 0 && m.i + 1 < n) { m.i++; g.audio.sfx('tick'); }
    if (inp.repeat('left') && m.i % 2 === 1) { m.i--; g.audio.sfx('tick'); }
    if (inp.repeat('down') && m.i + 2 < n) { m.i += 2; g.audio.sfx('tick'); }
    if (inp.repeat('up') && m.i >= 2) { m.i -= 2; g.audio.sfx('tick'); }
    if (inp.pressed('b')) { inp.consume(); g.audio.sfx('back'); this.menu = null; m.done(-1); return; }
    if (inp.pressed('a') && me) {
      inp.consume();
      const mv = MOVES[me.moves[m.i]];
      const anyAffordable = me.moves.some((id) => MOVES[id].sp <= me.sp);
      if (mv.sp > me.sp && anyAffordable) { g.audio.sfx('error'); return; }
      g.audio.sfx('ok');
      this.menu = null;
      m.done(m.i);
    }
  }

  // ------------------------------------------------------------------ drawing
  draw(ctx: CanvasRenderingContext2D): void {
    const [sx, sy] = fx.offset();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.drawImage(battleBackground(this.o.bg), 0, 0);
    if (this.trainerFig) {
      ctx.globalAlpha = this.trainerFig.alpha;
      ctx.drawImage(this.trainerFig.img, this.trainerFig.x, FOE_SPOT.y - 58, 48, 60);
      ctx.globalAlpha = 1;
    }
    const order = [...this.disp.values()].sort((a, b) => (a.pos.side === this.side ? 1 : 0) - (b.pos.side === this.side ? 1 : 0));
    for (const d of order) this.drawKin(ctx, d);
    if (this.playerFig) ctx.drawImage(this.playerFig.img, this.playerFig.x, MY_SPOT.y - 76, 64, 80);
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff6a0';
    for (const b of this.bolts) {
      for (let i = 0; i < b.pts.length - 1; i++) {
        const [x0, y0] = b.pts[i], [x1, y1] = b.pts[i + 1];
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
        for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(lerp(x0, x1, k / n)), Math.round(lerp(y0, y1, k / n)), 2, 1);
      }
    }
    if (this.lantern) this.drawLantern(ctx, this.lantern);
    ctx.restore();
    for (const d of this.disp.values()) {
      if (!d.visible && d.alpha <= 0) continue;
      if (d.pos.side === this.side && d.pos.slot === this.slot) this.drawMyBox(ctx, d);
      else if (d.pos.side !== this.side) this.drawFoeBox(ctx, d, 8, 8 + d.pos.slot * 34);
      else this.drawFoeBox(ctx, d, 186, 58);
    }
    this.drawPanel(ctx);
  }

  private drawKin(ctx: CanvasRenderingContext2D, d: Disp): void {
    if (!d.visible) return;
    const s = this.spot(d.pos);
    const mine = d.pos.side === this.side;
    const size = 48 * s.scale * d.scale;
    const x = Math.round(s.x - size / 2 + d.ox);
    const y = Math.round(s.y - size * (45 / 48) + d.oy + (1 - d.scale) * -10);
    const bob = Math.round(Math.sin(this.t * 2.2 + d.pos.side) * (mine ? 1 : 0.6));
    ctx.globalAlpha = d.alpha;
    const img = d.flash || d.tint ? kinSilhouette(d.species, d.tint ?? '#ffffff', mine) : kinImg(d.species, d.radiant, mine);
    ctx.drawImage(img, x, y + bob, size, size);
    ctx.globalAlpha = 1;
  }

  private drawLantern(ctx: CanvasRenderingContext2D, L: NonNullable<BattleScene['lantern']>): void {
    if (L.glow > 0) {
      ctx.globalAlpha = 0.25 * L.glow;
      ctx.fillStyle = '#fff6c0';
      for (const r of [16, 11, 7]) { ctx.beginPath(); ctx.arc(L.x, L.y, r * L.glow, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(L.img, Math.round(L.x - 5), Math.round(L.y - 7));
    if (L.ring > 0) {
      const n = 32, filled = Math.round(L.ring * n);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        ctx.fillStyle = i < filled ? '#ffd56a' : 'rgba(43,36,64,0.45)';
        ctx.fillRect(Math.round(L.x + Math.cos(a) * 13) - 1, Math.round(L.y + Math.sin(a) * 13) - 1, 2, 2);
      }
    }
  }

  private statusTag(ctx: CanvasRenderingContext2D, st: Status, x: number, y: number): void {
    const [label, color] = STATUS_TAG[st];
    drawPanel(ctx, x, y, 21, 9, color);
    drawText(ctx, label, x + 2, y + 0, INK);
  }

  private drawFoeBox(ctx: CanvasRenderingContext2D, d: Disp, x: number, y: number): void {
    drawWindow(ctx, x, y, 132, 30, { rivets: false });
    drawText(ctx, d.name, x + 8, y + 5, INK);
    drawTextRight(ctx, `Lv${d.level}`, x + 124, y + 5, INK);
    drawText(ctx, 'HP', x + 8, y + 17, MUTED);
    const frac = d.maxHp ? d.shown / d.maxHp : 0;
    drawBar(ctx, x + 22, y + 18, 70, 5, frac, hpColor(frac));
    if (d.status) this.statusTag(ctx, d.status, x + 100, y + 16);
  }

  private drawMyBox(ctx: CanvasRenderingContext2D, d: Disp): void {
    const x = 182, y = 88;
    drawWindow(ctx, x, y, 134, 42, { rivets: false });
    drawText(ctx, d.name, x + 8, y + 5, INK);
    drawTextRight(ctx, `Lv${d.level}`, x + 126, y + 5, INK);
    const frac = d.maxHp ? d.shown / d.maxHp : 0;
    drawText(ctx, 'HP', x + 8, y + 16, MUTED);
    drawBar(ctx, x + 22, y + 17, 62, 5, frac, hpColor(frac));
    drawTextRight(ctx, `${Math.ceil(d.shown)}/${d.maxHp}`, x + 126, y + 15, INK);
    const me = this.me();
    if (me) {
      drawText(ctx, 'SP', x + 8, y + 26, MUTED);
      drawBar(ctx, x + 22, y + 27, 62, 3, me.maxSp ? me.sp / me.maxSp : 0, '#6aa8f0');
      drawTextRight(ctx, `${me.sp}/${me.maxSp}`, x + 126, y + 25, INK);
      const k = this.saveKin(me.uid);
      if (k && this.o.kind !== 'pvp') {
        const xp = xpToNext(k);
        drawBar(ctx, x + 8, y + 36, 118, 1, xp.need ? xp.into / xp.need : 0, '#8ec8ff', '#d9c8a6');
      }
    }
    if (d.status) this.statusTag(ctx, d.status, x + 90, y + 4 - 13);
  }

  private drawPanel(ctx: CanvasRenderingContext2D): void {
    drawWindow(ctx, 4, 134, 312, 44, { rivets: true });
    const m = this.menu;
    if (m && m.kind === 'move') { this.drawMoveMenu(ctx, m.i); return; }
    let text = this.persistent || this.text.slice(0, Math.floor(this.shown));
    if (m && m.kind === 'action') text = `What should ${this.me()?.name ?? 'your kin'} do?`;
    const lines = wrap(text, m ? 150 : 290);
    lines.slice(0, 3).forEach((l, i) => drawText(ctx, l, 14, 141 + i * LINE_H, INK));
    if (this.msgDone && this.shown >= this.text.length && this.msgMode === 'key') drawText(ctx, '▼', 300, 165 + (Math.floor(this.t * 3) % 2), INK);
    if (m && m.kind === 'action') {
      drawWindow(ctx, 176, 136, 138, 40, { fill: PAPER2, rivets: false });
      this.actionLabels.forEach((label, i) => {
        if (!label) return;
        const cx = 194 + Math.floor(i / 3) * 64, cy = 141 + (i % 3) * 11;
        drawText(ctx, label, cx, cy, INK);
        if (i === m.i) drawCursor(ctx, cx - 10, cy, this.t);
      });
    }
  }

  private drawMoveMenu(ctx: CanvasRenderingContext2D, sel: number): void {
    const me = this.me();
    if (!me) return;
    me.moves.forEach((id, i) => {
      const mv = MOVES[id];
      const cx = 30 + (i % 2) * 92, cy = 142 + Math.floor(i / 2) * 15;
      const can = mv.sp <= me.sp;
      ctx.fillStyle = TYPE_COLORS[mv.type] ?? '#cccccc';
      ctx.fillRect(cx - 8, cy + 1, 4, 7);
      drawText(ctx, mv.name, cx, cy, can ? INK : MUTED);
      if (i === sel) drawCursor(ctx, cx - 17, cy, this.t);
    });
    const mv = MOVES[me.moves[sel]];
    drawWindow(ctx, 212, 136, 102, 40, { fill: PAPER2, rivets: false });
    drawPanel(ctx, 220, 141, 40, 10, TYPE_COLORS[mv.type] ?? '#cccccc');
    drawText(ctx, TYPE_NAMES[mv.type as keyof typeof TYPE_NAMES] ?? mv.type, 223, 141, INK);
    drawTextRight(ctx, `SP ${mv.sp}`, 306, 141, mv.sp <= me.sp ? INK : '#c8402e');
    drawText(ctx, mv.power ? `Pow ${mv.power}` : 'Status', 220, 153, INK);
    drawTextRight(ctx, mv.acc ? `${mv.acc}%` : '--', 306, 153, INK);
    drawText(ctx, `You have ${me.sp} SP`, 220, 164, MUTED);
  }
}
