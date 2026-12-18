// Items. Lanterns befriend wild kin: the kin is drawn into the lantern's light while a ring fills.

export type ItemKind = 'lantern' | 'heal' | 'cure' | 'revive' | 'key' | 'ward';

export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  price: number;
  desc: string;
  /** lanterns: catch bonus; heals: HP restored (9999 = full); revive: fraction restored */
  power?: number;
}

const LIST: Item[] = [
  { id: 'lantern', name: 'Lantern', kind: 'lantern', price: 200, power: 1, desc: 'A keeper\'s lantern. Its light can befriend a weakened wild kin.' },
  { id: 'brightlantern', name: 'Bright Lantern', kind: 'lantern', price: 600, power: 1.5, desc: 'A brighter lantern that befriends kin more easily.' },
  { id: 'starlantern', name: 'Star Lantern', kind: 'lantern', price: 1200, power: 2.5, desc: 'Burns like a little star. Very hard for a kin to resist.' },
  { id: 'tonic', name: 'Tonic', kind: 'heal', price: 150, power: 25, desc: 'Restores 25 HP to one kin.' },
  { id: 'heartytonic', name: 'Hearty Tonic', kind: 'heal', price: 450, power: 70, desc: 'Restores 70 HP to one kin.' },
  { id: 'grandtonic', name: 'Grand Tonic', kind: 'heal', price: 1200, power: 9999, desc: 'Fully restores one kin\'s HP.' },
  { id: 'remedy', name: 'Remedy Herb', kind: 'cure', price: 200, desc: 'Cures burn, jolt, sleep and blight.' },
  { id: 'rekindle', name: 'Rekindle', kind: 'revive', price: 1500, power: 0.5, desc: 'Revives a fainted kin with half its HP.' },
  { id: 'smokebell', name: 'Smoke Bell', kind: 'ward', price: 350, power: 120, desc: 'Its sweet smoke keeps weak wild kin away for a while.' },
  { id: 'prism_green', name: 'Verdant Prism', kind: 'key', price: 0, desc: 'A green shard of the Great Lamp\'s lens, from Warden Fern.' },
  { id: 'prism_red', name: 'Ember Prism', kind: 'key', price: 0, desc: 'A red shard of the Great Lamp\'s lens, from Warden Brann.' },
  { id: 'prism_gold', name: 'Gale Prism', kind: 'key', price: 0, desc: 'A golden shard of the Great Lamp\'s lens, from Warden Skye.' },
  { id: 'prism_violet', name: 'Dusk Prism', kind: 'key', price: 0, desc: 'A violet shard of the Great Lamp\'s lens, from Warden Morrow.' },
  { id: 'lampkey', name: 'Lamp Key', kind: 'key', price: 0, desc: 'Grandma Wren\'s key to the lighthouse lamp room.' },
];

export const ITEMS: Record<string, Item> = Object.fromEntries(LIST.map((i) => [i.id, i]));
export const ITEM_ORDER: string[] = LIST.map((i) => i.id);

export function item(id: string): Item {
  const i = ITEMS[id];
  if (!i) throw new Error(`unknown item ${id}`);
  return i;
}

export const PRISMS = ['prism_green', 'prism_red', 'prism_gold', 'prism_violet'];
