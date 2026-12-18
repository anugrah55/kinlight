// The battle engine. Pure and deterministic: all randomness comes from a seeded generator whose
// state lives in the battle state, which is plain JSON. The browser runs it for wild and trainer
// battles; the server runs it for battles between players and co-op squall fights, saving the state
// between turns. Every turn returns a list of events for the screen to play back.
import { Rng } from './rng.ts';
import { MOVES, type Move, type Status, type StatId, type Effect } from './moves.ts';
import { species } from './species.ts';
import { effectiveness, type TypeId } from './types.ts';
import { calcStats, maxSp, kinName, type Kin } from './creature.ts';
import { ITEMS } from './items.ts';

export interface Pos { side: number; slot: number }
export const posKey = (p: Pos): string => `${p.side}:${p.slot}`;
export const samePos = (a: Pos, b: Pos): boolean => a.side === b.side && a.slot === b.slot;

export interface BKin {
  uid: string;
  species: string;
  name: string;
  level: number;
  types: TypeId[];
  atk: number;
  def: number;
  spd: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  moves: string[];
  status: Status | null;
  sleepTurns: number;
  stages: Record<StatId, number>;
  radiant?: boolean;
  /** raid bosses act this many times each turn */
  boss?: number;
}

export type AiKind = 'wild' | 'basic' | 'smart' | 'boss';

export interface Trainer {
  id: string;
  name: string;
  party: BKin[];
  active: number;
  ai?: AiKind;
  /** send in the next kin without asking when one faints (raids) */
  autoReplace?: boolean;
}

export type BattleKind = 'wild' | 'trainer' | 'pvp' | 'raid';

export type Action =
  | { kind: 'move'; move: number }
  | { kind: 'switch'; to: number }
  | { kind: 'item'; item: string; target: number }
  | { kind: 'catch'; item: string; power: number }
  | { kind: 'run' }
  | { kind: 'forfeit' };

export interface Need { side: number; slot: number; kind: 'action' | 'replace' }

export interface BattleState {
  v: 1;
  kind: BattleKind;
  rng: number;
  turn: number;
  sides: Trainer[][];
  pending: Record<string, Action>;
  need: Need[];
  over: boolean;
  winner: number | null;
  result?: 'win' | 'lose' | 'run' | 'caught' | 'draw' | 'forfeit';
  caughtUid?: string;
  runAttempts: number;
  /** foe uid -> uids of side-0 kin that fought it (for sharing experience) */
  participants: Record<string, string[]>;
}

export interface KinView {
  uid: string; species: string; name: string; level: number; types: TypeId[];
  hp: number; maxHp: number; status: Status | null; radiant?: boolean; boss?: number;
}

export type BattleEvent =
  | { t: 'send'; who: Pos; party: number; kin: KinView }
  | { t: 'recall'; who: Pos }
  | { t: 'move'; who: Pos; move: string; flail?: boolean }
  | { t: 'miss'; who: Pos; target: Pos }
  | { t: 'dmg'; target: Pos; amount: number; hp: number; eff: number; crit: boolean; hit?: number; src?: 'recoil' | 'burn' | 'blight' }
  | { t: 'heal'; target: Pos; amount: number; hp: number }
  | { t: 'status'; target: Pos; status: Status | null; fail?: 'has' | 'immune' }
  | { t: 'stat'; target: Pos; stat: StatId; delta: number; capped: boolean }
  | { t: 'faint'; target: Pos; uid: string; participants: string[] }
  | { t: 'skip'; who: Pos; reason: 'sleep' | 'jolt' }
  | { t: 'wake'; who: Pos }
  | { t: 'catch'; target: Pos; item: string; fill: number; success: boolean }
  | { t: 'run'; success: boolean }
  | { t: 'item'; who: Pos; item: string; target: number; uid: string }
  | { t: 'text'; s: string }
  | { t: 'end'; winner: number | null; result: string };

export const STRUGGLE = 'bump';

// ------------------------------------------------------------------ building

export function fromKin(k: Kin, opts: { fullHp?: boolean; level?: number } = {}): BKin {
  const level = opts.level ?? k.level;
  const s = calcStats(k.species, level, k.genes);
  const sp = species(k.species);
  const hp = opts.fullHp ? s.hp : Math.max(0, Math.min(s.hp, k.hp));
  return {
    uid: k.uid,
    species: k.species,
    name: kinName(k),
    level,
    types: [...sp.types],
    atk: s.atk, def: s.def, spd: s.spd,
    hp, maxHp: s.hp,
    sp: maxSp(level), maxSp: maxSp(level),
    moves: [...k.moves],
    status: opts.fullHp ? null : k.status,
    sleepTurns: k.status === 'sleep' && !opts.fullHp ? 2 : 0,
    stages: { atk: 0, def: 0, spd: 0 },
    radiant: k.radiant,
  };
}

/** a squall boss: a storm-swollen wild kin with a big HP pool that acts once per player */
export function bossKin(k: Kin, players: number): BKin {
  const b = fromKin(k, { fullHp: true });
  const mult = players >= 2 ? 2.6 : 2.0;
  b.maxHp = Math.round(b.maxHp * mult);
  b.hp = b.maxHp;
  b.atk = Math.round(b.atk * 1.1);
  b.boss = Math.max(1, players);
  b.maxSp += 10;
  b.sp = b.maxSp;
  if (!b.moves.includes('squallburst')) b.moves = [...b.moves.slice(-3), 'squallburst'];
  return b;
}

export function view(k: BKin): KinView {
  return { uid: k.uid, species: k.species, name: k.name, level: k.level, types: k.types, hp: k.hp, maxHp: k.maxHp, status: k.status, radiant: k.radiant, boss: k.boss };
}

export function createBattle(kind: BattleKind, sides: Trainer[][], seed: number): { state: BattleState; events: BattleEvent[] } {
  const state: BattleState = {
    v: 1, kind, rng: seed >>> 0, turn: 1, sides, pending: {}, need: [], over: false, winner: null,
    runAttempts: 0, participants: {},
  };
  const events: BattleEvent[] = [];
  sides.forEach((side, s) => side.forEach((tr, slot) => {
    for (const k of tr.party) { k.sp = k.maxSp; k.stages = { atk: 0, def: 0, spd: 0 }; }
    const first = tr.party.findIndex((k) => k.hp > 0);
    tr.active = first;
    if (first >= 0) events.push({ t: 'send', who: { side: s, slot }, party: first, kin: view(tr.party[first]) });
  }));
  trackParticipants(state);
  checkEnd(state, events);
  computeNeed(state, events, new Rng(state.rng));
  return { state, events };
}

// ------------------------------------------------------------------ helpers

export function trainerAt(st: BattleState, p: Pos): Trainer | undefined {
  return st.sides[p.side]?.[p.slot];
}

export function activeAt(st: BattleState, p: Pos): BKin | null {
  const tr = trainerAt(st, p);
  if (!tr || tr.active < 0) return null;
  return tr.party[tr.active] ?? null;
}

function alive(k: BKin | null): k is BKin {
  return !!k && k.hp > 0;
}

export function foesOf(st: BattleState, p: Pos): Pos[] {
  const other = 1 - p.side;
  const out: Pos[] = [];
  st.sides[other].forEach((_, slot) => { if (alive(activeAt(st, { side: other, slot }))) out.push({ side: other, slot }); });
  return out;
}

export function stageMult(n: number): number {
  return n >= 0 ? (2 + n) / 2 : 2 / (2 - n);
}

function effSpeed(k: BKin): number {
  return k.spd * stageMult(k.stages.spd) * (k.status === 'jolt' ? 0.5 : 1);
}

const IMMUNE: Record<Status, TypeId> = { burn: 'ember', jolt: 'volt', blight: 'stone', sleep: 'plain' };

function immuneTo(k: BKin, s: Status): boolean {
  return s !== 'sleep' && k.types.includes(IMMUNE[s]);
}

function trackParticipants(st: BattleState): void {
  const mine = st.sides[0].map((_, slot) => activeAt(st, { side: 0, slot })).filter(alive).map((k) => k.uid);
  st.sides[1].forEach((_, slot) => {
    const foe = activeAt(st, { side: 1, slot });
    if (!foe) return;
    const list = st.participants[foe.uid] || (st.participants[foe.uid] = []);
    for (const u of mine) if (!list.includes(u)) list.push(u);
  });
}

// ------------------------------------------------------------------ actions

/** which actions a seat may take right now (used by menus and to validate remote players) */
export function canAct(st: BattleState, p: Pos, a: Action): boolean {
  const need = st.need.find((n) => n.side === p.side && n.slot === p.slot);
  if (!need || st.over) return false;
  const tr = trainerAt(st, p)!;
  if (a.kind === 'forfeit') return st.kind === 'pvp' || st.kind === 'raid';
  if (need.kind === 'replace') return a.kind === 'switch' && validSwitch(tr, a.to);
  const me = activeAt(st, p);
  switch (a.kind) {
    case 'move': return !!me && Number.isInteger(a.move) && a.move >= 0 && a.move < me.moves.length;
    case 'switch': return validSwitch(tr, a.to);
    case 'item': return st.kind !== 'pvp' && st.kind !== 'raid' && !!ITEMS[a.item] && Number.isInteger(a.target) && !!tr.party[a.target];
    case 'catch': return st.kind === 'wild';
    case 'run': return st.kind === 'wild';
  }
}

function validSwitch(tr: Trainer, to: number): boolean {
  return Number.isInteger(to) && to !== tr.active && !!tr.party[to] && tr.party[to].hp > 0;
}

/** submit one seat's action; returns events if this completed a turn or a replacement */
export function submit(st: BattleState, p: Pos, a: Action): BattleEvent[] {
  if (!canAct(st, p, a)) return [];
  const rng = new Rng(st.rng);
  const events: BattleEvent[] = [];
  if (a.kind === 'forfeit') {
    st.over = true;
    st.winner = 1 - p.side;
    st.result = p.side === 0 ? 'forfeit' : 'win';
    events.push({ t: 'text', s: `${trainerAt(st, p)!.name} gave up the battle.` });
    events.push({ t: 'end', winner: st.winner, result: st.result });
    st.need = [];
    return events;
  }
  const need = st.need.find((n) => n.side === p.side && n.slot === p.slot)!;
  if (need.kind === 'replace' && a.kind === 'switch') {
    sendIn(st, p, a.to, events);
    st.need = st.need.filter((n) => n !== need);
    if (!st.need.length) computeNeed(st, events, rng);
    st.rng = rng.state;
    return events;
  }
  st.pending[posKey(p)] = a;
  st.need = st.need.filter((n) => n !== need);
  if (st.need.length) { st.rng = rng.state; return events; }
  resolveTurn(st, rng, events);
  st.rng = rng.state;
  return events;
}

function sendIn(st: BattleState, p: Pos, to: number, events: BattleEvent[]): void {
  const tr = trainerAt(st, p)!;
  tr.active = to;
  const k = tr.party[to];
  k.stages = { atk: 0, def: 0, spd: 0 };
  events.push({ t: 'send', who: p, party: to, kin: view(k) });
  trackParticipants(st);
}

interface Queued { pos: Pos; action: Action; extra: number; tie: number }

function priorityOf(st: BattleState, q: Queued): number {
  switch (q.action.kind) {
    case 'run': return 60;
    case 'catch': return 50;
    case 'switch': return 40;
    case 'item': return 30;
    case 'move': {
      const k = activeAt(st, q.pos);
      const m = k ? MOVES[k.moves[q.action.move]] : undefined;
      return m?.prio ?? 0;
    }
    default: return 0;
  }
}

function resolveTurn(st: BattleState, rng: Rng, ev: BattleEvent[]): void {
  const queue: Queued[] = [];
  st.sides.forEach((side, s) => side.forEach((tr, slot) => {
    const pos = { side: s, slot };
    const k = activeAt(st, pos);
    if (!alive(k)) return;
    const a = st.pending[posKey(pos)] ?? aiAction(st, pos, rng);
    queue.push({ pos, action: a, extra: 0, tie: rng.next() });
    for (let i = 1; i < (k.boss ?? 1); i++) queue.push({ pos, action: aiAction(st, pos, rng), extra: i, tie: rng.next() });
  }));
  queue.sort((a, b) => {
    if (a.extra !== b.extra) return a.extra - b.extra;
    const pa = priorityOf(st, a), pb = priorityOf(st, b);
    if (pa !== pb) return pb - pa;
    const sa = activeAt(st, a.pos), sb = activeAt(st, b.pos);
    const va = sa ? effSpeed(sa) : 0, vb = sb ? effSpeed(sb) : 0;
    if (va !== vb) return vb - va;
    return a.tie - b.tie;
  });
  for (const q of queue) {
    if (st.over) break;
    const k = activeAt(st, q.pos);
    if (!alive(k) && q.action.kind !== 'item' && q.action.kind !== 'switch') continue;
    switch (q.action.kind) {
      case 'move': doMove(st, rng, ev, q.pos, q.action.move); break;
      case 'switch': if (validSwitch(trainerAt(st, q.pos)!, q.action.to)) { ev.push({ t: 'recall', who: q.pos }); sendIn(st, q.pos, q.action.to, ev); } break;
      case 'item': doItem(st, ev, q.pos, q.action.item, q.action.target); break;
      case 'catch': doCatch(st, rng, ev, q.action.item, q.action.power); break;
      case 'run': doRun(st, rng, ev, q.pos); break;
    }
    checkEnd(st, ev);
  }
  if (!st.over) endOfTurn(st, ev);
  st.pending = {};
  st.turn++;
  trackParticipants(st);
  computeNeed(st, ev, rng);
}

function endOfTurn(st: BattleState, ev: BattleEvent[]): void {
  st.sides.forEach((side, s) => side.forEach((_, slot) => {
    const pos = { side: s, slot };
    const k = activeAt(st, pos);
    if (!alive(k)) return;
    if (k.status === 'burn' || k.status === 'blight') {
      const amount = Math.max(1, Math.floor(k.maxHp / (k.status === 'burn' ? 16 : 8)));
      k.hp = Math.max(0, k.hp - amount);
      ev.push({ t: 'dmg', target: pos, amount, hp: k.hp, eff: 1, crit: false, src: k.status });
      if (k.hp <= 0) faint(st, pos, ev);
    }
    if (k.hp > 0) k.sp = Math.min(k.maxSp, k.sp + 1);
  }));
  checkEnd(st, ev);
}

function computeNeed(st: BattleState, ev: BattleEvent[], rng: Rng): void {
  st.need = [];
  if (st.over) return;
  st.sides.forEach((side, s) => side.forEach((tr, slot) => {
    const pos = { side: s, slot };
    if (alive(activeAt(st, pos))) return;
    const healthy = tr.party.map((k, i) => (k.hp > 0 ? i : -1)).filter((i) => i >= 0);
    if (!healthy.length) { tr.active = -1; return; }
    if (tr.ai || tr.autoReplace) sendIn(st, pos, pickReplacement(st, pos, healthy, rng), ev);
    else st.need.push({ side: s, slot, kind: 'replace' });
  }));
  if (st.need.length) return;
  st.sides.forEach((side, s) => side.forEach((tr, slot) => {
    if (tr.ai || !alive(activeAt(st, { side: s, slot }))) return;
    st.need.push({ side: s, slot, kind: 'action' });
  }));
}

function pickReplacement(st: BattleState, pos: Pos, healthy: number[], rng: Rng): number {
  const tr = trainerAt(st, pos)!;
  if (tr.ai !== 'smart') return healthy[0];
  // smart trainers send in whatever hits the current foe hardest
  const foe = foesOf(st, pos).map((f) => activeAt(st, f)).find(alive);
  if (!foe) return healthy[0];
  let best = healthy[0], bestScore = -1;
  for (const i of healthy) {
    const k = tr.party[i];
    let sc = 0;
    for (const id of k.moves) { const m = MOVES[id]; if (m?.power) sc = Math.max(sc, m.power * effectiveness(m.type, foe.types) * (k.types.includes(m.type) ? 1.5 : 1)); }
    sc += rng.next();
    if (sc > bestScore) { bestScore = sc; best = i; }
  }
  return best;
}

function checkEnd(st: BattleState, ev: BattleEvent[]): void {
  if (st.over) return;
  const out = st.sides.map((side) => side.every((tr) => tr.party.every((k) => k.hp <= 0)));
  if (!out[0] && !out[1]) return;
  st.over = true;
  st.winner = out[0] && out[1] ? null : out[1] ? 0 : 1;
  st.result = st.winner === null ? 'draw' : st.winner === 0 ? 'win' : 'lose';
  st.need = [];
  ev.push({ t: 'end', winner: st.winner, result: st.result });
}

function faint(st: BattleState, pos: Pos, ev: BattleEvent[]): void {
  const k = activeAt(st, pos);
  if (!k) return;
  k.hp = 0;
  k.status = null;
  ev.push({ t: 'faint', target: pos, uid: k.uid, participants: pos.side === 1 ? [...(st.participants[k.uid] || [])] : [] });
}

// ------------------------------------------------------------------ moves

export function calcDamage(user: BKin, target: BKin, m: Move, rng: Rng, spread: boolean): { dmg: number; eff: number; crit: boolean } {
  const eff = effectiveness(m.type, target.types);
  if (eff === 0) return { dmg: 0, eff, crit: false };
  const highCrit = m.effects?.some((e) => e.kind === 'crit');
  const crit = rng.chance(highCrit ? 1 / 6 : 1 / 16);
  let atkStage = user.stages.atk, defStage = target.stages.def;
  if (crit) { atkStage = Math.max(0, atkStage); defStage = Math.min(0, defStage); }
  let A = user.atk * stageMult(atkStage);
  const D = Math.max(1, target.def * stageMult(defStage));
  if (user.status === 'burn') A *= 0.5;
  const base = Math.floor(Math.floor((Math.floor((2 * user.level) / 5 + 2) * m.power * A) / D) / 50) + 2;
  const stab = user.types.includes(m.type) ? 1.5 : 1;
  const rand = 0.85 + rng.next() * 0.15;
  const dmg = Math.floor(base * stab * eff * (crit ? 1.5 : 1) * rand * (spread ? 0.75 : 1));
  return { dmg: Math.max(1, dmg), eff, crit };
}

function pickTargets(st: BattleState, pos: Pos, m: Move, rng: Rng): Pos[] {
  if (m.target === 'self') return [pos];
  const foes = foesOf(st, pos);
  if (m.target === 'allFoes') return foes;
  if (!foes.length) return [];
  const tr = trainerAt(st, pos)!;
  if (tr.ai) return [foes[Math.floor(rng.next() * foes.length)]];
  return [foes.find((f) => f.slot === pos.slot) ?? foes[0]];
}

function doMove(st: BattleState, rng: Rng, ev: BattleEvent[], pos: Pos, moveIdx: number): void {
  const user = activeAt(st, pos)!;
  if (user.status === 'sleep') {
    if (user.sleepTurns > 0) { user.sleepTurns--; ev.push({ t: 'skip', who: pos, reason: 'sleep' }); return; }
    user.status = null;
    ev.push({ t: 'wake', who: pos });
  }
  if (user.status === 'jolt' && rng.chance(0.25)) { ev.push({ t: 'skip', who: pos, reason: 'jolt' }); return; }
  let m = MOVES[user.moves[moveIdx]];
  let flail = false;
  if (!m || m.sp > user.sp) {
    const affordable = user.moves.map((id) => MOVES[id]).filter((x) => x && x.sp <= user.sp);
    m = affordable.find((x) => x.power > 0) ?? affordable[0];
    if (!m) { m = MOVES[STRUGGLE]; flail = true; }
  }
  if (!flail) user.sp -= m.sp;
  ev.push({ t: 'move', who: pos, move: m.id, flail: flail || undefined });
  const targets = pickTargets(st, pos, m, rng);
  if (!targets.length) { ev.push({ t: 'text', s: 'But there was nothing to hit!' }); return; }
  if (m.target === 'self') { applyEffects(st, rng, ev, pos, pos, m, 0, true); return; }
  const spread = targets.length > 1;
  for (const tp of targets) {
    const tk = activeAt(st, tp);
    if (!alive(tk)) continue;
    if (m.acc > 0 && !rng.chance(m.acc / 100)) { ev.push({ t: 'miss', who: pos, target: tp }); continue; }
    if (m.power > 0) {
      const multi = m.effects?.find((e) => e.kind === 'multi') as Extract<Effect, { kind: 'multi' }> | undefined;
      const hits = multi ? rng.int(multi.min, multi.max) : 1;
      let total = 0, landed = 0;
      for (let h = 0; h < hits && tk.hp > 0; h++) {
        const r = calcDamage(user, tk, m, rng, spread);
        if (r.eff === 0) { ev.push({ t: 'dmg', target: tp, amount: 0, hp: tk.hp, eff: 0, crit: false }); break; }
        tk.hp = Math.max(0, tk.hp - r.dmg);
        total += r.dmg; landed++;
        ev.push({ t: 'dmg', target: tp, amount: r.dmg, hp: tk.hp, eff: r.eff, crit: r.crit, hit: hits > 1 ? h + 1 : undefined });
      }
      if (hits > 1 && landed > 1) ev.push({ t: 'text', s: `It hit ${landed} times!` });
      if (total > 0) {
        for (const e of m.effects || []) {
          if (e.kind === 'drain' && user.hp > 0) {
            const amount = Math.min(user.maxHp - user.hp, Math.max(1, Math.floor(total * e.frac)));
            if (amount > 0) { user.hp += amount; ev.push({ t: 'heal', target: pos, amount, hp: user.hp }); }
          }
          if (e.kind === 'recoil' && user.hp > 0) {
            const amount = Math.max(1, Math.floor(total * e.frac));
            user.hp = Math.max(0, user.hp - amount);
            ev.push({ t: 'dmg', target: pos, amount, hp: user.hp, eff: 1, crit: false, src: 'recoil' });
          }
        }
        if (tk.hp > 0) applyEffects(st, rng, ev, pos, tp, m, total, false);
      }
      if (tk.hp <= 0) faint(st, tp, ev);
      if (user.hp <= 0) { faint(st, pos, ev); break; }
    } else {
      applyEffects(st, rng, ev, pos, tp, m, 0, true);
    }
  }
}

function applyEffects(st: BattleState, rng: Rng, ev: BattleEvent[], userPos: Pos, targetPos: Pos, m: Move, _dmg: number, primary: boolean): void {
  const user = activeAt(st, userPos)!;
  for (const e of m.effects || []) {
    if (e.kind === 'status') {
      if (!rng.chance(e.chance)) continue;
      const t = activeAt(st, targetPos);
      if (!alive(t)) continue;
      if (t.status) { if (primary) ev.push({ t: 'status', target: targetPos, status: t.status, fail: 'has' }); continue; }
      if (immuneTo(t, e.status)) { if (primary) ev.push({ t: 'status', target: targetPos, status: e.status, fail: 'immune' }); continue; }
      t.status = e.status;
      if (e.status === 'sleep') t.sleepTurns = rng.int(1, 3);
      ev.push({ t: 'status', target: targetPos, status: e.status });
    } else if (e.kind === 'stats') {
      if (!rng.chance(e.chance)) continue;
      const who = e.who === 'self' ? userPos : targetPos;
      const t = activeAt(st, who);
      if (!alive(t)) continue;
      for (const [stat, delta] of e.changes) {
        const before = t.stages[stat];
        const after = Math.max(-6, Math.min(6, before + delta));
        t.stages[stat] = after;
        ev.push({ t: 'stat', target: who, stat, delta, capped: after === before });
      }
    } else if (e.kind === 'heal') {
      const amount = Math.min(user.maxHp - user.hp, Math.floor(user.maxHp * e.frac));
      if (amount <= 0) { ev.push({ t: 'text', s: `${user.name} is already at full health.` }); continue; }
      user.hp += amount;
      ev.push({ t: 'heal', target: userPos, amount, hp: user.hp });
    }
  }
}

// ------------------------------------------------------------------ items, catching, running

function doItem(st: BattleState, ev: BattleEvent[], pos: Pos, itemId: string, target: number): void {
  const tr = trainerAt(st, pos)!;
  const k = tr.party[target];
  const it = ITEMS[itemId];
  if (!k || !it) return;
  ev.push({ t: 'item', who: pos, item: itemId, target, uid: k.uid });
  const where: Pos = tr.active === target ? pos : { side: pos.side, slot: -1 - target };
  if (it.kind === 'heal') {
    if (k.hp <= 0) { ev.push({ t: 'text', s: 'It had no effect.' }); return; }
    const amount = Math.min(k.maxHp - k.hp, it.power ?? 0);
    k.hp += amount;
    ev.push({ t: 'heal', target: where, amount, hp: k.hp });
  } else if (it.kind === 'cure') {
    if (!k.status) { ev.push({ t: 'text', s: 'It had no effect.' }); return; }
    k.status = null;
    ev.push({ t: 'status', target: where, status: null });
  } else if (it.kind === 'revive') {
    if (k.hp > 0) { ev.push({ t: 'text', s: 'It had no effect.' }); return; }
    k.hp = Math.max(1, Math.floor(k.maxHp * (it.power ?? 0.5)));
    ev.push({ t: 'heal', target: where, amount: k.hp, hp: k.hp });
  }
}

/** chance that a lantern befriends a wild kin */
export function catchChance(k: BKin, power: number): number {
  const sp = species(k.species);
  const hpFactor = (3 * k.maxHp - 2 * k.hp) / (3 * k.maxHp);
  const statusBonus = k.status === 'sleep' ? 2 : k.status ? 1.5 : 1;
  let p = (hpFactor * sp.catch * power * statusBonus) / 255;
  if (sp.legendary) p = Math.min(p, 0.35);
  return Math.max(0, Math.min(1, p));
}

function doCatch(st: BattleState, rng: Rng, ev: BattleEvent[], itemId: string, power: number): void {
  const tp = { side: 1, slot: 0 };
  const k = activeAt(st, tp);
  if (st.kind !== 'wild' || !alive(k)) return;
  const p = catchChance(k, power);
  const success = rng.chance(p);
  const fill = success ? 1 : Math.max(0.08, Math.min(0.94, p * (0.55 + rng.next() * 0.7)));
  ev.push({ t: 'catch', target: tp, item: itemId, fill, success });
  if (success) {
    st.over = true;
    st.winner = 0;
    st.result = 'caught';
    st.caughtUid = k.uid;
    st.need = [];
    ev.push({ t: 'end', winner: 0, result: 'caught' });
  }
}

function doRun(st: BattleState, rng: Rng, ev: BattleEvent[], pos: Pos): void {
  if (st.kind !== 'wild') return;
  const me = activeAt(st, pos), foe = activeAt(st, { side: 1, slot: 0 });
  if (!me || !foe) return;
  st.runAttempts++;
  const a = effSpeed(me), b = Math.max(1, effSpeed(foe));
  const ok = a >= b || rng.chance(Math.min(1, ((a * 32) / b + 30 * st.runAttempts) / 256));
  ev.push({ t: 'run', success: ok });
  if (ok) {
    st.over = true;
    st.winner = null;
    st.result = 'run';
    st.need = [];
    ev.push({ t: 'end', winner: null, result: 'run' });
  }
}

// ------------------------------------------------------------------ AI

export function aiAction(st: BattleState, pos: Pos, rng: Rng): Action {
  const tr = trainerAt(st, pos)!;
  const me = activeAt(st, pos)!;
  const foes = foesOf(st, pos).map((p) => activeAt(st, p)!).filter(alive);
  const options = me.moves.map((id, i) => ({ i, m: MOVES[id] })).filter((o) => o.m && o.m.sp <= me.sp);
  if (!options.length || !foes.length) return { kind: 'move', move: 0 };
  if (tr.ai === 'wild') {
    const weighted = options.map((o) => ({ ...o, weight: o.m.power > 0 ? 3 : 1 }));
    return { kind: 'move', move: rng.weighted(weighted).i };
  }
  const score = (m: Move): number => {
    if (m.power > 0) {
      let best = 0;
      for (const f of foes) {
        const eff = effectiveness(m.type, f.types);
        let s = m.power * eff * (me.types.includes(m.type) ? 1.5 : 1) * ((m.acc || 100) / 100);
        if (m.target === 'allFoes' && foes.length > 1) s *= 1.5;
        if (m.effects?.some((e) => e.kind === 'recoil') && me.hp < me.maxHp * 0.35) s *= 0.6;
        best = Math.max(best, s);
      }
      return best;
    }
    let s = 0;
    for (const e of m.effects || []) {
      if (e.kind === 'heal') s = Math.max(s, me.hp < me.maxHp * 0.4 ? 140 : 0);
      if (e.kind === 'status') {
        const f = foes[0];
        s = Math.max(s, !f.status && !immuneTo(f, e.status) ? (e.status === 'sleep' ? 75 : 55) * ((m.acc || 100) / 100) : 0);
      }
      if (e.kind === 'stats') {
        const t = e.who === 'self' ? me : foes[0];
        const cur = t.stages[e.changes[0][0]];
        const fresh = e.who === 'self' ? cur < 2 : cur > -2;
        s = Math.max(s, fresh && me.hp > me.maxHp * 0.5 ? (st.turn <= 2 ? 50 : 22) : 0);
      }
    }
    return s;
  };
  const ranked = options.map((o) => ({ ...o, s: score(o.m) + rng.next() * 8 })).sort((a, b) => b.s - a.s);
  const sharp = tr.ai === 'smart' || tr.ai === 'boss' ? 0.88 : 0.68;
  const pick = rng.chance(sharp) ? ranked[0] : ranked[Math.floor(rng.next() * ranked.length)];
  return { kind: 'move', move: pick.i };
}

/** the battle as one seat should see it: the other side's bench stays hidden */
export function viewFor(st: BattleState, side: number): BattleState {
  const copy = JSON.parse(JSON.stringify(st)) as BattleState;
  copy.pending = {};
  copy.sides[1 - side].forEach((tr) => {
    tr.party = tr.party.map((k, i) => (i === tr.active ? { ...k, moves: [], genes: undefined } as BKin : { ...k, moves: [], name: '?', species: k.hp > 0 ? 'unknown' : 'fainted' } as BKin));
  });
  return copy;
}
