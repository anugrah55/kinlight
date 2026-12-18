// Interior templates. Each building's interior is generated from a template with its exit baked in,
// so Waystations and houses look alike everywhere but always lead back out the right door.
import type { MapDef, NpcDef } from './types.ts';
import type { Dir } from '../engine/input.ts';

export interface Exit { map: string; x: number; y: number; dir?: Dir }

function exitWarp(x: number, y: number, to: Exit) {
  return { x, y, to: to.map, tx: to.x, ty: to.y, dir: to.dir ?? ('down' as Dir) };
}

export function waystation(id: string, name: string, exit: Exit, extraNpcs: NpcDef[] = []): MapDef {
  const rows = [
    '#############',
    '#W###W#W###W#',
    '_q____X____q_',
    'CCCC_____CCCC',
    '_____________',
    '_j_________j_',
    '____rrrrr____',
    '____rrrrr____',
    '______m______',
  ];
  return {
    id, name: `${name} Waystation`, rows, music: 'waystation', kind: 'indoor', battleBg: 'indoor',
    warps: [exitWarp(6, 8, exit)],
    rest: { x: 2, y: 4 },
    npcs: [
      { id: `${id}_keeper`, x: 2, y: 2, look: 'keeper', dir: 'down', script: 'heal', name: 'Waystation Keeper' },
      { id: `${id}_clerk`, x: 10, y: 2, look: 'scholar', dir: 'down', script: 'shop', name: 'Clerk' },
      ...extraNpcs,
    ],
    signs: [{ x: 6, y: 2, text: '__kinbox__' }],
  };
}

export function house(id: string, name: string, exit: Exit, npcs: NpcDef[] = [], variant = 0): MapDef {
  const rows = variant % 2 === 0
    ? ['##########', '##W####W##', 'HH_E__q__Z', '__________', '__jnnnj___', '__________', '__________', '_____m____']
    : ['##########', '#W##WW##W#', 'q_H___HE_q', '__________', '___jnj____', '__________', 'rrr_______', 'rrr__m____'];
  return { id, name, rows, music: 'home', kind: 'indoor', battleBg: 'indoor', warps: [exitWarp(5, 7, exit)], npcs };
}

export function cottage(id: string, exit: Exit, npcs: NpcDef[]): MapDef {
  const rows = [
    '############',
    '##W###W##W##',
    'HH_E___q_Z_Z',
    '____________',
    '____A_______',
    '___j_j______',
    '____________',
    '__rrrr______',
    '_____m______',
  ];
  return {
    id, name: "Wren's Cottage", rows, music: 'home', kind: 'indoor', battleBg: 'indoor',
    warps: [exitWarp(5, 8, exit)], npcs, rest: { x: 10, y: 3 },
    triggers: [{ x: 0, y: 7, w: 12, h: 1, script: 'notYet', show: '!starter' }],
  };
}

export function greenhouse(id: string, exit: Exit, npcs: NpcDef[]): MapDef {
  const rows = [
    '#############',
    '#W#W#W#W#W#W#',
    'FQQQFFFFFQQQF',
    'FFFFFFFFFFFFF',
    'FQQFQQFQQFQQF',
    'FFFFFFFFFFFFF',
    'FQQQFFFFFQQQF',
    'FFFFFFFFFFFFF',
    'FQQFFFFFFFQQF',
    'FFFFFFFFFFFFF',
    'FFFFFFFFFFFFF',
    'FFFFFFmFFFFFF',
  ];
  return { id, name: "Fern's Greenhouse", rows, music: 'warden', kind: 'indoor', battleBg: 'indoor', warps: [exitWarp(6, 11, exit)], npcs };
}
