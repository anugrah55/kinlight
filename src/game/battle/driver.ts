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

/** a battle that runs on the server; this page sends its choices and plays back each finished turn */
export class RemoteDriver implements BattleDriver {
  readonly local = false;
  readonly id: string;
  readonly initial: BattleEvent[];
  turn: number;
  private view: BattleState;
  private waiting: ((ev: BattleEvent[]) => void) | null = null;
  private queued: { view: BattleState; events: BattleEvent[] }[] = [];
  private readonly sendAct: (a: Action) => void;

  constructor(id: string, view: BattleState, events: BattleEvent[], turn: number, sendAct: (a: Action) => void) {
    this.id = id;
    this.view = view;
    this.initial = events;
    this.turn = turn;
    this.sendAct = sendAct;
  }

  get state(): BattleState {
    return this.view;
  }

  act(a: Action): void {
    this.sendAct(a);
  }

  /** a finished turn arrived from the server */
  push(turn: number, view: BattleState, events: BattleEvent[]): void {
    if (turn <= this.turn) return;
    this.turn = turn;
    if (this.waiting) { const w = this.waiting; this.waiting = null; this.view = view; w(events); }
    else this.queued.push({ view, events });
  }

  next(): Promise<BattleEvent[]> {
    const q = this.queued.shift();
    if (q) { this.view = q.view; return Promise.resolve(q.events); }
    return new Promise((r) => { this.waiting = r; });
  }
}
