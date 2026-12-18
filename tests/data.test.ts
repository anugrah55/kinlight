import { describe, it, expect } from 'vitest';
import { SPECIES } from '../shared/species.ts';
import { MOVES } from '../shared/moves.ts';
import { ITEMS } from '../shared/items.ts';
import { TYPES, effectiveness } from '../shared/types.ts';
import { movesAtLevel } from '../shared/creature.ts';

describe('game data', () => {
  it('every learnset move exists', () => {
    for (const s of Object.values(SPECIES)) for (const [lv, m] of s.learn) {
      expect(MOVES[m], `${s.id} learns unknown move ${m}`).toBeDefined();
      expect(lv).toBeGreaterThanOrEqual(1);
    }
  });
  it('evolutions point forward to real species', () => {
    for (const s of Object.values(SPECIES)) if (s.evo) {
      expect(SPECIES[s.evo.to], `${s.id} evolves into unknown ${s.evo.to}`).toBeDefined();
      expect(s.evo.level).toBeGreaterThan(1);
    }
  });
  it('every species knows a move at level 1 and has valid types', () => {
    for (const s of Object.values(SPECIES)) {
      expect(movesAtLevel(s.id, 1).length, s.id).toBeGreaterThan(0);
      for (const t of s.types) expect(TYPES).toContain(t);
    }
  });
  it('evolved forms learn something at their evolution level or later', () => {
    for (const s of Object.values(SPECIES)) if (s.evo) {
      const next = SPECIES[s.evo.to];
      expect(next.learn.some(([lv]) => lv >= s.evo!.level), next.id).toBe(true);
    }
  });
  it('items are well formed', () => {
    for (const i of Object.values(ITEMS)) {
      expect(i.name.length).toBeGreaterThan(0);
      if (i.kind === 'lantern') expect(i.power).toBeGreaterThan(0);
    }
  });
  it('type chart basics', () => {
    expect(effectiveness('ember', ['bloom'])).toBe(2);
    expect(effectiveness('tide', ['ember'])).toBe(2);
    expect(effectiveness('bloom', ['tide'])).toBe(2);
    expect(effectiveness('volt', ['stone'])).toBe(0);
    expect(effectiveness('tide', ['tide', 'frost'])).toBe(0.5);
    expect(effectiveness('ember', ['tide', 'stone'])).toBe(0.25);
    expect(effectiveness('stone', ['ember', 'glow'])).toBe(2);
  });
});
