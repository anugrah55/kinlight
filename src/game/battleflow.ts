// Starting battles from the overworld and dealing with what happens after: growth into new forms,
// returning to the map's music.
import { g, sv } from './game.ts';
import { fx } from './fx.ts';
import { wait } from './tasks.ts';
import { BattleScene, type BattleOpts, type BattleResult } from './battle/scene.ts';
import { EvolveScene } from './battle/evolve.ts';
import { LocalDriver } from './battle/driver.ts';
import { getMap } from '../maps/index.ts';
import type { BattleBg, TrainerDef } from '../maps/types.ts';
import { NPC_LOOKS, type Look } from '../art/chars.ts';
import { fromKin, type Trainer } from '../../shared/battle.ts';
import { makeKin, evolutionReady, type Kin } from '../../shared/creature.ts';
import { Rng, randomSeed } from '../../shared/rng.ts';
import { markSeen } from './inventory.ts';

export async function runBattle(o: BattleOpts): Promise<BattleResult> {
  g.audio.music(o.music);
  for (let i = 0; i < 3; i++) { fx.flash('#ffffff', 0.85); await wait(0.13); }
  await fx.fadeTo(1, 0.35);
  const scene = new BattleScene(o);
  g.scenes.push(scene);
  await fx.fadeTo(0, 0.3);
  const result = await scene.run();
  await fx.fadeTo(1, 0.45);
  g.scenes.pop(scene);
  await growAfterBattle(scene.levelled);
  g.audio.music(getMap(sv().map).music);
  await fx.fadeTo(0, 0.35);
  return result;
}

async function growAfterBattle(levelled: Set<string>): Promise<void> {
  for (const k of sv().party) {
    if (!levelled.has(k.uid)) continue;
    const to = evolutionReady(k);
    if (!to) continue;
    const scene = new EvolveScene(k, to);
    g.scenes.push(scene);
    g.audio.music(null);
    await fx.fadeTo(0, 0.3);
    await scene.run();
    await fx.fadeTo(1, 0.4);
    g.scenes.pop(scene);
  }
}

function myTrainer(): Trainer {
  const s = sv();
  return { id: s.id, name: s.name, party: s.party.map((k) => fromKin(k)), active: 0 };
}

export async function wildBattle(speciesId: string, level: number, bg: BattleBg): Promise<BattleResult> {
  const s = sv();
  const wild = makeKin(speciesId, level, new Rng(randomSeed()), 'Wild', getMap(s.map).name);
  markSeen(speciesId);
  const foe: Trainer = { id: 'wild', name: 'Wild', party: [fromKin(wild)], active: 0, ai: 'wild' };
  const driver = new LocalDriver('wild', [[myTrainer()], [foe]]);
  return runBattle({ kind: 'wild', bg, driver, side: 0, slot: 0, music: 'battle', wild });
}

export function trainerParty(tr: TrainerDef): Kin[] {
  const rng = new Rng(randomSeed());
  return tr.team.map(([id, lv]) => makeKin(id, lv, rng, tr.name));
}

export async function trainerBattle(tr: TrainerDef, bg: BattleBg, opts: { look?: string | Look; friendly?: boolean } = {}): Promise<'win' | 'lose'> {
  const party = trainerParty(tr);
  for (const k of party) markSeen(k.species);
  const foe: Trainer = { id: tr.flag, name: tr.name, party: party.map((k) => fromKin(k, { fullHp: true })), active: 0, ai: tr.ai ?? 'basic' };
  const driver = new LocalDriver('trainer', [[myTrainer()], [foe]]);
  const look = typeof opts.look === 'string' ? NPC_LOOKS[opts.look] : opts.look;
  const res = await runBattle({
    kind: 'trainer', bg, driver, side: 0, slot: 0, music: tr.music ?? (tr.boss ? 'warden_battle' : 'trainer'),
    foeName: tr.name, foeLook: look, trainerLose: tr.lose, prize: tr.prize, friendly: opts.friendly,
  });
  return res === 'win' ? 'win' : 'lose';
}
