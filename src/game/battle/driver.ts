// A battle driver hides where a battle runs: here in the page against the computer, or on the server
// against the other player. The battle screen only submits actions and plays back events.
import { createBattle, submit, type BattleState, type BattleEvent, type Action, type Trainer, type BattleKind } from '../../../shared/battle.ts';
import { randomSeed } from '../../../shared/rng.ts';

export interface BattleDriver {
  readonly local: boolean;
  /** the battle as this player is allowed to see it */
  readonly state: BattleState;
  readonly initial: BattleEvent[];
  act(a: Action): void;
  /** the next batch of events (a finished turn, or a replacement) */
  next(): Promise<BattleEvent[]>;
}

export class LocalDriver implements BattleDriver {
  readonly local = true;
  readonly state: BattleState;
  readonly initial: BattleEvent[];
  private queue: BattleEvent[] = [];
  private readonly side: number;
  private readonly slot: number;

  constructor(kind: BattleKind, sides: Trainer[][], side = 0, slot = 0) {
    const b = createBattle(kind, sides, randomSeed());
    this.state = b.state;
    this.initial = b.events;
    this.side = side;
    this.slot = slot;
  }

  act(a: Action): void {
    this.queue.push(...submit(this.state, { side: this.side, slot: this.slot }, a));
  }

  next(): Promise<BattleEvent[]> {
    const q = this.queue;
    this.queue = [];
    return Promise.resolve(q);
  }
}
