// Every move in Kinlight. Moves cost stamina (SP) instead of having separate uses; each kin's SP
// refills at the start of every battle and regains 1 per turn, and every kin knows a free move.
import type { TypeId } from './types.ts';

export type Status = 'burn' | 'jolt' | 'sleep' | 'blight';
export type StatId = 'atk' | 'def' | 'spd';

export type Effect =
  | { kind: 'status'; status: Status; chance: number }
  | { kind: 'stats'; who: 'self' | 'foe'; changes: [StatId, number][]; chance: number }
  | { kind: 'heal'; frac: number }
  | { kind: 'drain'; frac: number }
  | { kind: 'recoil'; frac: number }
  | { kind: 'multi'; min: number; max: number }
  | { kind: 'crit' };

export interface Move {
  id: string;
  name: string;
  type: TypeId;
  power: number;
  /** 0-100; 0 means it never misses */
  acc: number;
  sp: number;
  prio?: number;
  target?: 'foe' | 'self' | 'allFoes';
  contact?: boolean;
  effects?: Effect[];
  desc: string;
}

const M = (id: string, name: string, type: TypeId, power: number, acc: number, sp: number, desc: string, extra: Partial<Move> = {}): Move =>
  ({ id, name, type, power, acc, sp, desc, ...extra });

const st = (status: Status, chance: number): Effect => ({ kind: 'status', status, chance });
const foe = (changes: [StatId, number][], chance = 1): Effect => ({ kind: 'stats', who: 'foe', changes, chance });
const self = (changes: [StatId, number][], chance = 1): Effect => ({ kind: 'stats', who: 'self', changes, chance });

const LIST: Move[] = [
  // plain
  M('bump', 'Bump', 'plain', 35, 100, 0, 'A firm, friendly shove.', { contact: true }),
  M('swipe', 'Swipe', 'plain', 40, 100, 0, 'A quick swipe with claws or paws.', { contact: true }),
  M('quickdart', 'Quick Dart', 'plain', 40, 100, 2, 'Darts in before the foe can act.', { prio: 1, contact: true }),
  M('chomp', 'Chomp', 'plain', 60, 100, 3, 'A big bite. May lower DEF.', { contact: true, effects: [foe([['def', -1]], 0.15)] }),
  M('headlong', 'Headlong', 'plain', 70, 90, 4, 'Charges head first.', { contact: true }),
  M('wildrush', 'Wild Rush', 'plain', 95, 90, 6, 'An all-out charge that also hurts the user.', { contact: true, effects: [{ kind: 'recoil', frac: 0.25 }] }),
  M('pout', 'Pout', 'plain', 0, 100, 1, 'Looks so sad the foe goes easy. Lowers ATK.', { effects: [foe([['atk', -1]])] }),
  M('brace', 'Brace', 'plain', 0, 0, 1, 'Plants its feet. Raises DEF.', { target: 'self', effects: [self([['def', 1]])] }),
  M('focus', 'Focus', 'plain', 0, 0, 3, 'Gathers itself. Sharply raises ATK.', { target: 'self', effects: [self([['atk', 2]])] }),
  M('catnap', 'Catnap', 'plain', 0, 0, 5, 'A short nap that restores half its HP.', { target: 'self', effects: [{ kind: 'heal', frac: 0.5 }] }),
  // ember
  M('cinderflick', 'Cinder Flick', 'ember', 40, 100, 1, 'Flicks hot cinders. May burn.', { effects: [st('burn', 0.1)] }),
  M('flamelash', 'Flame Lash', 'ember', 60, 100, 3, 'A whip of flame. May burn.', { contact: true, effects: [st('burn', 0.1)] }),
  M('blazecharge', 'Blaze Charge', 'ember', 80, 100, 5, 'Charges wrapped in fire. Hurts the user a little.', { contact: true, effects: [{ kind: 'recoil', frac: 0.2 }] }),
  M('kilnblast', 'Kiln Blast', 'ember', 90, 85, 6, 'Blasts furnace heat. May burn.', { effects: [st('burn', 0.2)] }),
  M('smolder', 'Smolder', 'ember', 0, 85, 2, 'A slow, creeping heat that burns the foe.', { effects: [st('burn', 1)] }),
  M('warmup', 'Warm Up', 'ember', 0, 0, 3, 'Stokes its inner fire. Raises ATK and SPD.', { target: 'self', effects: [self([['atk', 1], ['spd', 1]])] }),
  M('beaconflare', 'Beacon Flare', 'ember', 100, 95, 7, 'A blazing beam like a lighthouse lamp. May burn.', { effects: [st('burn', 0.3)] }),
  // tide
  M('splashshot', 'Splash Shot', 'tide', 40, 100, 1, 'Shoots a jet of water.'),
  M('waveslap', 'Wave Slap', 'tide', 60, 100, 3, 'Slaps with a curl of seawater.', { contact: true }),
  M('riptide', 'Riptide', 'tide', 90, 85, 6, 'A dragging current. May lower SPD.', { effects: [foe([['spd', -1]], 0.25)] }),
  M('bubbleveil', 'Bubble Veil', 'tide', 0, 0, 3, 'Wraps itself in bubbles. Sharply raises DEF.', { target: 'self', effects: [self([['def', 2]])] }),
  M('tidalhorn', 'Tidal Horn', 'tide', 85, 95, 5, 'Drives its horn in on a wave. Crits easily.', { contact: true, effects: [{ kind: 'crit' }] }),
  M('seamist', 'Sea Mist', 'tide', 0, 100, 2, 'Cold sea mist. Sharply lowers SPD.', { effects: [foe([['spd', -2]])] }),
  // bloom
  M('leafflick', 'Leaf Flick', 'bloom', 40, 100, 1, 'Flicks a sharp leaf.'),
  M('vinesnap', 'Vine Snap', 'bloom', 60, 100, 3, 'Snaps a vine like a whip.', { contact: true }),
  M('sapsip', 'Sap Sip', 'bloom', 50, 100, 3, 'Drinks the foe\'s energy. Heals by half the damage.', { effects: [{ kind: 'drain', frac: 0.5 }] }),
  M('thornvolley', 'Thorn Volley', 'bloom', 20, 95, 4, 'Fires 2 to 5 thorns.', { effects: [{ kind: 'multi', min: 2, max: 5 }] }),
  M('sleepyspores', 'Sleepy Spores', 'bloom', 0, 75, 3, 'A puff of spores that puts the foe to sleep.', { effects: [st('sleep', 1)] }),
  M('blightdust', 'Blight Dust', 'bloom', 0, 85, 2, 'Withering dust that blights the foe.', { effects: [st('blight', 1)] }),
  M('bloomburst', 'Bloom Burst', 'bloom', 90, 90, 6, 'A burst of petals and pollen.'),
  M('sunbathe', 'Sunbathe', 'bloom', 0, 0, 5, 'Soaks up light to restore half its HP.', { target: 'self', effects: [{ kind: 'heal', frac: 0.5 }] }),
  M('grovequake', 'Grove Quake', 'bloom', 100, 95, 7, 'Roots heave the ground. May lower SPD.', { effects: [foe([['spd', -1]], 0.2)] }),
  // volt
  M('zap', 'Zap', 'volt', 40, 100, 1, 'A small shock. May jolt.', { effects: [st('jolt', 0.1)] }),
  M('staticsnap', 'Static Snap', 'volt', 60, 100, 3, 'A crackling bite. May jolt.', { contact: true, effects: [st('jolt', 0.2)] }),
  M('boltdive', 'Bolt Dive', 'volt', 90, 85, 6, 'Dives in as a bolt of lightning. May jolt.', { contact: true, effects: [st('jolt', 0.3)] }),
  M('joltwave', 'Jolt Wave', 'volt', 0, 90, 2, 'A wave of static that jolts the foe.', { effects: [st('jolt', 1)] }),
  M('chargeup', 'Charge Up', 'volt', 0, 0, 2, 'Builds charge. Sharply raises SPD.', { target: 'self', effects: [self([['spd', 2]])] }),
  M('thunderhead', 'Thunderhead', 'volt', 110, 70, 8, 'Calls down a thundercloud. May jolt.', { effects: [st('jolt', 0.3)] }),
  // stone
  M('pebbletoss', 'Pebble Toss', 'stone', 40, 100, 1, 'Throws a handful of pebbles.'),
  M('sandkick', 'Sand Kick', 'stone', 30, 100, 1, 'Kicks sand. Often lowers SPD.', { effects: [foe([['spd', -1]], 0.5)] }),
  M('rockslam', 'Rock Slam', 'stone', 75, 90, 4, 'Slams with a stony body.', { contact: true }),
  M('quakestomp', 'Quake Stomp', 'stone', 90, 100, 6, 'Stomps so hard every foe is hit.', { target: 'allFoes' }),
  M('stonewall', 'Stone Wall', 'stone', 0, 0, 3, 'Hardens like rock. Sharply raises DEF.', { target: 'self', effects: [self([['def', 2]])] }),
  M('boulderdrop', 'Boulder Drop', 'stone', 100, 80, 7, 'Drops a boulder on the foe.'),
  // gale
  M('breezecut', 'Breeze Cut', 'gale', 40, 100, 1, 'A slicing puff of wind.'),
  M('wingslice', 'Wing Slice', 'gale', 60, 100, 3, 'Cuts with an edge of wing. Crits easily.', { contact: true, effects: [{ kind: 'crit' }] }),
  M('skydive', 'Sky Dive', 'gale', 80, 95, 5, 'Plunges from high above.', { contact: true }),
  M('cyclone', 'Cyclone', 'gale', 90, 85, 6, 'A spinning storm of wind.'),
  M('tailbreeze', 'Tail Breeze', 'gale', 0, 0, 2, 'Rides a tailwind. Sharply raises SPD.', { target: 'self', effects: [self([['spd', 2]])] }),
  M('whirl', 'Whirl', 'gale', 0, 100, 2, 'Spins the foe around. Sharply lowers DEF.', { effects: [foe([['def', -2]])] }),
  // frost
  M('frostnip', 'Frost Nip', 'frost', 40, 100, 1, 'A nip of cold. May lower SPD.', { effects: [foe([['spd', -1]], 0.15)] }),
  M('iciclejab', 'Icicle Jab', 'frost', 65, 100, 3, 'Jabs with an icicle.', { contact: true }),
  M('chillbreath', 'Chill Breath', 'frost', 0, 100, 2, 'An icy breath. Sharply lowers SPD.', { effects: [foe([['spd', -2]])] }),
  M('frostarmor', 'Frost Armor', 'frost', 0, 0, 3, 'Coats itself in rime. Sharply raises DEF.', { target: 'self', effects: [self([['def', 2]])] }),
  M('whiteout', 'Whiteout', 'frost', 95, 80, 7, 'A blinding blizzard that hits every foe.', { target: 'allFoes' }),
  // shade
  M('shadownip', 'Shadow Nip', 'shade', 40, 100, 1, 'Nips from the shadows.', { contact: true }),
  M('duskbite', 'Dusk Bite', 'shade', 60, 100, 3, 'A bite at dusk. May lower DEF.', { contact: true, effects: [foe([['def', -1]], 0.2)] }),
  M('nightlull', 'Night Lull', 'shade', 0, 70, 3, 'A dark lullaby that puts the foe to sleep.', { effects: [st('sleep', 1)] }),
  M('dreadgaze', 'Dread Gaze', 'shade', 0, 90, 3, 'A chilling stare. Lowers ATK and DEF.', { effects: [foe([['atk', -1], ['def', -1]])] }),
  M('voiddrain', 'Void Drain', 'shade', 60, 100, 4, 'Draws out energy. Heals by half the damage.', { effects: [{ kind: 'drain', frac: 0.5 }] }),
  M('phantomrush', 'Phantom Rush', 'shade', 90, 90, 6, 'Rushes in from nowhere.', { contact: true }),
  M('umbralwave', 'Umbral Wave', 'shade', 85, 100, 6, 'A wave of darkness that hits every foe.', { target: 'allFoes' }),
  // glow
  M('glimmer', 'Glimmer', 'glow', 40, 100, 1, 'A small burst of light.'),
  M('prismbeam', 'Prism Beam', 'glow', 65, 100, 3, 'A beam split through a prism. May lower ATK.', { effects: [foe([['atk', -1]], 0.1)] }),
  M('dazzle', 'Dazzle', 'glow', 0, 90, 2, 'A flash of light. Lowers ATK and SPD.', { effects: [foe([['atk', -1], ['spd', -1]])] }),
  M('lanternglow', 'Lantern Glow', 'glow', 0, 0, 5, 'A warm glow that restores half its HP.', { target: 'self', effects: [{ kind: 'heal', frac: 0.5 }] }),
  M('radiantpulse', 'Radiant Pulse', 'glow', 90, 90, 6, 'A pulse of pure light.'),
  M('beaconray', 'Beacon Ray', 'glow', 110, 90, 8, 'The light of the Great Lamp itself.'),
  // storm moves used by squall bosses and Tempestra
  M('squallburst', 'Squall Burst', 'gale', 75, 100, 4, 'A burst of storm wind that hits every foe.', { target: 'allFoes' }),
  M('stormhowl', 'Storm Howl', 'gale', 0, 0, 3, 'Howls with the storm. Raises ATK and SPD.', { target: 'self', effects: [self([['atk', 1], ['spd', 1]])] }),
  M('tempest', 'Tempest', 'gale', 100, 90, 7, 'The full fury of the storm, on every foe.', { target: 'allFoes' }),
  M('gloomstorm', 'Gloom Storm', 'shade', 90, 95, 6, 'Black rain that hits every foe. May lower ATK.', { target: 'allFoes', effects: [foe([['atk', -1]], 0.2)] }),
];

export const MOVES: Record<string, Move> = Object.fromEntries(LIST.map((m) => [m.id, m]));

export function move(id: string): Move {
  const m = MOVES[id];
  if (!m) throw new Error(`unknown move ${id}`);
  return m;
}
