// Every map in the game, by id.
import type { MapDef } from './types.ts';
import { southMaps } from './south.ts';

export const MAPS: Record<string, MapDef> = {};
for (const m of southMaps()) MAPS[m.id] = m;

export function getMap(id: string): MapDef {
  const m = MAPS[id];
  if (!m) throw new Error(`unknown map: ${id}`);
  return m;
}
