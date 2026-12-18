// Small seeded random number generator (mulberry32). Its whole state is one 32-bit number,
// so a battle can be saved mid-fight (the server stores it between turns) and replayed exactly.

export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** float in [0, 1) */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** integer in [lo, hi] inclusive */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  /** true with probability p */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)];
  }

  /** weighted pick: items carry a `weight` */
  weighted<T extends { weight: number }>(list: readonly T[]): T {
    let total = 0;
    for (const it of list) total += it.weight;
    let r = this.next() * total;
    for (const it of list) {
      r -= it.weight;
      if (r < 0) return it;
    }
    return list[list.length - 1];
  }
}

export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}

/** deterministic hash of integers, for per-tile decoration variety */
export function hash2(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
