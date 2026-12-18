// Saltmere, the Dunegrass Path and Willowby: the south of the island where the journey starts.
import { MapBuilder } from './builder.ts';
import type { MapDef } from './types.ts';
import { waystation, house, cottage, greenhouse } from './interiors.ts';

// ------------------------------------------------------------------ Saltmere
function saltmere(): MapDef {
  const m = new MapBuilder(30, 24, '.');
  m.border('T', 1, [{ side: 'n', from: 13, to: 14 }, { side: 's', from: 0, to: 29 }, { side: 'w', from: 19, to: 23 }, { side: 'e', from: 19, to: 23 }]);
  m.fill(1, 1, 2, 1, 'T').fill(27, 1, 2, 1, 'T').set(1, 2, 'b').set(28, 2, 'b');
  m.path([[13, 0], [13, 8]], 2);
  m.path([[2, 9], [27, 9]], 1);
  m.path([[6, 8], [6, 9]], 1).path([[21, 8], [21, 9]], 1).path([[26, 7], [26, 9]], 1);
  m.path([[18, 9], [18, 18]], 2);
  m.path([[4, 17], [19, 17]], 1);
  m.path([[6, 16], [6, 17]], 1).path([[13, 16], [13, 17]], 1);
  m.fill(1, 18, 16, 1, 'f').fill(20, 18, 9, 1, 'f');
  m.fill(0, 19, 30, 2, 's');
  m.fill(0, 21, 30, 3, '~');
  m.blob(4, 20.5, 3, 1.2, '~', 3, 's');
  m.fill(22, 19, 2, 5, 'p');
  m.set(21, 23, 'p').set(24, 23, 'p').set(21, 22, 'K').set(24, 21, 'k');
  m.set(9, 10, 'l').set(16, 10, 'l').set(24, 10, 'l');
  m.set(12, 8, 'S');
  m.scatter(':', 14, 1, 2, 28, 16, 11);
  m.scatter('b', 3, 15, 11, 12, 5, 12);
  m.set(2, 19, 'O').set(27, 20, 'O');
  return {
    id: 'saltmere', name: 'Saltmere', rows: m.rows(), music: 'saltmere', kind: 'town', battleBg: 'beach',
    connections: { up: { map: 'route1', offset: -4 } },
    buildings: [
      { kind: 'waystation', x: 3, y: 4, w: 7, h: 4, to: { map: 'saltmere_way', x: 6, y: 8, dir: 'up' } },
      { kind: 'cottage', x: 19, y: 4, w: 5, h: 4, roof: 'blue', to: { map: 'saltmere_cottage', x: 5, y: 8, dir: 'up' } },
      { kind: 'lighthouse', x: 25, y: 4, w: 3, h: 3, litFlag: 'lamp_lit', needs: 'lampkey', locked: 'The lighthouse door is locked tight. Grandma Wren keeps the key.', to: { map: 'lighthouse_1', x: 6, y: 10, dir: 'up' } },
      { kind: 'house', x: 4, y: 13, w: 5, h: 4, roof: 'red', to: { map: 'saltmere_house1', x: 5, y: 7, dir: 'up' } },
      { kind: 'house', x: 11, y: 13, w: 5, h: 4, roof: 'green', variant: 1, to: { map: 'saltmere_house2', x: 5, y: 7, dir: 'up' } },
    ],
    signs: [{ x: 12, y: 8, text: 'SALTMERE\nWhere the lamp watches over the sea.' }],
    triggers: [
      { x: 13, y: 1, w: 2, h: 1, script: 'marlo1', show: 'starter&!marlo1' },
    ],
    npcs: [
      { id: 'salt_fisher', x: 23, y: 21, look: 'fisher', dir: 'down', talk: ["Not one ship since the storm. Without the lamp, nobody risks the Saltmere rocks after dark.", 'The fish are biting, though. Small mercies.'] },
      { id: 'salt_girl', x: 10, y: 11, look: 'girl', move: 'wander', talk: 'Grandma Wren lit that lamp every single night. Now the whole coast is dark.' },
      { id: 'salt_elder', x: 15, y: 18, look: 'elder', dir: 'down', talk: ["When I was young, the Wardens kept this island safe.", 'If anyone can put the light back, it is them.'] },
      { id: 'salt_kid', x: 9, y: 19, look: 'kid', move: 'wander', talk: 'I found a Crablet wearing a pebble for a hat! It would not trade hats with me.' },
      {
        id: 'marlo1', x: 17, y: 3, look: 'marlo', dir: 'left', name: 'Marlo', show: 'starter&!marlo1', script: 'marlo1',
        trainer: { name: 'Marlo', team: [['nibbit', 5]], intro: '', lose: 'Rats! Okay, okay. You got lucky.', after: '', prize: 120, flag: 'marlo1', ai: 'basic', boss: true },
      },
    ],
  };
}

// ------------------------------------------------------------------ Dunegrass Path
function route1(): MapDef {
  const m = new MapBuilder(20, 40, '.');
  m.border('T', 1, [{ side: 'n', from: 9, to: 10 }, { side: 's', from: 9, to: 10 }]);
  m.fill(1, 1, 2, 38, 'T').fill(18, 1, 1, 38, 'T');
  // dunes on the east side
  m.fill(13, 22, 5, 16, 's').fill(14, 30, 4, 4, 's');
  m.scatter('O', 3, 13, 22, 5, 16, 41, 's');
  m.path([[9, 39], [9, 31], [5, 31], [5, 21], [12, 21], [12, 11], [9, 11], [9, 0]], 2);
  m.blob(7, 35.5, 2.6, 2.2, ',', 1, '.');
  m.blob(13, 34, 2, 2.6, ',', 2, 's');
  m.blob(8.5, 26, 2.4, 3.4, ',', 3, '.');
  m.blob(15, 16, 2.4, 3.6, ',', 4, '.');
  m.blob(6, 14, 2.4, 2.4, ',', 5, '.');
  m.blob(6.5, 6, 3, 2.4, ',', 6, '.');
  m.blob(14.5, 5, 2.2, 2.2, '~', 7, '.');
  // ledges: a quick hop back south
  m.fill(3, 19, 2, 1, 'L').fill(7, 19, 4, 1, 'L').fill(14, 19, 4, 1, 'L');
  m.fill(3, 9, 6, 1, 'L');
  m.scatter(':', 10, 3, 2, 14, 36, 8);
  m.scatter('b', 4, 3, 2, 14, 36, 9);
  m.set(11, 38, 'S');
  return {
    id: 'route1', name: 'Dunegrass Path', rows: m.rows(), music: 'route', kind: 'route', battleBg: 'meadow',
    connections: { down: { map: 'saltmere', offset: 4 }, up: { map: 'willowby', offset: 4 } },
    encounters: {
      grass: [
        { species: 'nibbit', min: 2, max: 4, weight: 40 },
        { species: 'puffling', min: 2, max: 4, weight: 28 },
        { species: 'crablet', min: 3, max: 4, weight: 16 },
        { species: 'flicker', min: 3, max: 5, weight: 12 },
        { species: 'possumbra', min: 4, max: 5, weight: 4 },
      ],
    },
    signs: [{ x: 11, y: 38, text: 'DUNEGRASS PATH\nNorth: Willowby    South: Saltmere' }],
    items: [
      { x: 15, y: 36, item: 'lantern', qty: 2, flag: 'r1_lantern' },
      { x: 4, y: 12, item: 'tonic', flag: 'r1_tonic' },
      { x: 16, y: 3, item: 'remedy', flag: 'r1_remedy', hidden: true },
    ],
    npcs: [
      { id: 'r1_oldman', x: 12, y: 33, look: 'elder', dir: 'left', talk: ["Willowby is up that way. Keep to the path if you don't fancy wild kin leaping out of the grass at you!", 'Then again, that is how you meet them.'] },
      {
        id: 'r1_ida', x: 7, y: 29, look: 'girl', dir: 'right',
        trainer: { name: 'Beachcomber Ida', team: [['crablet', 4], ['nibbit', 3]], sight: 3, intro: 'The storm washed up all sorts of treasures. And kin! Battle me!', lose: 'My kin need a nap in the sand.', after: 'Look for shiny things in the dunes. Sometimes they turn out to be kin.', prize: 60, flag: 'tr_r1_ida' },
      },
      {
        id: 'r1_tom', x: 14, y: 21, look: 'kid', dir: 'left',
        trainer: { name: 'Kite Flyer Tom', team: [['puffling', 5]], sight: 4, intro: 'The storm stole my kite! My Puffling and I are in a bad mood. Battle!', lose: 'Blown away...', after: 'Gale kin hate getting zapped by Volt kin. Remember that one.', prize: 70, flag: 'tr_r1_tom' },
      },
      { id: 'r1_hiker', x: 7, y: 16, look: 'hiker', move: 'wander', talk: 'Kin grow stronger from battles. When they are ready, some of them even change shape!' },
      {
        id: 'r1_noor', x: 10, y: 7, look: 'woman', dir: 'down',
        trainer: { name: 'Shell Collector Noor', team: [['crablet', 5], ['flicker', 5]], sight: 3, intro: 'Have you seen a spiral shell this big? No? Then let us battle instead!', lose: 'Not my best showing.', after: "Willowby's just ahead. Warden Fern's greenhouse has the finest flowers on the island.", prize: 80, flag: 'tr_r1_noor' },
      },
    ],
  };
}

// ------------------------------------------------------------------ Willowby
function willowby(): MapDef {
  const m = new MapBuilder(28, 24, '.');
  m.border('T', 1, [{ side: 's', from: 13, to: 14 }, { side: 'n', from: 13, to: 14 }]);
  m.fill(1, 1, 3, 1, 'T').fill(24, 1, 3, 1, 'T').fill(1, 22, 2, 1, 'T').fill(25, 22, 2, 1, 'T');
  m.path([[13, 0], [13, 23]], 2);
  m.path([[3, 9], [24, 9]], 1);
  m.path([[6, 8], [6, 9]], 1).path([[21, 8], [21, 9]], 1);
  m.path([[5, 17], [5, 18], [13, 18]], 1).path([[15, 18], [21, 18]], 1).path([[21, 17], [21, 18]], 1);
  // the willow pond with a little bridge
  m.blob(8, 13, 3.6, 2.2, '~', 21, '.');
  m.blob(20, 12.5, 3.2, 2, '~', 22, '.');
  m.scatter('T', 5, 2, 11, 6, 5, 23);
  m.scatter('T', 4, 22, 11, 5, 5, 24);
  m.scatter(':', 16, 2, 2, 24, 20, 25);
  m.set(15, 21, 'S').set(10, 10, 'l').set(17, 10, 'l').set(17, 21, 'l');
  m.set(12, 0, 'T').set(15, 0, 'T');
  return {
    id: 'willowby', name: 'Willowby', rows: m.rows(), music: 'town', kind: 'town', battleBg: 'meadow',
    connections: { down: { map: 'route1', offset: -4 } },
    buildings: [
      { kind: 'waystation', x: 3, y: 4, w: 7, h: 4, to: { map: 'willowby_way', x: 6, y: 8, dir: 'up' } },
      { kind: 'greenhouse', x: 18, y: 3, w: 7, h: 5, to: { map: 'willowby_green', x: 6, y: 11, dir: 'up' } },
      { kind: 'house', x: 3, y: 13, w: 5, h: 4, roof: 'orange', to: { map: 'willowby_house1', x: 5, y: 7, dir: 'up' } },
      { kind: 'house', x: 19, y: 14, w: 5, h: 4, roof: 'purple', to: { map: 'willowby_house2', x: 5, y: 7, dir: 'up' } },
    ],
    signs: [
      { x: 15, y: 21, text: 'WILLOWBY\nThe willows remember.' },
    ],
    npcs: [
      { id: 'wb_worker', x: 13, y: 1, look: 'hiker', dir: 'down', name: 'Woodcutter', talk: ["A storm-felled oak is lying right across the Whisperwood trail.", "We'll have it cleared soon. Go and see Warden Fern in the meantime!"] },
      { id: 'wb_worker2', x: 14, y: 1, look: 'man', dir: 'down', name: 'Woodcutter', talk: 'Heave... ho... This oak weighs more than a Cobbleclad.' },
      { id: 'wb_villager', x: 16, y: 11, look: 'woman', move: 'wander', talk: 'Warden Fern found a green glass shard tangled in her roses after the storm. She keeps it in the greenhouse.' },
      { id: 'wb_kid', x: 10, y: 17, look: 'kid', move: 'wander', talk: 'Bloom kin hate fire. Everybody knows that! And wind, my big sister says.' },
      { id: 'wb_elder', x: 23, y: 20, look: 'elder', dir: 'left', talk: ["Willowby's willows are older than the lighthouse.", 'They have seen worse storms. Not many, mind.'] },
      { id: 'wb_girl', x: 8, y: 20, look: 'girl', dir: 'up', talk: 'The Waystation keeper heals kin for free. Always heal before facing a Warden!' },
    ],
  };
}

export function southMaps(): MapDef[] {
  return [
    saltmere(),
    route1(),
    willowby(),
    waystation('saltmere_way', 'Saltmere', { map: 'saltmere', x: 6, y: 8 }),
    cottage('saltmere_cottage', { map: 'saltmere', x: 21, y: 8 }, [
      { id: 'wren', x: 6, y: 5, look: 'wren', dir: 'up', name: 'Grandma Wren', script: 'wren' },
    ]),
    house('saltmere_house1', 'Fisher Family Home', { map: 'saltmere', x: 6, y: 17 }, [
      { id: 'sh1_mum', x: 3, y: 5, look: 'woman', move: 'wander', talk: ["My husband's been mending nets since the storm. Says there's no point going out with no light to come home by."] },
    ]),
    house('saltmere_house2', 'Old Pim\'s House', { map: 'saltmere', x: 13, y: 17 }, [
      { id: 'sh2_pim', x: 6, y: 3, look: 'elder', dir: 'down', talk: ['Kin and keepers have shared this island since before anyone wrote things down.', 'A keeper looks after their kin, and the kin look after their keeper. That is the whole of it.'] },
    ], 1),
    waystation('willowby_way', 'Willowby', { map: 'willowby', x: 6, y: 8 }, [
      { id: 'wbw_traveller', x: 8, y: 5, look: 'scholar', move: 'wander', talk: 'Did you know the Kin Box keeps every kin you befriend once your team of six is full? Ask at the cabinet.' },
    ]),
    greenhouse('willowby_green', { map: 'willowby', x: 21, y: 8 }, [
      { id: 'fern', x: 6, y: 2, look: 'fern', dir: 'down', name: 'Warden Fern', script: 'fern',
        trainer: { name: 'Warden Fern', team: [['mossling', 10], ['blossnail', 11], ['lampcap', 12]], intro: '', lose: 'Wonderful. Your kin fought with such heart.', after: '', prize: 500, flag: 'warden_fern', ai: 'smart', boss: true, music: 'warden_battle' } },
      { id: 'pell', x: 6, y: 7, look: 'man', dir: 'down',
        trainer: { name: 'Gardener Pell', team: [['blossnail', 8], ['mossling', 9]], sight: 3, intro: 'Shh! The seedlings are sleeping. ...Fine. We battle quietly!', lose: 'Ouch. That was not quiet.', after: 'Warden Fern is just ahead. She is tougher than she looks.', prize: 90, flag: 'tr_pell' } },
    ]),
    house('willowby_house1', 'Willow Cottage', { map: 'willowby', x: 5, y: 17 }, [
      { id: 'wh1_man', x: 4, y: 3, look: 'man', move: 'wander', talk: 'Every kin has a type. Ember beats Bloom, Bloom beats Tide, Tide beats Ember. That one is easy.' },
    ]),
    house('willowby_house2', 'The Reed House', { map: 'willowby', x: 21, y: 18 }, [
      { id: 'wh2_woman', x: 6, y: 4, look: 'woman', dir: 'left', talk: ["They say Wardens test you to see how well you know your kin, not just how strong they are."] },
    ], 1),
  ];
}
