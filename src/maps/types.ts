// The shape of a map definition. Maps are a grid of legend characters plus placed things.
import type { Dir } from '../engine/input.ts';
import type { BuildingKind } from '../art/buildings.ts';
import type { Look } from '../art/chars.ts';

export interface Encounter { species: string; min: number; max: number; weight: number }

export interface BuildingDef {
  kind: BuildingKind;
  x: number; y: number; w: number; h: number;
  roof?: string;
  variant?: number;
  /** flag that makes it glow (the relit lighthouse) */
  litFlag?: string;
  lit?: boolean;
  /** where its door leads */
  to?: { map: string; x: number; y: number; dir?: Dir };
  /** shown when the door is locked */
  locked?: string;
  /** flag required to enter (otherwise `locked` is shown) */
  needs?: string;
}

export interface WarpDef { x: number; y: number; to: string; tx: number; ty: number; dir?: Dir }

export interface TrainerDef {
  name: string;
  team: [string, number][];
  sight?: number;
  intro: string;
  lose: string;
  after: string;
  prize: number;
  flag: string;
  ai?: 'basic' | 'smart';
  music?: string;
  /** warden / rival battles use a fancier entrance */
  boss?: boolean;
}

export interface NpcDef {
  id: string;
  x: number; y: number;
  look: string | Look;
  dir?: Dir;
  move?: 'still' | 'wander' | 'look';
  talk?: string | string[];
  script?: string;
  trainer?: TrainerDef;
  /** flag condition to be present: 'flag' or '!flag', several joined with '&' */
  show?: string;
  name?: string;
}

export interface SignDef { x: number; y: number; text: string }
export interface ItemDef { x: number; y: number; item: string; qty?: number; flag: string; hidden?: boolean }
export interface TriggerDef { x: number; y: number; w?: number; h?: number; script: string; show?: string }
export interface Connection { map: string; offset: number }

export type BattleBg = 'meadow' | 'beach' | 'forest' | 'cave' | 'volcano' | 'marsh' | 'indoor' | 'lighthouse' | 'cliff' | 'storm';

export interface MapDef {
  id: string;
  name: string;
  rows: string[];
  music: string;
  kind: 'town' | 'route' | 'indoor' | 'cave';
  battleBg: BattleBg;
  encounters?: { grass?: Encounter[]; cave?: Encounter[]; marsh?: Encounter[] };
  /** chance of an encounter per step in grass (cave/marsh use their own lower default) */
  encounterRate?: number;
  buildings?: BuildingDef[];
  warps?: WarpDef[];
  connections?: Partial<Record<Dir, Connection>>;
  npcs?: NpcDef[];
  signs?: SignDef[];
  items?: ItemDef[];
  triggers?: TriggerDef[];
  onEnter?: string;
  dark?: boolean;
  /** a rest point: blacking out returns here (Waystations, home) */
  rest?: { x: number; y: number };
}
