// Kinlight's ten elemental types and how they match up.

export const TYPES = ['plain', 'ember', 'tide', 'bloom', 'volt', 'stone', 'gale', 'frost', 'shade', 'glow'] as const;
export type TypeId = (typeof TYPES)[number];

export const TYPE_NAMES: Record<TypeId, string> = {
  plain: 'Plain', ember: 'Ember', tide: 'Tide', bloom: 'Bloom', volt: 'Volt',
  stone: 'Stone', gale: 'Gale', frost: 'Frost', shade: 'Shade', glow: 'Glow',
};

// attacker -> defender multipliers that differ from 1
const CHART: Record<TypeId, Partial<Record<TypeId, number>>> = {
  plain: { stone: 0.5, shade: 0.5 },
  ember: { bloom: 2, frost: 2, tide: 0.5, stone: 0.5, ember: 0.5 },
  tide: { ember: 2, stone: 2, tide: 0.5, bloom: 0.5 },
  bloom: { tide: 2, stone: 2, ember: 0.5, bloom: 0.5, gale: 0.5 },
  volt: { tide: 2, gale: 2, volt: 0.5, bloom: 0.5, stone: 0 },
  stone: { ember: 2, volt: 2, frost: 2, gale: 0.5, bloom: 0.5 },
  gale: { bloom: 2, shade: 2, volt: 0.5, stone: 0.5, frost: 0.5 },
  frost: { bloom: 2, gale: 2, stone: 2, ember: 0.5, tide: 0.5, frost: 0.5 },
  shade: { glow: 2, plain: 2, shade: 0.5 },
  glow: { shade: 2, frost: 2, glow: 0.5, volt: 0.5 },
};

export function effectiveness(attack: TypeId, defender: readonly TypeId[]): number {
  let m = 1;
  for (const d of defender) m *= CHART[attack][d] ?? 1;
  return m;
}
