// Playing together: placeholder until the online room is wired up.
import { say } from '../script.ts';
import type { Overworld } from '../overworld.ts';

export async function openLink(ow: Overworld): Promise<void> {
  await ow.run(() => say('Online play is being set up. Check back soon!'));
}
