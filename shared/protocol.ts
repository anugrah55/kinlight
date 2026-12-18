// Messages between a player's page and their room on the server. Both sides import these types.
// A room holds two keepers. The server relays where each keeper is, runs battles between them with the
// shared battle engine (so neither page can cheat the dice), and swaps kin in trades.
import type { BattleEvent, BattleState, Action } from './battle.ts';
import type { Kin } from './creature.ts';

export const PROTOCOL = 1;
export const ROOM_SIZE = 2;
/** room codes avoid letters and digits that are easy to mix up (0/O, 1/I/L, 5/S, 2/Z, 8/B) */
export const CODE_CHARS = 'ACDEFGHJKMNPQRTUVWXY3467';
export const CODE_LEN = 6;

export type Facing = 'up' | 'down' | 'left' | 'right';

export interface LookData {
  style: string;
  hair: string;
  skin: string;
  shirt: string;
  pants: string;
}

export interface PlayerInfo {
  id: string;
  name: string;
  look: LookData;
  map: string;
  x: number;
  y: number;
  dir: Facing;
  /** species of the first kin in the team, shown in the room list */
  lead?: string;
  /** Lens Prisms collected, shown in the room list */
  prisms?: number;
}

export type InviteKind = 'battle' | 'trade' | 'squall';

export type ClientMsg =
  | { t: 'hello'; v: number; id: string; name: string; look: LookData; map: string; x: number; y: number; dir: Facing; lead?: string; prisms?: number }
  | { t: 'move'; map: string; x: number; y: number; dir: Facing }
  | { t: 'emote'; e: string }
  | { t: 'chat'; text: string }
  | { t: 'invite'; kind: InviteKind; to: string; party?: Kin[] }
  | { t: 'answer'; kind: InviteKind; to: string; yes: boolean; busy?: boolean; party?: Kin[] }
  | { t: 'cancel' }
  | { t: 'act'; action: Action }
  | { t: 'resume'; turn: number }
  | { t: 'forfeit' }
  | { t: 'offer'; kin: Kin | null }
  | { t: 'confirm'; yes: boolean }
  | { t: 'leaveTrade' };

export interface TradeView {
  /** uid of the kin this player put up */
  mine: string | null;
  /** the other keeper's kin, in full, so its stats and moves can be shown */
  theirs: Kin | null;
  myOk: boolean;
  theirOk: boolean;
}

export type ServerMsg =
  | { t: 'welcome'; you: string; players: PlayerInfo[] }
  | { t: 'full' }
  | { t: 'joined'; p: PlayerInfo }
  | { t: 'left'; id: string }
  | { t: 'moved'; id: string; map: string; x: number; y: number; dir: Facing }
  | { t: 'emote'; id: string; e: string }
  | { t: 'chat'; id: string; text: string }
  | { t: 'invited'; kind: InviteKind; from: string; name: string }
  | { t: 'answered'; kind: InviteKind; from: string; yes: boolean; busy?: boolean }
  | { t: 'cancelled'; from: string }
  | { t: 'battle'; id: string; kind: 'pvp' | 'raid'; side: number; slot: number; turn: number; foe: string; foeLook?: LookData; boss?: string; view: BattleState; events: BattleEvent[] }
  | { t: 'turn'; id: string; turn: number; view: BattleState; events: BattleEvent[] }
  | { t: 'battleOver'; id: string; reason: 'done' | 'forfeit' | 'gone'; winner: number | null }
  | { t: 'trade'; with: string; name: string; view: TradeView }
  | { t: 'traded'; got: Kin; gave: string }
  | { t: 'tradeClosed'; reason: string }
  | { t: 'error'; msg: string };

export function randomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}

export function validCode(s: string): boolean {
  return s.length === CODE_LEN && [...s].every((c) => CODE_CHARS.includes(c));
}

/** what a squall battle rewards each keeper with */
export const SQUALL_PRIZE = 800;
