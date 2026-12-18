// Two fake keepers against a running dev server: presence, a full PvP battle, a squall and a trade.
// Usage: node scripts/net-check.ts [http://localhost:5173]
import { makeKin, type Kin } from '../shared/creature.ts';
import { Rng } from '../shared/rng.ts';
import { randomCode, PROTOCOL, type ServerMsg, type ClientMsg } from '../shared/protocol.ts';
import type { BattleState } from '../shared/battle.ts';

const base = (process.argv[2] ?? 'http://localhost:5173').replace(/^http/, 'ws');
const code = randomCode();
const rng = new Rng(7);
const look = { style: 'short', hair: '#5a3a22', skin: '#f2c8a0', shirt: '#e0584c', pants: '#3c62b0' };

class Bot {
  ws!: WebSocket;
  inbox: ServerMsg[] = [];
  waiters: { pred: (m: ServerMsg) => boolean; res: (m: ServerMsg) => void }[] = [];
  party: Kin[];
  readonly id: string;
  readonly name: string;
  constructor(id: string, name: string, species: string[]) {
    this.id = id;
    this.name = name;
    this.party = species.map((s) => makeKin(s, 12, rng, name));
  }
  open(): Promise<void> {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`${base}/ws/${code}`);
      this.ws.onopen = () => { this.send({ t: 'hello', v: PROTOCOL, id: this.id, name: this.name, look, map: 'saltmere', x: 5, y: 5, dir: 'down' }); res(); };
      this.ws.onerror = (e) => rej(e);
      this.ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as ServerMsg;
        const w = this.waiters.find((x) => x.pred(m));
        if (w) { this.waiters.splice(this.waiters.indexOf(w), 1); w.res(m); } else this.inbox.push(m);
      };
    });
  }
  send(m: ClientMsg): void { this.ws.send(JSON.stringify(m)); }
  wait<T extends ServerMsg['t']>(t: T, ms = 5000): Promise<Extract<ServerMsg, { t: T }>> {
    const i = this.inbox.findIndex((m) => m.t === t);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0] as Extract<ServerMsg, { t: T }>);
    return new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error(`${this.name} timed out waiting for ${t}`)), ms);
      this.waiters.push({ pred: (m) => m.t === t, res: (m) => { clearTimeout(timer); res(m as Extract<ServerMsg, { t: T }>); } });
    });
  }
}

function assert(c: unknown, msg: string): void {
  if (!c) { console.error('FAIL', msg); process.exit(1); }
  console.log('ok  ', msg);
}

async function fight(a: Bot, b: Bot, first: { view: BattleState; side: number; slot: number }, second: { view: BattleState; side: number; slot: number }): Promise<BattleState> {
  const seats = [{ bot: a, ...first }, { bot: b, ...second }];
  for (let turn = 0; turn < 200; turn++) {
    const st = seats[0].view;
    if (st.over) return st;
    for (const s of seats) {
      const need = s.view.need.find((n) => n.side === s.side && n.slot === s.slot);
      if (!need) continue;
      const tr = s.view.sides[s.side][s.slot];
      if (need.kind === 'replace') s.bot.send({ t: 'act', action: { kind: 'switch', to: tr.party.findIndex((k, i) => i !== tr.active && k.hp > 0) } });
      else {
        const me = tr.party[tr.active];
        const mv = me.moves.findIndex((m, i) => i > 0 && m) ;
        s.bot.send({ t: 'act', action: { kind: 'move', move: mv > 0 && turn % 3 ? mv : 0 } });
      }
    }
    const [ta, tb] = await Promise.all([a.wait('turn'), b.wait('turn')]);
    seats[0].view = ta.view;
    seats[1].view = tb.view;
  }
  throw new Error('battle never ended');
}

const a = new Bot('bot-a', 'Ada', ['narwave', 'nibbit', 'flicker']);
const b = new Bot('bot-b', 'Bo', ['kilnram', 'puffling']);
await a.open();
const wa = await a.wait('welcome');
assert(wa.players.length === 0, 'first keeper sees an empty room');
await b.open();
const wb = await b.wait('welcome');
assert(wb.players.length === 1 && wb.players[0].name === 'Ada', 'second keeper sees the first');
assert((await a.wait('joined')).p.name === 'Bo', 'first keeper hears the second join');
a.send({ t: 'move', map: 'route1', x: 9, y: 30, dir: 'up' });
const mv = await b.wait('moved');
assert(mv.map === 'route1' && mv.x === 9 && mv.y === 30, 'moves are relayed');

const c = new Bot('bot-c', 'Cy', ['nibbit']);
await c.open();
await c.wait('full');
assert(true, 'a third keeper is turned away');

// PvP
a.send({ t: 'invite', kind: 'battle', to: 'bot-b', party: a.party });
const inv = await b.wait('invited');
assert(inv.kind === 'battle' && inv.from === 'bot-a', 'battle invitation arrives');
b.send({ t: 'answer', kind: 'battle', to: 'bot-a', yes: true, party: b.party });
assert((await a.wait('answered')).yes, 'inviter hears yes');
const [ba, bb] = await Promise.all([a.wait('battle'), b.wait('battle')]);
assert(ba.side === 0 && bb.side === 1 && ba.id === bb.id, 'both keepers enter the same battle on opposite sides');
assert(bb.view.sides[0][0].party.filter((k) => k.species === 'unknown').length === 2, 'the other keeper\'s bench stays hidden');
const end = await fight(a, b, ba, bb);
assert(end.over && end.winner !== null, `battle ends (winner side ${end.winner})`);
await Promise.all([a.wait('battleOver'), b.wait('battleOver')]);

// squall
a.send({ t: 'invite', kind: 'squall', to: 'bot-b', party: a.party });
await b.wait('invited');
b.send({ t: 'answer', kind: 'squall', to: 'bot-a', yes: true, party: b.party });
await a.wait('answered');
const [ra, rb] = await Promise.all([a.wait('battle'), b.wait('battle')]);
assert(ra.kind === 'raid' && ra.slot === 0 && rb.slot === 1 && ra.side === rb.side, `squall against ${ra.boss} starts with both keepers side by side`);
const rend = await fight(a, b, ra, rb);
assert(rend.over, `squall ends (${rend.winner === 0 ? 'keepers won' : 'squall won'})`);
await Promise.all([a.wait('battleOver'), b.wait('battleOver')]);

// forfeit
a.send({ t: 'invite', kind: 'battle', to: 'bot-b', party: a.party });
await b.wait('invited');
b.send({ t: 'answer', kind: 'battle', to: 'bot-a', yes: true, party: b.party });
await a.wait('answered');
await Promise.all([a.wait('battle'), b.wait('battle')]);
b.send({ t: 'forfeit' });
const [fa] = await Promise.all([a.wait('turn'), b.wait('turn')]);
assert(fa.view.over && fa.view.winner === 0, 'giving up hands the win to the other keeper');
await Promise.all([a.wait('battleOver'), b.wait('battleOver')]);

// trade
a.send({ t: 'invite', kind: 'trade', to: 'bot-b' });
await b.wait('invited');
b.send({ t: 'answer', kind: 'trade', to: 'bot-a', yes: true });
await a.wait('answered');
await Promise.all([a.wait('trade'), b.wait('trade')]);
a.send({ t: 'offer', kin: a.party[1] });
await Promise.all([a.wait('trade'), b.wait('trade')]);
b.send({ t: 'offer', kin: b.party[1] });
const [, tvb] = await Promise.all([a.wait('trade'), b.wait('trade')]);
assert(tvb.view.theirs?.uid === a.party[1].uid, 'each keeper sees the other\'s offer');
a.send({ t: 'confirm', yes: true });
await Promise.all([a.wait('trade'), b.wait('trade')]);
b.send({ t: 'confirm', yes: true });
const [ga, gb] = await Promise.all([a.wait('traded'), b.wait('traded')]);
assert(ga.got.uid === b.party[1].uid && gb.got.uid === a.party[1].uid && ga.gave === a.party[1].uid, 'kin swap hands');

b.ws.close();
assert((await a.wait('left')).id === 'bot-b', 'leaving is announced');
a.ws.close(); c.ws.close();
console.log(`\nall good (room ${code})`);
process.exit(0);
