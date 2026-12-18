// A kin you own: stats, experience, levelling, learning moves and evolving.
import { Rng } from './rng.ts';
import { SPECIES, species, type Growth } from './species.ts';
import { MOVES, type Status } from './moves.ts';

export interface Genes { hp: number; atk: number; def: number; spd: number }

export interface Kin {
  uid: string;
  species: string;
  nick?: string;
  level: number;
  xp: number;
  genes: Genes;
  hp: number;
  moves: string[];
  status: Status | null;
  /** original keeper's name */
  ot: string;
  /** rare alternate colouring */
  radiant?: boolean;
  met?: string;
}

export interface Stats { hp: number; atk: number; def: number; spd: number }

export const MAX_LEVEL = 100;

export function calcStats(speciesId: string, level: number, genes: Genes): Stats {
  const b = species(speciesId).base;
  const f = (base: number, gene: number) => Math.floor(((base * 2 + gene) * level) / 100) + 5;
  return {
    hp: Math.floor(((b.hp * 2 + genes.hp) * level) / 100) + level + 10,
    atk: f(b.atk, genes.atk),
    def: f(b.def, genes.def),
    spd: f(b.spd, genes.spd),
  };
}

export function stats(k: Kin): Stats {
  return calcStats(k.species, k.level, k.genes);
}

export function maxSp(level: number): number {
  return 10 + Math.floor(level / 5);
}

export function xpForLevel(growth: Growth, n: number): number {
  if (n <= 1) return 0;
  const c = n * n * n;
  return Math.floor(growth === 'fast' ? c * 0.8 : growth === 'slow' ? c * 1.25 : c);
}

export function xpToNext(k: Kin): { into: number; need: number } {
  const g = species(k.species).growth;
  const lo = xpForLevel(g, k.level), hi = xpForLevel(g, k.level + 1);
  return { into: k.xp - lo, need: hi - lo };
}

/** a species and the forms it evolved from, earliest first */
export function evolutionLine(speciesId: string): string[] {
  const line = [speciesId];
  for (let guard = 0; guard < 4; guard++) {
    const prev = Object.values(SPECIES).find((s) => s.evo?.to === line[0]);
    if (!prev) break;
    line.unshift(prev.id);
  }
  return line;
}

/** the last four moves a kin of this species knows by a level (earlier forms' moves count) */
export function movesAtLevel(speciesId: string, level: number): string[] {
  const entries: [number, string][] = [];
  for (const id of evolutionLine(speciesId)) entries.push(...species(id).learn);
  entries.sort((a, b) => a[0] - b[0]);
  const learned: string[] = [];
  for (const [lv, m] of entries) {
    if (lv > level) continue;
    const at = learned.indexOf(m);
    if (at >= 0) learned.splice(at, 1);
    learned.push(m);
  }
  return learned.slice(-4);
}

let uidCounter = 0;
export function newUid(rng?: Rng): string {
  const r = rng ? rng.int(0, 0xffffff) : Math.floor(Math.random() * 0xffffff);
  uidCounter = (uidCounter + 1) % 0xffff;
  return Date.now().toString(36) + r.toString(36) + uidCounter.toString(36);
}

export function makeKin(speciesId: string, level: number, rng: Rng, ot = 'Wild', met?: string): Kin {
  const genes: Genes = { hp: rng.int(0, 15), atk: rng.int(0, 15), def: rng.int(0, 15), spd: rng.int(0, 15) };
  const k: Kin = {
    uid: newUid(rng),
    species: speciesId,
    level,
    xp: xpForLevel(species(speciesId).growth, level),
    genes,
    hp: 0,
    moves: movesAtLevel(speciesId, level),
    status: null,
    ot,
    radiant: rng.chance(1 / 256),
    met,
  };
  k.hp = stats(k).hp;
  return k;
}

export function kinName(k: Pick<Kin, 'nick' | 'species'>): string {
  return k.nick || species(k.species).name;
}

export interface LevelUp {
  level: number;
  /** learned automatically */
  learned: string[];
  /** wanted to learn but already knows four: the player chooses */
  offered: string[];
  gained: Stats;
}

/** add experience; returns one entry per level gained (stats and HP grow as it levels) */
export function gainXp(k: Kin, amount: number): LevelUp[] {
  const sp = species(k.species);
  const ups: LevelUp[] = [];
  k.xp += Math.max(0, Math.floor(amount));
  while (k.level < MAX_LEVEL && k.xp >= xpForLevel(sp.growth, k.level + 1)) {
    const before = stats(k);
    k.level++;
    const after = stats(k);
    if (k.hp > 0) k.hp = Math.min(after.hp, k.hp + (after.hp - before.hp));
    const up: LevelUp = {
      level: k.level,
      learned: [],
      offered: [],
      gained: { hp: after.hp - before.hp, atk: after.atk - before.atk, def: after.def - before.def, spd: after.spd - before.spd },
    };
    for (const [lv, m] of sp.learn) {
      if (lv !== k.level || k.moves.includes(m)) continue;
      if (k.moves.length < 4) { k.moves.push(m); up.learned.push(m); }
      else up.offered.push(m);
    }
    ups.push(up);
  }
  if (k.level >= MAX_LEVEL) k.xp = Math.min(k.xp, xpForLevel(sp.growth, MAX_LEVEL));
  return ups;
}

/** which species this kin is ready to become, if any */
export function evolutionReady(k: Kin): string | null {
  const evo = species(k.species).evo;
  return evo && k.level >= evo.level && k.hp > 0 ? evo.to : null;
}

/** evolve in place: keeps genes, HP fraction, moves; learns the new form's moves at this level */
export function evolve(k: Kin, to: string): string[] {
  const before = stats(k);
  const frac = before.hp ? k.hp / before.hp : 1;
  k.species = to;
  const after = stats(k);
  k.hp = Math.max(1, Math.round(after.hp * frac));
  const learned: string[] = [];
  for (const [lv, m] of species(to).learn) {
    if (lv === k.level && !k.moves.includes(m) && k.moves.length < 4) { k.moves.push(m); learned.push(m); }
  }
  return learned;
}

export function healKin(k: Kin): void {
  k.hp = stats(k).hp;
  k.status = null;
}

/** experience for defeating a kin */
export function xpYield(foeSpecies: string, foeLevel: number, trainer: boolean): number {
  return Math.floor((species(foeSpecies).xp * foeLevel) / 7 * (trainer ? 1.5 : 1));
}

/** sanity-check a kin from an untrusted source (another player's browser) */
export function validKin(k: unknown): k is Kin {
  if (!k || typeof k !== 'object') return false;
  const o = k as Record<string, unknown>;
  if (typeof o.species !== 'string' || !SPECIES[o.species]) return false;
  if (typeof o.level !== 'number' || !Number.isInteger(o.level) || o.level < 1 || o.level > MAX_LEVEL) return false;
  if (!Array.isArray(o.moves) || o.moves.length < 1 || o.moves.length > 4) return false;
  if (!o.moves.every((m) => typeof m === 'string' && MOVES[m])) return false;
  const g = o.genes as Record<string, unknown> | undefined;
  if (!g || typeof g !== 'object') return false;
  for (const s of ['hp', 'atk', 'def', 'spd']) {
    const v = g[s];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 15) return false;
  }
  if (o.nick !== undefined && (typeof o.nick !== 'string' || o.nick.length > 12)) return false;
  return true;
}

/** moves a species could know by a level (any level-up move up to it): stops impossible move sets */
export function legalMoves(speciesId: string, level: number): Set<string> {
  const set = new Set<string>();
  // the whole evolution line counts, since evolving keeps old moves
  for (const id of evolutionLine(speciesId)) for (const [lv, m] of species(id).learn) if (lv <= level) set.add(m);
  return set;
}
