// Story scripts, by name. Maps refer to these from NPCs, triggers and doors.
import type { Overworld, Npc } from './overworld.ts';
import type { Dir } from '../engine/input.ts';
import { g, sv, flag, setFlag } from './game.ts';
import { say, sayAll, ask, yesNo, enterText } from './script.ts';
import { wait } from './tasks.ts';
import { fx } from './fx.ts';
import { addItem, addKin, healParty } from './inventory.ts';
import { makeKin, kinName } from '../../shared/creature.ts';
import { species } from '../../shared/species.ts';
import { TYPE_NAMES } from '../../shared/types.ts';
import { Rng, randomSeed } from '../../shared/rng.ts';
import { trainerBattle } from './battleflow.ts';
import { openShop } from './ui/shop.ts';
import { openKinBox } from './ui/kinbox.ts';
import { chooseStarter } from './ui/starter.ts';
import { getMap } from '../maps/index.ts';

type ScriptFn = (ow: Overworld, npc?: Npc) => Promise<void>;

const WREN = 'Grandma Wren';

function faceToward(ow: Overworld, n: Npc): void {
  const dx = n.w.x - ow.player.x, dy = n.w.y - ow.player.y;
  ow.player.dir = (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up') as Dir;
}

async function restWithTea(): Promise<void> {
  await fx.fadeTo(1, 0.45);
  healParty();
  const jingle = g.audio.jingle('j_heal');
  await wait(0.6);
  await jingle;
  await fx.fadeTo(0, 0.45);
}

const SCRIPTS: Record<string, ScriptFn> = {
  // ---------------------------------------------------------------- the opening
  async intro(ow) {
    const s = sv();
    const wren = ow.npc('wren');
    await wait(0.7);
    if (wren) {
      g.audio.sfx('spot');
      wren.w.emote = { e: '!', t: 0.8 };
      await wait(0.7);
      await ow.walkNextTo(wren, ow.player.x, ow.player.y);
      faceToward(ow, wren);
    }
    await sayAll([
      `${s.name}! Oh, thank goodness, you're awake.`,
      'Did the storm keep you up too? Sixty years I kept that lighthouse, and I never heard thunder like it.',
      'And this morning... the lamp is dark. Not a flicker.',
      'The four Lens Prisms that focus its light were torn out of the lamp room and flung across the island.',
      'Without the light, the kin along the coast panicked and scattered. Some still haven\'t come home.',
      'Three little ones sheltered here with me through the night. They\'re curled up in my old lanterns.',
      'They need someone to look after them. Would you take one of them along with you?',
      'Go on. The lanterns are on the table.',
    ], WREN);
    setFlag('intro');
    ow.autosave();
  },

  async starterTable(ow) {
    const s = sv();
    if (flag('starter')) { await say('The old lanterns are empty now. Their kin have found new friends.'); return; }
    await say('Three old lanterns glow softly on the table. A sleepy kin is curled up inside each one.');
    let chosen = '';
    for (;;) {
      const pick = await chooseStarter(['embaa', 'narlet', 'sproutbara']);
      if (!pick) return;
      const sp = species(pick);
      if (await yesNo(`Take ${sp.name}, the ${TYPE_NAMES[sp.types[0]]} kin?`)) { chosen = pick; break; }
    }
    const k = makeKin(chosen, 5, new Rng(randomSeed()), s.name, 'Saltmere');
    addKin(k);
    setFlag('starter');
    setFlag(`starter_${chosen}`);
    void g.audio.jingle('j_caught');
    await say(`${kinName(k)} crept out of the lantern and climbed into ${s.name}'s arms!`);
    if (await yesNo(`Give ${kinName(k)} a nickname?`)) {
      const nick = await enterText(`Nickname for ${kinName(k)}?`, '', 12);
      if (nick) k.nick = nick;
    }
    const wren = ow.npc('wren');
    if (wren) { ow.facePlayer(wren); faceToward(ow, wren); }
    await sayAll([`${kinName(k)} has taken to you already. I knew it would.`, 'Here, take these as well.'], WREN);
    addItem('lantern', 5);
    addItem('tonic', 3);
    void g.audio.jingle('j_item');
    await say(`${s.name} received 5 Lanterns and 3 Tonics!`);
    await sayAll([
      'A lantern\'s glow soothes a tired wild kin. If it trusts you, it will come along. Wear it down a little first.',
      'Now, the prisms. Each town has a Warden, and I would bet my teapot the Wardens have found them.',
      'They won\'t hand a prism to just anyone. A Warden wants to see you and your kin work as one, in a battle.',
      'Warden Fern in Willowby is closest. Take the Dunegrass Path north out of Saltmere.',
      'Your sibling set off at sunrise. I expect you\'ll run into each other out there.',
      'And come home whenever you need a rest. The bed is always made.',
    ], WREN);
    ow.autosave();
  },

  async notYet(ow) {
    await say(`Wait, ${sv().name}! Don't forget the lanterns on the table.`, WREN);
    await ow.step(ow.player, ['up']);
  },

  async wren(ow, npc) {
    if (!flag('starter')) { await say('Go on, have a look at the lanterns on the table.', WREN); return; }
    if (npc) ow.facePlayer(npc);
    if (flag('warden_fern')) {
      await sayAll(['Is that... the Green Lens Prism? Fern\'s! Oh, well done, dear.', 'Keep it safe. When you have all four, we\'ll relight the lamp together.'], WREN);
    } else {
      await say('Willowby is north along the Dunegrass Path. Fern will be glad to meet you.', WREN);
    }
    if (await yesNo('Shall I make you and your kin a cup of tea? It does wonders.', WREN)) {
      await restWithTea();
      await say('There. Everyone looks much brighter.', WREN);
    }
  },

  async nap(ow) {
    if (!(await yesNo('Climb into bed for a rest?'))) return;
    await restWithTea();
    const def = getMap(ow.mapId);
    if (def.rest) sv().rest = { map: ow.mapId, x: def.rest.x, y: def.rest.y };
    await say('You feel rested. Your kin look refreshed too!');
  },

  // ---------------------------------------------------------------- Waystations
  async heal(ow) {
    const K = 'Waystation Keeper';
    if (!sv().party.length) { await say('Welcome to the Waystation! Once you have kin of your own, bring them by to rest.', K); return; }
    if (!(await yesNo('Welcome to the Waystation. Shall I let your kin rest by the lamp?', K))) { await say('Safe travels, then.', K); return; }
    await say('Into the warm light they go...', K);
    await fx.fadeTo(0.75, 0.35, '#fff6c0');
    healParty();
    await g.audio.jingle('j_heal');
    await fx.fadeTo(0, 0.35);
    const def = getMap(ow.mapId);
    if (def.rest) sv().rest = { map: ow.mapId, x: def.rest.x, y: def.rest.y };
    ow.autosave();
    await say('All rested and ready. Come back any time!', K);
  },

  async shop() {
    const K = 'Clerk';
    const c = await ask('Hello there! What can I do for you?', ['Buy', 'Sell', 'Nothing'], { speaker: K, cancel: 2 });
    if (c === 2) { await say('Come again!', K); return; }
    const items = ['lantern', 'tonic', 'remedy', 'smokebell'];
    if (flag('warden_fern')) items.splice(1, 0, 'brightlantern'), items.push('heartytonic');
    await openShop(items, c === 1);
    await say('Thanks for stopping by!', K);
  },

  async kinbox() {
    await say('You open the Kin Box cabinet. Each little drawer glows softly.');
    await openKinBox();
  },

  // ---------------------------------------------------------------- the rival
  async marlo1(ow, npc) {
    const s = sv();
    const m = npc ?? ow.npc('marlo1');
    if (!m || flag('marlo1')) return;
    if (!npc) {
      g.audio.sfx('spot');
      m.w.emote = { e: '!', t: 0.8 };
      await say(`Hey! ${s.name}! Wait up!`, 'Marlo');
      await ow.walkNextTo(m, ow.player.x, ow.player.y, 7);
    }
    ow.facePlayer(m);
    faceToward(ow, m);
    await sayAll([
      'Did you see that storm? It ripped the roof right off our boat shed!',
      'Hang on... is that a kin? Grandma Wren gave you a kin?!',
      'Ha! I\'ve got one too. Caught it myself this morning, chasing it out of the cabbage patch.',
      'Come on, let\'s see whose kin is tougher!',
    ], 'Marlo');
    const res = await trainerBattle(m.def.trainer!, 'beach', { look: 'marlo', friendly: true });
    if (res === 'win') await sayAll(['Rats! Okay, okay. You got lucky.', 'I\'m off to Willowby to see the Warden. Bet I get a prism before you do!'], 'Marlo');
    else await sayAll(['Ha! Bragging rights are MINE!', 'Go and rest your kin. I\'m off to Willowby to see the Warden!'], 'Marlo');
    setFlag('marlo1');
    m.w.dir = 'up';
    await fx.fadeTo(1, 0.3);
    ow.refreshNpcs();
    healParty();
    await fx.fadeTo(0, 0.3);
    await say('Marlo dashed off north. Your kin perk up after a quick breather.');
    ow.autosave();
  },

  // ---------------------------------------------------------------- Willowby's Warden
  async fern(ow, npc) {
    const s = sv();
    const F = 'Warden Fern';
    if (npc) ow.facePlayer(npc);
    if (flag('warden_fern')) {
      await sayAll([
        'The roses have perked right up since the storm passed. So have you, I think.',
        'Brann the smith is Warden of Cinderfall, past the Whisperwood. Once the trail is clear, go and see him.',
      ], F);
      return;
    }
    await sayAll([
      'Oh! A visitor. Mind the seedlings, dear.',
      'You\'re Wren\'s grandchild, aren\'t you? You have her stubborn chin.',
      'I know why you\'ve come. This turned up in my rose beds the morning after the storm.',
      'A Lens Prism. It wants to go home to the lamp. I can feel it humming.',
      'But a Warden\'s prism goes only to a keeper who truly understands their kin.',
      'So show me. Let your kin bloom!',
    ], F);
    const res = await trainerBattle(npc!.def.trainer!, 'indoor', { look: 'fern' });
    if (res !== 'win') { await ow.blackout(); return; }
    setFlag('warden_fern');
    await sayAll(['Wonderful. You and your kin move like one creature.', 'The Green Lens Prism is yours. Wren will know what to do with it.'], F);
    addItem('prism_green');
    void g.audio.jingle('j_prism');
    await say(`${s.name} received the Green Lens Prism!`);
    await sayAll([
      'Light that passes through it makes things grow. My roses have never been happier.',
      'The next prism? Word is one fell near Cinderfall, past the Whisperwood. Brann the smith is Warden there.',
      'The woodcutters are still clearing the trail north of town. Give them a little time.',
    ], F);
    ow.autosave();
  },
};

export function runScript(name: string, ow: Overworld, npc?: Npc): Promise<void> {
  const f = SCRIPTS[name];
  if (!f) { console.warn(`missing script: ${name}`); return Promise.resolve(); }
  return f(ow, npc);
}
