// The overworld: walking the maps, talking to people, doors and map edges, wild grass and trainers.
import type { Scene } from '../engine/scene.ts';
import { clamp, ease } from '../engine/scene.ts';
import { W, H } from '../engine/screen.ts';
import { DIRS, dirDelta, opposite, type Dir } from '../engine/input.ts';
import { NPC_LOOKS, type Look } from '../art/chars.ts';
import { T } from '../art/tiles.ts';
import { P } from '../art/palette.ts';
import { PixelBuffer } from '../engine/pixel.ts';
import { cached, type Img } from '../engine/canvas.ts';
import { drawText, textWidth } from '../engine/font.ts';
import { drawWindow, INK } from './ui/frame.ts';
import { World, type BuildingInst } from './world.ts';
import { Walker } from './walker.ts';
import { getMap } from '../maps/index.ts';
import type { NpcDef, ItemDef, WarpDef, Connection, Encounter } from '../maps/types.ts';
import { g, sv, cond, flag, setFlag } from './game.ts';
import { writeSlot } from './save.ts';
import { fx } from './fx.ts';
import { wait, until } from './tasks.ts';
import { say, sayAll } from './script.ts';
import { runScript } from './scripts.ts';
import { wildBattle, trainerBattle } from './battleflow.ts';
import { openMenu } from './ui/menu.ts';
import { addItem, aName, healParty } from './inventory.ts';
import { item as itemInfo } from '../../shared/items.ts';
import { Rng, randomSeed } from '../../shared/rng.ts';

export interface Npc { def: NpcDef; w: Walker; homeX: number; homeY: number; timer: number }
export interface Other { id: string; name: string; map: string; w: Walker }

let current: Overworld | null = null;

/** the overworld that is running now (used by the network code) */
export function currentOverworld(): Overworld | null {
  return current;
}

export function setCurrent(ow: Overworld | null): void {
  current = ow;
}

const WALK = 4.4;
const RUN = 8.5;

const SHELF_LINES = [
  'An old field guide: "Kin grow fond of keepers who battle beside them, and fonder still of those who rest beside them."',
  'A logbook of passing ships. The last entry is from the night of the storm. The handwriting is very shaky.',
  'A book of island tales. One is about a great kin of light that sleeps beneath the sea, dreaming of the lamp.',
  'A cookbook. Someone has underlined "Grandma Wren\'s seaweed scones" three times.',
  '"Ember beats Bloom, Bloom beats Tide, Tide beats Ember." Somebody has drawn little faces next to each word.',
  'A tide table, carefully annotated. The storm night is circled in red.',
];

function itemSprite(): Img {
  return cached('ow:item', () => {
    const b = new PixelBuffer(12, 11);
    for (let y = 3; y < 10; y++) for (let x = 1; x < 11; x++) b.set(x, y, x < 3 ? P.wd1 : y > 7 ? P.wd3 : P.wd2);
    for (let y = 2; y < 6; y++) for (let x = 2; x < 10; x++) b.set(x, y, y === 2 ? P.wd0 : P.wd1);
    b.set(5, 5, P.gold1); b.set(6, 5, P.gold1); b.set(5, 6, P.gold3); b.set(6, 6, P.gold3);
    for (let x = 3; x < 9; x++) b.set(x, 1, P.wd3);
    b.outline(P.ink);
    return b;
  });
}

export class Overworld implements Scene {
  world!: World;
  readonly player: Walker;
  npcs: Npc[] = [];
  readonly others = new Map<string, Other>();
  private busy = 0;
  private t = 0;
  private lastStepT = -1;
  private turnT = 0;
  private bumpT = 0;
  private pendingDoor: BuildingInst | null = null;
  private banner: { text: string; t: number } | null = null;
  private camX = 0;
  private camY = 0;
  private readonly rng = new Rng(randomSeed());
  private readonly worldCache = new Map<string, World>();
  /** called after every step and map change (the network sends our position) */
  onMoved: (() => void) | null = null;
  /** pressing A while facing the other player */
  onMeetOther: ((o: Other) => void) | null = null;

  constructor() {
    const s = sv();
    this.player = new Walker(s.look, s.x, s.y, s.dir);
    this.load(s.map, s.x, s.y, s.dir);
  }

  get isBusy(): boolean {
    return this.busy > 0;
  }

  get mapId(): string {
    return this.world.def.id;
  }

  // ------------------------------------------------------------------ loading
  load(id: string, x: number, y: number, dir: Dir): void {
    const def = getMap(id);
    let world = this.worldCache.get(id);
    if (!world) {
      world = new World(def, flag);
      this.worldCache.set(id, world);
    }
    this.world = world;
    this.player.place(x, y, dir);
    const s = sv();
    s.map = id; s.x = x; s.y = y; s.dir = dir;
    this.pendingDoor = null;
    this.spawnNpcs();
    this.updateCamera();
    g.audio.music(def.music);
  }

  /** rebuild maps whose look depends on flags (the lit lighthouse) */
  forgetWorlds(): void {
    const cur = this.world.def.id;
    this.worldCache.clear();
    this.world = new World(getMap(cur), flag);
    this.worldCache.set(cur, this.world);
  }

  private spawnNpcs(): void {
    this.npcs = [];
    for (const d of this.world.def.npcs || []) if (cond(d.show)) this.npcs.push(this.makeNpc(d));
  }

  private makeNpc(d: NpcDef): Npc {
    const look: Look = typeof d.look === 'string' ? NPC_LOOKS[d.look] ?? NPC_LOOKS.man : d.look;
    return { def: d, w: new Walker(look, d.x, d.y, d.dir ?? 'down'), homeX: d.x, homeY: d.y, timer: 1 + Math.random() * 3 };
  }

  /** show or hide NPCs after flags change, keeping the ones that stay where they are */
  refreshNpcs(): void {
    const keep = this.npcs.filter((n) => cond(n.def.show));
    for (const d of this.world.def.npcs || []) {
      if (cond(d.show) && !keep.some((n) => n.def === d)) keep.push(this.makeNpc(d));
    }
    this.npcs = keep;
  }

  npc(id: string): Npc | undefined {
    return this.npcs.find((n) => n.def.id === id);
  }

  // ------------------------------------------------------------------ queries
  npcAt(x: number, y: number): Npc | undefined {
    return this.npcs.find((n) => n.w.x === x && n.w.y === y && !n.w.hidden);
  }

  otherAt(x: number, y: number): Other | undefined {
    for (const o of this.others.values()) if (o.map === this.mapId && o.w.x === x && o.w.y === y) return o;
    return undefined;
  }

  itemAt(x: number, y: number, includeHidden = false): ItemDef | undefined {
    return (this.world.def.items || []).find((i) => i.x === x && i.y === y && !flag(i.flag) && (includeHidden || !i.hidden));
  }

  blockedFor(x: number, y: number, self?: Walker): boolean {
    if (this.world.blocked(x, y)) return true;
    if (self !== this.player && this.world.groundAt(x, y) === 'ledge') return true;
    if (this.npcs.some((n) => n.w !== self && n.w.x === x && n.w.y === y && !n.w.hidden)) return true;
    if (self !== this.player && this.player.x === x && this.player.y === y) return true;
    if (this.itemAt(x, y)) return true;
    return false;
  }

  // ------------------------------------------------------------------ scripts
  /** run a script while the player can't move */
  run(fn: () => Promise<void> | void): Promise<void> {
    this.busy++;
    return Promise.resolve()
      .then(fn)
      .catch((e) => console.error(e))
      .finally(() => { this.busy--; });
  }

  /** walk an NPC one tile at a time; waits for each step to finish */
  async step(w: Walker, dirs: Dir[], speed = WALK): Promise<void> {
    for (const d of dirs) {
      w.go(d, speed);
      await until(() => !w.moving);
    }
  }

  /** walk an NPC next to a tile, going around simple obstacles */
  async walkNextTo(n: Npc, x: number, y: number, speed = WALK): Promise<void> {
    for (let guard = 0; guard < 40; guard++) {
      const dx = x - n.w.x, dy = y - n.w.y;
      if (Math.abs(dx) + Math.abs(dy) <= 1) break;
      const options: Dir[] = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        options.push(dx > 0 ? 'right' : 'left');
        if (dy) options.push(dy > 0 ? 'down' : 'up');
      } else {
        options.push(dy > 0 ? 'down' : 'up');
        if (dx) options.push(dx > 0 ? 'right' : 'left');
      }
      const d = options.find((o) => { const [ox, oy] = dirDelta(o); return !this.blockedFor(n.w.x + ox, n.w.y + oy, n.w); });
      if (!d) break;
      await this.step(n.w, [d], speed);
    }
    const ddx = x - n.w.x, ddy = y - n.w.y;
    n.w.dir = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up';
  }

  facePlayer(n: Npc): void {
    const dx = this.player.x - n.w.x, dy = this.player.y - n.w.y;
    n.w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  autosave(): void {
    writeSlot(g.slot, sv());
  }

  // ------------------------------------------------------------------ map changes
  async changeMap(id: string, x: number, y: number, dir: Dir, fadeSec = 0.18): Promise<void> {
    this.busy++;
    try {
      await fx.fadeTo(1, fadeSec);
      const prevName = this.world.def.name;
      this.load(id, x, y, dir);
      if (this.world.def.kind !== 'indoor' && this.world.def.name !== prevName) this.banner = { text: this.world.def.name, t: 2.6 };
      this.autosave();
      this.onMoved?.();
      await fx.fadeTo(0, fadeSec);
    } finally {
      this.busy--;
    }
    const def = this.world.def;
    if (def.onEnter) await this.run(() => runScript(def.onEnter!, this));
    this.checkTrainers();
  }

  private edge(dir: Dir, con: Connection): void {
    const def = getMap(con.map);
    const tw = def.rows[0].length, th = def.rows.length;
    let x = this.player.x, y = this.player.y;
    if (dir === 'up') { y = th - 1; x += con.offset; }
    else if (dir === 'down') { y = 0; x += con.offset; }
    else if (dir === 'left') { x = tw - 1; y += con.offset; }
    else { x = 0; y += con.offset; }
    void this.changeMap(con.map, x, y, dir, 0.12);
  }

  private takeWarp(w: WarpDef): void {
    g.audio.sfx('door');
    void this.changeMap(w.to, w.tx, w.ty, w.dir ?? 'down');
  }

  private enterDoor(b: BuildingInst): void {
    const to = b.def.to!;
    g.audio.sfx('door');
    void this.changeMap(to.map, to.x, to.y, to.dir ?? 'up');
  }

  // ------------------------------------------------------------------ update
  update(dt: number): void {
    this.t += dt;
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.bumpT > 0) this.bumpT -= dt;
    for (const n of this.npcs) n.w.update(dt);
    for (const o of this.others.values()) o.w.update(dt);
    if (this.player.update(dt)) this.arrived();
    if (this.busy === 0) {
      this.wander(dt);
      if (!this.player.moving) this.handleInput(dt);
    }
    this.updateCamera();
  }

  private handleInput(dt: number): void {
    const inp = g.input;
    if (inp.pressed('menu')) { inp.consume(); g.audio.sfx('menu'); openMenu(this); return; }
    if (inp.pressed('a')) { inp.consume('a'); this.interact(); return; }
    const dir = inp.heldDir();
    if (!dir) { this.turnT = 0; return; }
    const walking = this.t - this.lastStepT < 0.06;
    if (dir !== this.player.dir && !walking) {
      this.player.dir = dir;
      this.turnT = 0.085;
      return;
    }
    if (this.turnT > 0) { this.turnT -= dt; if (this.turnT > 0) return; }
    this.tryStep(dir);
  }

  private bump(dir: Dir): void {
    this.player.dir = dir;
    if (this.bumpT <= 0) { g.audio.sfx('bump'); this.bumpT = 0.32; }
  }

  private tryStep(dir: Dir): void {
    const p = this.player, world = this.world;
    const [dx, dy] = dirDelta(dir);
    const nx = p.x + dx, ny = p.y + dy;
    const speed = g.input.isHeld('run') ? RUN : WALK;
    if (!world.inBounds(nx, ny)) {
      const con = world.def.connections?.[dir];
      if (con) return this.edge(dir, con);
      const warp = world.warpAt(p.x, p.y);
      if (warp) return this.takeWarp(warp);
      return this.bump(dir);
    }
    if (world.groundAt(nx, ny) === 'ledge') {
      if (dir === 'down' && !this.blockedFor(nx, ny + 1, p) && world.groundAt(nx, ny + 1) !== 'ledge') {
        p.go('down', 4, 2, true);
        g.audio.sfx('jump');
      } else this.bump(dir);
      return;
    }
    const door = world.doorAt(nx, ny);
    if (door) {
      if (!door.def.to) return this.bump(dir);
      if (door.def.needs && !flag(door.def.needs)) {
        p.dir = dir;
        void this.run(() => say(door.def.locked ?? 'The door is locked.'));
        return;
      }
      this.pendingDoor = door;
      p.go(dir, speed);
      return;
    }
    if (this.blockedFor(nx, ny, p) || this.otherBlocks(nx, ny)) return this.bump(dir);
    p.go(dir, speed);
  }

  /** the other player isn't solid, but you can't walk into them while they stand still */
  private otherBlocks(x: number, y: number): boolean {
    const o = this.otherAt(x, y);
    return !!o && !o.w.moving;
  }

  private arrived(): void {
    this.lastStepT = this.t;
    const p = this.player, s = sv();
    s.x = p.x; s.y = p.y; s.dir = p.dir;
    this.onMoved?.();
    if (this.pendingDoor) {
      const d = this.pendingDoor;
      this.pendingDoor = null;
      this.enterDoor(d);
      return;
    }
    const warp = this.world.warpAt(p.x, p.y);
    if (warp) return this.takeWarp(warp);
    const trig = (this.world.def.triggers || []).find((tr) => p.x >= tr.x && p.x < tr.x + (tr.w ?? 1) && p.y >= tr.y && p.y < tr.y + (tr.h ?? 1) && cond(tr.show));
    if (trig) { void this.run(() => runScript(trig.script, this)); return; }
    if (this.checkTrainers()) return;
    if (s.ward > 0) {
      s.ward--;
      if (s.ward === 0) { void this.run(() => say('The Smoke Bell\'s haze drifted away.')); return; }
    }
    this.maybeEncounter();
  }

  private maybeEncounter(): void {
    const def = this.world.def, p = this.player;
    const ground = this.world.groundAt(p.x, p.y);
    let table: Encounter[] | undefined;
    let rate = 0;
    if (ground === 'tall') { table = def.encounters?.grass; rate = def.encounterRate ?? 0.1; g.audio.sfx('grass'); }
    else if (ground === 'cave' && def.kind === 'cave') { table = def.encounters?.cave; rate = 0.06; }
    else if (ground === 'marsh') { table = def.encounters?.marsh; rate = 0.08; }
    if (!table || !table.length) return;
    const s = sv();
    if (!s.party.some((k) => k.hp > 0)) return;
    if (!this.rng.chance(rate)) return;
    const pick = this.rng.weighted(table);
    const level = this.rng.int(pick.min, pick.max);
    if (s.ward > 0) {
      const lead = s.party.find((k) => k.hp > 0);
      if (lead && level < lead.level) return;
    }
    void this.run(async () => {
      const res = await wildBattle(pick.species, level, def.battleBg);
      if (res === 'lose') await this.blackout();
    });
  }

  // ------------------------------------------------------------------ trainers
  checkTrainers(): boolean {
    if (this.busy > 0) return false;
    for (const n of this.npcs) {
      const tr = n.def.trainer;
      if (!tr || !tr.sight || flag(tr.flag) || n.w.moving || n.w.hidden) continue;
      const [dx, dy] = dirDelta(n.w.dir);
      for (let d = 1; d <= tr.sight; d++) {
        const x = n.w.x + dx * d, y = n.w.y + dy * d;
        if (x === this.player.x && y === this.player.y) {
          void this.run(() => this.spotted(n, d));
          return true;
        }
        if (this.world.blocked(x, y) || this.npcAt(x, y) || this.itemAt(x, y)) break;
      }
    }
    return false;
  }

  private async spotted(n: Npc, dist: number): Promise<void> {
    g.audio.sfx('spot');
    n.w.emote = { e: '!', t: 0.9 };
    await wait(0.75);
    for (let i = 1; i < dist; i++) await this.step(n.w, [n.w.dir]);
    this.player.dir = opposite(n.w.dir);
    await this.trainerEncounter(n);
  }

  async trainerEncounter(n: Npc): Promise<void> {
    const tr = n.def.trainer!;
    if (n.def.script) return runScript(n.def.script, this, n);
    await say(tr.intro, tr.name);
    const res = await trainerBattle(tr, this.world.def.battleBg, { look: n.def.look });
    if (res === 'win') setFlag(tr.flag);
    else await this.blackout();
  }

  async blackout(): Promise<void> {
    const s = sv();
    await say(`${s.name} has no kin left standing...`);
    await say('You scoop up your team and hurry back to safety.');
    await fx.fadeTo(1, 0.6);
    healParty();
    this.load(s.rest.map, s.rest.x, s.rest.y, s.rest.map.endsWith('_way') ? 'up' : 'down');
    this.autosave();
    await wait(0.3);
    await fx.fadeTo(0, 0.6);
    if (s.rest.map.endsWith('_way')) await say('Your kin are rested and well again. Take care out there.', 'Waystation Keeper');
    else await say('There you are! I patched your kin up. Rest a little before you head out again.', 'Grandma Wren');
  }

  // ------------------------------------------------------------------ talking
  async talk(n: Npc): Promise<void> {
    const d = n.def;
    if (d.move !== 'still') n.w.dir = opposite(this.player.dir);
    if (d.trainer && !flag(d.trainer.flag)) return this.trainerEncounter(n);
    if (d.script) return runScript(d.script, this, n);
    if (d.trainer) return sayAll(d.trainer.after, d.trainer.name);
    if (d.talk) return sayAll(d.talk, d.name);
  }

  private interact(): void {
    const p = this.player, world = this.world;
    const [dx, dy] = dirDelta(p.dir);
    const fx0 = p.x + dx, fy0 = p.y + dy;
    let n = this.npcAt(fx0, fy0);
    const prop = world.propAt(fx0, fy0);
    if (!n && prop?.kind === 'counter') n = this.npcAt(fx0 + dx, fy0 + dy);
    if (n) { const who = n; void this.run(() => this.talk(who)); return; }
    const other = this.otherAt(fx0, fy0);
    if (other && this.onMeetOther) { this.onMeetOther(other); return; }
    const sign = world.def.signs?.find((s) => s.x === fx0 && s.y === fy0);
    if (sign) {
      if (sign.text === '__kinbox__') void this.run(() => runScript('kinbox', this));
      else void this.run(() => say(sign.text));
      return;
    }
    const it = this.itemAt(fx0, fy0, true);
    if (it) { void this.run(() => this.pickUp(it)); return; }
    if (!prop) return;
    switch (prop.kind) {
      case 'bed':
        if (world.def.rest) void this.run(() => runScript('nap', this));
        else void this.run(() => say('A neatly made bed. It looks very comfy.'));
        break;
      case 'shelf':
        void this.run(() => say(SHELF_LINES[(prop.x * 3 + prop.y * 5 + world.def.id.length) % SHELF_LINES.length]));
        break;
      case 'hearth': void this.run(() => say('The fire crackles and pops. It smells of driftwood.')); break;
      case 'plant': case 'planter': void this.run(() => say('A happy little plant. Somebody waters it every day.')); break;
      case 'kinbox': void this.run(() => runScript('kinbox', this)); break;
      case 'lanterntable': void this.run(() => runScript('starterTable', this)); break;
      case 'basin': void this.run(() => say('Clear, cool water from the island spring.')); break;
      case 'crate': case 'barrel': void this.run(() => say('Stacked fishing gear. It smells strongly of the sea.')); break;
    }
  }

  private async pickUp(it: ItemDef): Promise<void> {
    const qty = it.qty ?? 1;
    setFlag(it.flag);
    addItem(it.item, qty);
    void g.audio.jingle('j_item');
    const name = itemInfo(it.item).name;
    await say(`${sv().name} found ${qty > 1 ? `${qty} ${name}s` : aName(name)}!`);
  }

  // ------------------------------------------------------------------ NPC life
  private wander(dt: number): void {
    for (const n of this.npcs) {
      if (n.def.move === 'wander') {
        if (n.w.moving) continue;
        n.timer -= dt;
        if (n.timer > 0) continue;
        n.timer = 1.2 + Math.random() * 2.8;
        const dir = DIRS[Math.floor(Math.random() * 4)];
        const [dx, dy] = dirDelta(dir);
        const nx = n.w.x + dx, ny = n.w.y + dy;
        if (Math.abs(nx - n.homeX) > 2 || Math.abs(ny - n.homeY) > 2 || this.blockedFor(nx, ny, n.w)
          || this.world.warpAt(nx, ny) || this.world.doorAt(nx, ny) || this.otherAt(nx, ny)) { n.w.dir = dir; continue; }
        n.w.go(dir, 3);
      } else if (n.def.move === 'look') {
        n.timer -= dt;
        if (n.timer <= 0) { n.timer = 1.5 + Math.random() * 3; n.w.dir = DIRS[Math.floor(Math.random() * 4)]; }
      }
    }
  }

  // ------------------------------------------------------------------ other player
  setOther(id: string, name: string, look: Look, map: string, x: number, y: number, dir: Dir): void {
    let o = this.others.get(id);
    if (!o) {
      o = { id, name, map, w: new Walker(look, x, y, dir) };
      o.w.tag = name;
      o.w.tagColor = '#ffe9a8';
      this.others.set(id, o);
      return;
    }
    if (JSON.stringify(o.w.look) !== JSON.stringify(look)) o.w.setLook(look);
    o.name = name;
    o.w.tag = name;
    const sameMap = o.map === map;
    o.map = map;
    const dist = Math.abs(o.w.x - x) + Math.abs(o.w.y - y);
    if (!sameMap || dist > 2 || (o.w.moving && dist > 1)) { o.w.place(x, y, dir); return; }
    if (dist === 1) {
      const d: Dir = x > o.w.x ? 'right' : x < o.w.x ? 'left' : y > o.w.y ? 'down' : 'up';
      o.w.go(d, WALK);
    } else if (dist === 2 && (x === o.w.x || y === o.w.y)) {
      const d: Dir = x > o.w.x ? 'right' : x < o.w.x ? 'left' : y > o.w.y ? 'down' : 'up';
      o.w.go(d, 4, 2, this.world.groundAt(o.w.x + (x - o.w.x) / 2, o.w.y + (y - o.w.y) / 2) === 'ledge');
    } else if (dist === 0) {
      o.w.dir = dir;
    } else {
      o.w.place(x, y, dir);
    }
  }

  /** a short note at the top of the screen (someone joined, a trade finished) */
  notify(text: string): void {
    this.banner = { text, t: 2.6 };
  }

  removeOther(id: string): void {
    this.others.delete(id);
  }

  // ------------------------------------------------------------------ drawing
  private updateCamera(): void {
    const mw = this.world.w * T, mh = this.world.h * T;
    const tx = this.player.px + 8 - W / 2, ty = this.player.py + 8 - H / 2;
    this.camX = Math.round(mw <= W ? -(W - mw) / 2 : clamp(tx, 0, mw - W));
    this.camY = Math.round(mh <= H ? -(H - mh) / 2 : clamp(ty, 0, mh - H));
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const [sx, sy] = fx.offset();
    const cx = this.camX - sx, cy = this.camY - sy;
    ctx.fillStyle = '#0d0b1a';
    ctx.fillRect(0, 0, W, H);
    const frame = this.world.frames[Math.floor(this.t * 2.5) % this.world.frames.length];
    ctx.drawImage(frame, -cx, -cy);

    const list: { y: number; draw: () => void }[] = [];
    const x0 = Math.floor(cx / T) - 2, x1 = Math.ceil((cx + W) / T) + 2;
    const y0 = Math.floor(cy / T) - 1, y1 = Math.ceil((cy + H) / T) + 3;
    for (const pr of this.world.propList) {
      if (pr.x < x0 || pr.x > x1 || pr.y < y0 || pr.y > y1) continue;
      list.push({ y: pr.y * T + T - 1, draw: () => ctx.drawImage(pr.img, pr.x * T + pr.ox - cx, pr.y * T + pr.oy - cy) });
    }
    for (const b of this.world.buildings) {
      list.push({ y: (b.def.y + b.def.h) * T - 1, draw: () => ctx.drawImage(b.img, b.def.x * T + b.ox - cx, b.def.y * T + b.oy - cy) });
    }
    for (const it of this.world.def.items || []) {
      if (it.hidden || flag(it.flag)) continue;
      list.push({
        y: it.y * T + T - 2,
        draw: () => {
          ctx.drawImage(itemSprite(), it.x * T + 2 - cx, it.y * T + 4 - cy);
          if (Math.floor(this.t * 2 + it.x) % 5 === 0) drawText(ctx, '·', it.x * T + 11 - cx, it.y * T + 1 - cy, '#ffffff');
        },
      });
    }
    const walkers: Walker[] = [];
    for (const n of this.npcs) walkers.push(n.w);
    for (const o of this.others.values()) if (o.map === this.mapId) walkers.push(o.w);
    walkers.push(this.player);
    for (const w of walkers) list.push({ y: w.py + T, draw: () => { w.draw(ctx, cx, cy); this.grassOver(ctx, w, frame, cx, cy); } });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();
    for (const w of walkers) w.drawOverlay(ctx, cx, cy, this.t);
    this.drawBanner(ctx);
  }

  /** tall grass covers the feet of anyone standing in it */
  private grassOver(ctx: CanvasRenderingContext2D, w: Walker, frame: Img, cx: number, cy: number): void {
    if (w.jumping || w.hidden) return;
    const fx0 = Math.round(w.px) + 1, fx1 = Math.round(w.px) + 15, fy0 = Math.round(w.py) + 9, fy1 = Math.round(w.py) + 16;
    for (let ty = Math.floor(fy0 / T); ty <= Math.floor((fy1 - 1) / T); ty++) {
      for (let tx = Math.floor(fx0 / T); tx <= Math.floor((fx1 - 1) / T); tx++) {
        if (this.world.groundAt(tx, ty) !== 'tall') continue;
        const rx0 = Math.max(fx0, tx * T), rx1 = Math.min(fx1, tx * T + T);
        const ry0 = Math.max(fy0, ty * T + 7), ry1 = Math.min(fy1, ty * T + T);
        if (rx1 <= rx0 || ry1 <= ry0) continue;
        ctx.drawImage(frame, rx0, ry0, rx1 - rx0, ry1 - ry0, rx0 - cx, ry0 - cy, rx1 - rx0, ry1 - ry0);
      }
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D): void {
    if (!this.banner) return;
    const life = 2.6 - this.banner.t;
    const k = life < 0.3 ? ease.out(life / 0.3) : this.banner.t < 0.3 ? ease.out(this.banner.t / 0.3) : 1;
    const w = textWidth(this.banner.text) + 24;
    const y = Math.round(-22 + 28 * k);
    drawWindow(ctx, 6, y, w, 18);
    drawText(ctx, this.banner.text, 18, y + 5, INK);
  }
}
