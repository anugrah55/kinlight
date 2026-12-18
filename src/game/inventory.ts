// Bag, team and Kin Log bookkeeping on the open save.
import { sv } from './game.ts';
import { healKin, type Kin } from '../../shared/creature.ts';

export function count(id: string): number {
  return sv().bag[id] ?? 0;
}

export function addItem(id: string, qty = 1): void {
  const b = sv().bag;
  b[id] = (b[id] ?? 0) + qty;
}

export function removeItem(id: string, qty = 1): boolean {
  const b = sv().bag;
  if ((b[id] ?? 0) < qty) return false;
  b[id] -= qty;
  if (b[id] <= 0) delete b[id];
  return true;
}

export function healParty(): void {
  for (const k of sv().party) healKin(k);
}

export function aName(name: string): string {
  return /^[AEIOU]/i.test(name) ? `an ${name}` : `a ${name}`;
}

export function markSeen(species: string): void {
  const s = sv();
  if (!s.seen.includes(species)) s.seen.push(species);
}

export function markCaught(species: string): void {
  markSeen(species);
  const s = sv();
  if (!s.caught.includes(species)) s.caught.push(species);
}

/** a new kin joins: the team if there is room, otherwise the Kin Box */
export function addKin(k: Kin): 'party' | 'box' {
  const s = sv();
  markCaught(k.species);
  if (s.party.length < 6) { s.party.push(k); return 'party'; }
  s.box.push(k);
  return 'box';
}

export function firstHealthy(): Kin | undefined {
  return sv().party.find((k) => k.hp > 0);
}
