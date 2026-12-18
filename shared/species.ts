// Every kin species. Stats are HP / ATK / DEF / SPD; one attack stat covers every move.
import type { TypeId } from './types.ts';

export type Growth = 'fast' | 'mid' | 'slow';

export interface Species {
  id: string;
  name: string;
  types: TypeId[];
  base: { hp: number; atk: number; def: number; spd: number };
  growth: Growth;
  /** 1-255; higher is easier to befriend */
  catch: number;
  /** experience yield when defeated */
  xp: number;
  learn: [number, string][];
  evo?: { to: string; level: number };
  desc: string;
  legendary?: boolean;
}

const S = (id: string, name: string, types: TypeId[], hp: number, atk: number, def: number, spd: number, growth: Growth, catchRate: number, xp: number, learn: [number, string][], desc: string, extra: Partial<Species> = {}): Species =>
  ({ id, name, types, base: { hp, atk, def, spd }, growth, catch: catchRate, xp, learn, desc, ...extra });

const LIST: Species[] = [
  // ---- starters: Grandma Wren's three storm-shelterers
  S('embaa', 'Embaa', ['ember'], 48, 56, 42, 58, 'mid', 45, 62,
    [[1, 'bump'], [1, 'pout'], [4, 'cinderflick'], [8, 'quickdart'], [11, 'warmup'], [14, 'flamelash']],
    'A lamb whose wool smolders like banked coals. Hugging one on a cold night is a Saltmere tradition.',
    { evo: { to: 'kilnram', level: 16 } }),
  S('kilnram', 'Kilnram', ['ember'], 66, 78, 58, 74, 'mid', 45, 142,
    [[16, 'flamelash'], [19, 'headlong'], [23, 'smolder'], [27, 'blazecharge'], [31, 'kilnblast']],
    'Its curled horns glow red-hot when it charges. Bakers in Cinderfall borrow its heat.',
    { evo: { to: 'beaconram', level: 34 } }),
  S('beaconram', 'Beaconram', ['ember', 'glow'], 88, 106, 78, 92, 'mid', 45, 236,
    [[34, 'beaconflare'], [38, 'radiantpulse'], [43, 'wildrush'], [48, 'focus']],
    'When its horns blaze the light carries for miles. Old sailors called it the walking lighthouse.'),
  S('narlet', 'Narlet', ['tide'], 52, 50, 50, 52, 'mid', 45, 62,
    [[1, 'bump'], [1, 'pout'], [4, 'splashshot'], [8, 'bubbleveil'], [11, 'quickdart'], [14, 'waveslap']],
    'A narwhal calf that flops onto beaches to nap. Its little horn hums when a storm is coming.',
    { evo: { to: 'narwave', level: 16 } }),
  S('narwave', 'Narwave', ['tide'], 70, 70, 68, 68, 'mid', 45, 142,
    [[16, 'waveslap'], [19, 'tidalhorn'], [23, 'iciclejab'], [27, 'seamist'], [31, 'riptide']],
    'Surfs the bay at dawn. It points its horn at anything it finds interesting.',
    { evo: { to: 'narvalor', level: 34 } }),
  S('narvalor', 'Narvalor', ['tide', 'frost'], 94, 98, 94, 80, 'mid', 45, 236,
    [[34, 'whiteout'], [38, 'riptide'], [43, 'frostarmor'], [48, 'tidalhorn']],
    'Its spiral horn freezes sea spray into spears. Ships once followed it safely through fog.'),
  S('sproutbara', 'Sproutbara', ['bloom'], 58, 50, 56, 40, 'mid', 45, 62,
    [[1, 'bump'], [1, 'pout'], [4, 'leafflick'], [8, 'sapsip'], [11, 'brace'], [14, 'vinesnap']],
    'A calm capybara with a sprout on its head. Other kin gather around it to rest.',
    { evo: { to: 'bloombara', level: 16 } }),
  S('bloombara', 'Bloombara', ['bloom'], 78, 70, 78, 54, 'mid', 45, 142,
    [[16, 'vinesnap'], [19, 'sleepyspores'], [23, 'thornvolley'], [27, 'sunbathe'], [31, 'bloomburst']],
    'The flower on its head opens when it is happy, which is nearly always.',
    { evo: { to: 'grovebara', level: 34 } }),
  S('grovebara', 'Grovebara', ['bloom', 'stone'], 106, 94, 100, 62, 'mid', 45, 236,
    [[34, 'grovequake'], [38, 'rockslam'], [43, 'stonewall'], [48, 'bloomburst']],
    'A small grove grows on its back. Birds nest there and it does not mind at all.'),
  // ---- shore and meadow
  S('nibbit', 'Nibbit', ['plain'], 40, 46, 36, 56, 'fast', 255, 50,
    [[1, 'bump'], [3, 'pout'], [6, 'quickdart'], [9, 'chomp'], [13, 'sandkick']],
    'Twitchy and curious. It nibbles anything shiny, including keepers\' buttons.',
    { evo: { to: 'burrowbit', level: 15 } }),
  S('burrowbit', 'Burrowbit', ['plain', 'stone'], 66, 74, 64, 80, 'fast', 120, 138,
    [[15, 'sandkick'], [18, 'rockslam'], [22, 'headlong'], [27, 'focus'], [32, 'wildrush']],
    'Digs tunnels under whole villages. The holes are surprisingly tidy.'),
  S('puffling', 'Puffling', ['gale'], 42, 48, 38, 62, 'mid', 230, 54,
    [[1, 'bump'], [1, 'breezecut'], [5, 'pout'], [9, 'quickdart'], [13, 'tailbreeze'], [17, 'wingslice']],
    'A puffin chick that rides sea winds long before it can really fly. It tumbles a lot.',
    { evo: { to: 'stormpuff', level: 20 } }),
  S('stormpuff', 'Stormpuff', ['gale', 'volt'], 68, 82, 60, 98, 'mid', 90, 150,
    [[20, 'zap'], [23, 'skydive'], [27, 'staticsnap'], [32, 'cyclone'], [37, 'boltdive']],
    'Its feathers crackle before lightning. Fishers watch for it to know when to head home.'),
  S('crablet', 'Crablet', ['tide'], 44, 56, 62, 34, 'mid', 200, 56,
    [[1, 'bump'], [4, 'splashshot'], [7, 'brace'], [11, 'chomp'], [15, 'waveslap'], [19, 'pebbletoss']],
    'Wears a pebble on its back like a hat, and will trade hats with friends.',
    { evo: { to: 'cragclaw', level: 22 } }),
  S('cragclaw', 'Cragclaw', ['tide', 'stone'], 70, 94, 100, 44, 'mid', 90, 148,
    [[22, 'rockslam'], [26, 'stonewall'], [30, 'riptide'], [35, 'boulderdrop']],
    'Its claws are crusted with barnacles and can crack open a ship\'s hull.'),
  S('flicker', 'Flicker', ['glow'], 38, 42, 36, 68, 'mid', 200, 54,
    [[1, 'swipe'], [1, 'glimmer'], [5, 'dazzle'], [9, 'quickdart'], [13, 'prismbeam'], [17, 'lanternglow']],
    'A firefly kin. A swarm of them once guided a lost ship home, or so they say in Saltmere.',
    { evo: { to: 'lumoth', level: 20 } }),
  S('lumoth', 'Lumoth', ['glow', 'gale'], 66, 74, 60, 100, 'mid', 90, 150,
    [[20, 'wingslice'], [24, 'radiantpulse'], [28, 'tailbreeze'], [33, 'cyclone']],
    'Its wings scatter light like stained glass. It is drawn to lanterns.'),
  // ---- Whisperwood
  S('blossnail', 'Blossnail', ['bloom'], 66, 62, 88, 30, 'mid', 190, 120,
    [[1, 'bump'], [1, 'leafflick'], [5, 'brace'], [9, 'sapsip'], [13, 'sleepyspores'], [17, 'vinesnap'], [22, 'sunbathe'], [28, 'bloomburst']],
    'The flower on its shell blooms a new colour each spring. Very slow, very patient.'),
  S('mossling', 'Mossling', ['bloom'], 54, 60, 50, 44, 'mid', 190, 60,
    [[1, 'bump'], [1, 'leafflick'], [5, 'pout'], [9, 'chomp'], [13, 'vinesnap'], [18, 'blightdust']],
    'A bear cub covered in soft moss. It rolls in the dew every morning to stay green.',
    { evo: { to: 'mossbear', level: 24 } }),
  S('mossbear', 'Mossbear', ['bloom', 'plain'], 94, 98, 78, 48, 'mid', 75, 160,
    [[24, 'headlong'], [28, 'thornvolley'], [33, 'focus'], [38, 'wildrush']],
    'Sleeps all winter under a blanket of ferns. Waking one early is a very bad idea.'),
  S('possumbra', 'Possumbra', ['shade'], 58, 64, 50, 72, 'mid', 150, 128,
    [[1, 'swipe'], [1, 'shadownip'], [5, 'pout'], [9, 'quickdart'], [13, 'duskbite'], [18, 'nightlull'], [23, 'dreadgaze'], [29, 'phantomrush']],
    'Plays dead so well that other kin hold little funerals for it. Then it gets up and leaves.'),
  S('fawnlit', 'Fawnlit', ['glow'], 50, 54, 46, 64, 'mid', 90, 70,
    [[1, 'bump'], [1, 'glimmer'], [6, 'tailbreeze'], [10, 'prismbeam'], [15, 'lanternglow'], [21, 'leafflick'], [26, 'radiantpulse']],
    'Its antlers glow softly at dusk. Seeing one is said to mean you will find your way home.',
    { evo: { to: 'lumistag', level: 30 } }),
  S('lumistag', 'Lumistag', ['glow', 'bloom'], 86, 94, 80, 98, 'mid', 45, 210,
    [[30, 'bloomburst'], [34, 'radiantpulse'], [39, 'sunbathe'], [44, 'beaconray']],
    'The light in its antlers can be seen from the sea. It guards the old forest paths.'),
  // ---- Echo Cave
  S('cobblet', 'Cobblet', ['stone'], 50, 64, 72, 28, 'slow', 190, 64,
    [[1, 'bump'], [1, 'pebbletoss'], [5, 'brace'], [10, 'sandkick'], [15, 'rockslam'], [20, 'stonewall']],
    'A beetle with a shell of fitted stones. It adds a new stone every time it is brave.',
    { evo: { to: 'cobbleclad', level: 25 } }),
  S('cobbleclad', 'Cobbleclad', ['stone'], 82, 102, 112, 40, 'slow', 75, 165,
    [[25, 'quakestomp'], [30, 'headlong'], [36, 'boulderdrop']],
    'Its shell is a little castle. Smaller kin shelter under it in rockfalls.'),
  S('flitter', 'Flitter', ['shade'], 44, 52, 40, 74, 'mid', 190, 58,
    [[1, 'swipe'], [1, 'shadownip'], [5, 'pout'], [9, 'quickdart'], [14, 'duskbite'], [18, 'nightlull']],
    'A cave bat that hangs from stalactites in rows. It squeaks in rhythm with its friends.',
    { evo: { to: 'echowing', level: 22 } }),
  S('echowing', 'Echowing', ['shade', 'gale'], 74, 86, 66, 106, 'mid', 90, 152,
    [[22, 'wingslice'], [26, 'voiddrain'], [31, 'phantomrush'], [36, 'cyclone']],
    'It maps whole caves by echo. Lost keepers follow its calls back to daylight.'),
  S('lampcap', 'Lampcap', ['glow', 'bloom'], 66, 62, 74, 52, 'mid', 140, 125,
    [[1, 'bump'], [1, 'glimmer'], [6, 'sleepyspores'], [11, 'sapsip'], [16, 'prismbeam'], [22, 'lanternglow'], [28, 'bloomburst']],
    'A mushroom whose cap glows like a lantern. Miners plant them to light old tunnels.'),
  // ---- Cinderfall
  S('coalpup', 'Coalpup', ['ember'], 52, 62, 46, 64, 'mid', 190, 64,
    [[1, 'bump'], [1, 'cinderflick'], [6, 'pout'], [11, 'chomp'], [16, 'flamelash'], [21, 'smolder']],
    'A puppy with a coal-black coat that is always warm. It sleeps on hearths.',
    { evo: { to: 'furnhound', level: 26 } }),
  S('furnhound', 'Furnhound', ['ember'], 84, 102, 72, 96, 'mid', 75, 168,
    [[26, 'blazecharge'], [30, 'warmup'], [35, 'kilnblast'], [40, 'wildrush']],
    'Its breath is hot enough to work iron. Every forge in Cinderfall has one.'),
  S('slagnewt', 'Slagnewt', ['ember', 'stone'], 72, 86, 82, 58, 'mid', 120, 150,
    [[1, 'bump'], [1, 'cinderflick'], [8, 'pebbletoss'], [14, 'flamelash'], [20, 'rockslam'], [26, 'kilnblast'], [32, 'quakestomp']],
    'Swims through cooling lava. Its skin hardens into armour the moment it climbs out.'),
  // ---- Cliffside and Port Gale
  S('zippet', 'Zippet', ['volt'], 44, 54, 40, 78, 'fast', 190, 60,
    [[1, 'bump'], [1, 'zap'], [5, 'quickdart'], [10, 'chargeup'], [15, 'staticsnap'], [20, 'joltwave']],
    'A static-charged ferret. It darts between your feet just to watch your hair stand up.',
    { evo: { to: 'stormink', level: 24 } }),
  S('stormink', 'Stormink', ['volt'], 72, 92, 64, 112, 'fast', 75, 160,
    [[24, 'boltdive'], [28, 'swipe'], [33, 'focus'], [38, 'thunderhead']],
    'Moves so fast it leaves a crackle in the air. It loves windmills.'),
  S('jellizap', 'Jellizap', ['volt', 'tide'], 66, 80, 64, 90, 'mid', 120, 150,
    [[1, 'bump'], [1, 'zap'], [8, 'splashshot'], [14, 'joltwave'], [20, 'staticsnap'], [26, 'riptide'], [32, 'boltdive']],
    'Drifts into harbours on stormy nights and lights them up blue. Do not touch.'),
  // ---- Fogfen and Mistmoor
  S('frostbun', 'Frostbun', ['frost'], 62, 74, 60, 86, 'mid', 100, 140,
    [[1, 'bump'], [1, 'frostnip'], [8, 'quickdart'], [14, 'chillbreath'], [20, 'iciclejab'], [27, 'frostarmor'], [34, 'whiteout']],
    'A hare from the misty heights. Frost forms wherever it pauses to listen.'),
  S('wispling', 'Wispling', ['shade'], 40, 52, 44, 66, 'mid', 190, 60,
    [[1, 'swipe'], [1, 'shadownip'], [6, 'dazzle'], [11, 'nightlull'], [16, 'voiddrain'], [21, 'dreadgaze']],
    'A drifting wisp that tries to lead travellers off the path. It only wants company.',
    { evo: { to: 'wispire', level: 28 } }),
  S('wispire', 'Wispire', ['shade', 'glow'], 72, 96, 70, 102, 'mid', 75, 162,
    [[28, 'prismbeam'], [32, 'phantomrush'], [37, 'radiantpulse'], [42, 'umbralwave']],
    'Half shadow, half light. It burns bright on the darkest nights.'),
  S('shadelynx', 'Shadelynx', ['shade'], 76, 100, 70, 106, 'mid', 60, 175,
    [[1, 'swipe'], [1, 'shadownip'], [10, 'quickdart'], [18, 'duskbite'], [26, 'dreadgaze'], [33, 'phantomrush'], [40, 'umbralwave']],
    'Only its eyes can be seen in the fog. It follows keepers it likes for days.'),
  // ---- the two great kin
  S('tempestra', 'Tempestra', ['gale', 'shade'], 106, 112, 96, 110, 'slow', 8, 290,
    [[1, 'squallburst'], [1, 'stormhowl'], [30, 'gloomstorm'], [40, 'tempest'], [50, 'cyclone']],
    'The storm given a shape. It was never cruel; it was bound and made to rage.',
    { legendary: true }),
  S('lumora', 'Lumora', ['glow', 'tide'], 110, 108, 110, 100, 'slow', 5, 300,
    [[1, 'glimmer'], [1, 'splashshot'], [30, 'radiantpulse'], [40, 'riptide'], [50, 'beaconray']],
    'The guardian of the light. It appears only when the Great Lamp burns.',
    { legendary: true }),
];

export const SPECIES: Record<string, Species> = Object.fromEntries(LIST.map((s) => [s.id, s]));
export const SPECIES_ORDER: string[] = LIST.map((s) => s.id);

export function species(id: string): Species {
  const s = SPECIES[id];
  if (!s) throw new Error(`unknown species ${id}`);
  return s;
}
