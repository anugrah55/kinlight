// Saves live in localStorage: three slots per browser. A tab remembers which slot it opened (in
// sessionStorage) so two tabs on one Mac can be two different players while testing.
import type { Kin } from '../../shared/creature.ts';
import { validKin } from '../../shared/creature.ts';
import type { Look } from '../art/chars.ts';
import type { Dir } from '../engine/input.ts';
import { PRISMS } from '../../shared/items.ts';

export interface Options { textSpeed: number; music: number; sfx: number }

export interface SaveData {
  v: 1;
  /** stable id used to recognise this player online */
  id: string;
  name: string;
  look: Look;
  map: string;
  x: number;
  y: number;
  dir: Dir;
  /** where you wake up after every kin on the team faints */
  rest: { map: string; x: number; y: number };
  party: Kin[];
  box: Kin[];
  bag: Record<string, number>;
  money: number;
  flags: Record<string, boolean>;
  seen: string[];
  caught: string[];
  /** seconds played */
  playTime: number;
  /** steps left on a Smoke Bell */
  ward: number;
  options: Options;
  /** last online room joined */
  room?: string;
  created: number;
  saved: number;
}

export const SLOTS = 3;
const key = (slot: number) => `kinlight.save.${slot}`;

function randomId(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}

export function newSave(name: string, look: Look): SaveData {
  const now = Date.now();
  return {
    v: 1, id: randomId(), name, look,
    map: 'saltmere_cottage', x: 10, y: 3, dir: 'down',
    rest: { map: 'saltmere_cottage', x: 10, y: 3 },
    party: [], box: [], bag: {}, money: 1000, flags: {}, seen: [], caught: [],
    playTime: 0, ward: 0,
    options: { textSpeed: 1, music: 0.6, sfx: 0.8 },
    created: now, saved: now,
  };
}

export function loadSlot(slot: number): SaveData | null {
  try {
    const raw = localStorage.getItem(key(slot));
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    if (!d || d.v !== 1 || typeof d.name !== 'string' || !Array.isArray(d.party)) return null;
    // keep only kin that still make sense (guards against hand-edited or stale saves)
    d.party = d.party.filter((k) => validKin(k));
    d.box = (d.box || []).filter((k) => validKin(k));
    d.bag ||= {}; d.flags ||= {}; d.seen ||= []; d.caught ||= [];
    d.options = Object.assign({ textSpeed: 1, music: 0.6, sfx: 0.8 }, d.options);
    d.ward ||= 0;
    return d;
  } catch {
    return null;
  }
}

export function writeSlot(slot: number, d: SaveData): boolean {
  d.saved = Date.now();
  try {
    localStorage.setItem(key(slot), JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function deleteSlot(slot: number): void {
  localStorage.removeItem(key(slot));
}

export interface SlotSummary { slot: number; name: string; look: Look; playTime: number; prisms: number; caught: number; saved: number; place: string }

export function slotSummary(slot: number): SlotSummary | null {
  const d = loadSlot(slot);
  if (!d) return null;
  return {
    slot, name: d.name, look: d.look, playTime: d.playTime,
    prisms: PRISMS.filter((p) => (d.bag[p] ?? 0) > 0).length,
    caught: d.caught.length, saved: d.saved, place: d.map,
  };
}

export function pinnedSlot(): number | null {
  const v = sessionStorage.getItem('kinlight.slot');
  return v === null ? null : Number(v);
}

export function pinSlot(slot: number): void {
  sessionStorage.setItem('kinlight.slot', String(slot));
}

export function formatTime(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}
