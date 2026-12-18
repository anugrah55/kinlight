import { describe, it, expect } from 'vitest';
import { Rng } from '../shared/rng.ts';
import { makeKin, gainXp, evolutionReady, evolve, stats } from '../shared/creature.ts';
import { SPECIES_ORDER } from '../shared/species.ts';
import { createBattle, submit, fromKin, bossKin, viewFor, calcDamage, type BattleState, type Action, type Trainer } from '../shared/battle.ts';
import { MOVES } from '../shared/moves.ts';

function wild(seed: number, mine: string, myLv: number, foe: string, foeLv: number) {
  const rng = new Rng(seed);
  const me: Trainer = { id: 'p', name: 'Ada', party: [fromKin(makeKin(mine, myLv, rng, 'Ada'))], active: 0 };
  const them: Trainer = { id: 'wild', name: 'wild', party: [fromKin(makeKin(foe, foeLv, rng))], active: 0, ai: 'wild' };
  return createBattle('wild', [[me], [them]], seed);
}

function randomAction(st: BattleState, side: number, slot: number, rng: Rng): Action {
  const need = st.need.find((n) => n.side === side && n.slot === slot)!;
  const tr = st.sides[side][slot];
  if (need.kind === 'replace') return { kind: 'switch', to: tr.party.findIndex((k, i) => k.hp > 0 && i !== tr.active) };
  const r = rng.next();
  if (st.kind === 'wild' && r < 0.08) return { kind: 'run' };
  if (st.kind === 'wild' && r < 0.18) return { kind: 'catch', item: 'lantern', power: 1 };
  const k = tr.party[tr.active];
  return { kind: 'move', move: rng.int(0, k.moves.length - 1) };
}

function play(st: BattleState, seed: number, maxSteps = 500): number {
  const rng = new Rng(seed ^ 0x9e3779b9);
  let steps = 0;
  while (!st.over && steps < maxSteps) {
    const n = st.need[0];
    expect(n, 'battle not over but nobody is asked to act').toBeDefined();
    submit(st, n, randomAction(st, n.side, n.slot, rng));
    steps++;
  }
  return steps;
}

describe('battle engine', () => {
  it('random wild battles always finish with a sensible result', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const a = SPECIES_ORDER[seed % SPECIES_ORDER.length], b = SPECIES_ORDER[(seed * 7) % SPECIES_ORDER.length];
      const { state } = wild(seed, a, 5 + (seed % 30), b, 3 + (seed % 25));
      play(state, seed);
      expect(state.over).toBe(true);
      expect(['win', 'lose', 'run', 'caught', 'draw']).toContain(state.result);
      for (const side of state.sides) for (const tr of side) for (const k of tr.party) {
        expect(k.hp).toBeGreaterThanOrEqual(0);
        expect(k.hp).toBeLessThanOrEqual(k.maxHp);
        expect(k.sp).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('is deterministic for the same seed and actions', () => {
    const run = () => {
      const { state, events } = wild(42, 'embaa', 8, 'sproutbara', 7);
      const log = [...events];
      const rng = new Rng(7);
      while (!state.over) {
        const n = state.need[0];
        log.push(...submit(state, n, { kind: 'move', move: rng.int(0, state.sides[0][0].party[0].moves.length - 1) }));
      }
      return JSON.stringify(log, (k, v) => (k === 'uid' || k === 'participants' ? undefined : v));
    };
    expect(run()).toBe(run());
  });

  it('asks the player to send in a replacement when their kin faints', () => {
    const rng = new Rng(3);
    const weak = fromKin(makeKin('nibbit', 2, rng));
    const backup = fromKin(makeKin('narlet', 20, rng));
    const me: Trainer = { id: 'p', name: 'Ada', party: [weak, backup], active: 0 };
    const foe: Trainer = { id: 'ai', name: 'Marlo', party: [fromKin(makeKin('kilnram', 30, rng))], active: 0, ai: 'smart' };
    const { state } = createBattle('trainer', [[me], [foe]], 99);
    let sawReplace = false;
    for (let i = 0; i < 60 && !state.over; i++) {
      const n = state.need[0];
      if (n.kind === 'replace') {
        sawReplace = true;
        expect(submit(state, n, { kind: 'move', move: 0 })).toEqual([]);
        const ev = submit(state, n, { kind: 'switch', to: 1 });
        expect(ev.some((e) => e.t === 'send')).toBe(true);
      } else submit(state, n, { kind: 'move', move: 0 });
    }
    expect(sawReplace).toBe(true);
  });

  it('a lantern on a sleeping, nearly fainted common kin usually works', () => {
    let caught = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { state } = wild(seed, 'narlet', 10, 'nibbit', 3);
      const foe = state.sides[1][0].party[0];
      foe.hp = 1; foe.status = 'sleep'; foe.sleepTurns = 3;
      submit(state, state.need[0], { kind: 'catch', item: 'lantern', power: 1 });
      if (state.result === 'caught') caught++;
    }
    expect(caught).toBeGreaterThan(190);
  });

  it('two players can take on a squall boss together', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = new Rng(seed);
      const p1: Trainer = { id: 'a', name: 'Ada', party: [fromKin(makeKin('kilnram', 22, rng)), fromKin(makeKin('puffling', 18, rng))], active: 0, autoReplace: true };
      const p2: Trainer = { id: 'b', name: 'Ben', party: [fromKin(makeKin('narwave', 22, rng))], active: 0, autoReplace: true };
      const boss: Trainer = { id: 'squall', name: 'Squall', party: [bossKin(makeKin('stormpuff', 24, rng), 2)], active: 0, ai: 'boss' };
      const { state } = createBattle('raid', [[p1, p2], [boss]], seed);
      expect(state.need.length).toBe(2);
      let moveEvents = 0;
      const r = new Rng(seed + 1);
      for (let i = 0; i < 400 && !state.over; i++) {
        const n = state.need[0];
        const ev = submit(state, n, randomAction(state, n.side, n.slot, r));
        moveEvents += ev.filter((e) => e.t === 'move' && e.who.side === 1).length;
      }
      expect(state.over).toBe(true);
      expect(moveEvents).toBeGreaterThan(0);
    }
  });

  it('hides the other side\'s bench from a player', () => {
    const rng = new Rng(5);
    const me: Trainer = { id: 'a', name: 'Ada', party: [fromKin(makeKin('embaa', 10, rng)), fromKin(makeKin('nibbit', 10, rng))], active: 0 };
    const them: Trainer = { id: 'b', name: 'Ben', party: [fromKin(makeKin('narlet', 10, rng)), fromKin(makeKin('flicker', 10, rng))], active: 0 };
    const { state } = createBattle('pvp', [[me], [them]], 1);
    const v = viewFor(state, 0);
    expect(v.sides[1][0].party[1].species).toBe('unknown');
    expect(v.sides[1][0].party[0].moves).toEqual([]);
    expect(v.sides[0][0].party[1].species).toBe('nibbit');
  });

  it('damage is in a sane range and type matchups matter', () => {
    const rng = new Rng(11);
    const a = fromKin(makeKin('embaa', 10, rng)), b = fromKin(makeKin('sproutbara', 10, rng)), c = fromKin(makeKin('narlet', 10, rng));
    const m = MOVES.flamelash;
    let strong = 0, weak = 0;
    for (let i = 0; i < 200; i++) { strong += calcDamage(a, b, m, rng, false).dmg; weak += calcDamage(a, c, m, rng, false).dmg; }
    expect(strong / 200).toBeGreaterThan(10);
    expect(strong / 200).toBeLessThan(b.maxHp);
    expect(strong).toBeGreaterThan(weak * 3);
  });
});

describe('kin growth', () => {
  it('levels up, learns moves and becomes ready to evolve', () => {
    const k = makeKin('embaa', 5, new Rng(1), 'Ada');
    const hp0 = stats(k).hp;
    const ups = gainXp(k, 5000);
    expect(k.level).toBeGreaterThanOrEqual(16);
    expect(ups.length).toBe(k.level - 5);
    expect(stats(k).hp).toBeGreaterThan(hp0);
    expect(k.moves.length).toBeLessThanOrEqual(4);
    expect(evolutionReady(k)).toBe('kilnram');
    evolve(k, 'kilnram');
    expect(k.species).toBe('kilnram');
    expect(k.hp).toBeLessThanOrEqual(stats(k).hp);
  });
});
