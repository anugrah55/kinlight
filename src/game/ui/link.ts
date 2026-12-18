// The Link menu: make or join a room so two keepers can see each other, battle, trade and face squalls.
import { say, ask, enterText } from '../script.ts';
import { net } from '../net.ts';
import { randomCode, validCode, CODE_CHARS } from '../../../shared/protocol.ts';
import { getMap } from '../../maps/index.ts';
import type { Overworld } from '../overworld.ts';

function placeName(id: string): string {
  try { return getMap(id).name; } catch { return 'somewhere'; }
}

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

async function waitOnline(ms: number): Promise<void> {
  const end = performance.now() + ms;
  while (performance.now() < end && net.status === 'connecting') await new Promise((r) => setTimeout(r, 100));
}

export async function openLink(ow: Overworld): Promise<void> {
  await ow.run(async () => {
    if (!net.code) {
      const c = await ask('Play together with a friend on another computer?', ['Make a room', 'Join a room', 'Back'], { cancel: 2 });
      if (c === 2) return;
      if (c === 0) {
        const code = randomCode();
        net.join(code);
        await waitOnline(4000);
        if (!net.online) { await say('Couldn\'t reach the server. Check your internet and try again.'); net.leave(); return; }
        const copied = await copy(net.link());
        await say(`Your room code is ${code}.`);
        await say(copied ? 'The invite link is copied. Send it to your friend, or they can choose Join a room and type the code.' : `Send your friend this link: ${net.link()}`);
        return;
      }
      const raw = await enterText('Room code?', '', 6);
      if (!raw) return;
      const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!validCode(code)) { await say(`Room codes are 6 characters from: ${CODE_CHARS}`); return; }
      net.join(code);
      await waitOnline(5000);
      if (net.status === 'full') { await say(net.lastError); net.leave(); return; }
      if (!net.online) { await say('Couldn\'t reach the server. Check your internet and try again.'); net.leave(); return; }
      await say(net.players.size ? `You joined room ${code}!` : `You're in room ${code}. Nobody else is here yet.`);
      return;
    }
    const others = [...net.players.values()];
    const where = others.length ? others.map((p) => `${p.name} is in ${placeName(p.map)}.`).join(' ') : 'Nobody else is here right now.';
    const state = net.online ? '' : ' (reconnecting...)';
    const c = await ask(`Room ${net.code}${state}. ${where}`, ['Copy invite link', 'Send a message', 'Leave room', 'Back'], { cancel: 3 });
    if (c === 0) await say((await copy(net.link())) ? 'Invite link copied!' : `Send your friend this link: ${net.link()}`);
    else if (c === 1) {
      const text = await enterText('Message?', '', 40);
      if (text) { net.send({ t: 'chat', text }); ow.notify(`You: ${text}`); }
    } else if (c === 2) {
      net.leave();
      await say('You left the room.');
    }
  });
}
