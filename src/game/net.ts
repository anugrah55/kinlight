// The connection to a room on the server, and everything that reacts to the other keeper:
// seeing them walk around, answering their invitations, battles run by the server and trades.
import { g, sv } from './game.ts';
import { currentOverworld, type Overworld, type Other } from './overworld.ts';
import { PROTOCOL, SQUALL_PRIZE, validCode, type ClientMsg, type ServerMsg, type PlayerInfo, type InviteKind, type LookData } from '../../shared/protocol.ts';
import { PRISMS } from '../../shared/items.ts';
import { kinName } from '../../shared/creature.ts';
import { RemoteDriver } from './battle/driver.ts';
import { runBattle } from './battleflow.ts';
import { say, yesNo, ask } from './script.ts';
import { addKin, addItem } from './inventory.ts';
import { getMap } from '../maps/index.ts';
import type { Look } from '../art/chars.ts';
import { WaitScene, openTrade, setTradeSender, type TradeScene } from './ui/trade.ts';

type Listener = (m: ServerMsg) => void;
export type NetStatus = 'off' | 'connecting' | 'online' | 'full' | 'error';

const INVITE_WORDS: Record<InviteKind, string> = { battle: 'have a battle', trade: 'trade kin', squall: 'take on a squall together' };

class Net {
  status: NetStatus = 'off';
  code: string | null = null;
  readonly players = new Map<string, PlayerInfo>();
  battle: RemoteDriver | null = null;
  trade: TradeScene | null = null;
  waiting: WaitScene | null = null;
  lastError = '';
  private ws: WebSocket | null = null;
  private retry = 0;
  private retryTimer = 0;
  private pingTimer = 0;
  private readonly listeners = new Set<Listener>();

  get online(): boolean {
    return this.status === 'online';
  }

  join(code: string): void {
    if (!validCode(code)) return;
    if (this.code === code && this.ws) return;
    this.leave(false);
    this.code = code;
    if (g.save) g.save.room = code;
    this.connect();
  }

  leave(forget = true): void {
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.close(1000, 'bye'); }
    this.status = 'off';
    this.code = forget ? null : this.code;
    if (forget && g.save) delete g.save.room;
    const ow = currentOverworld();
    for (const id of this.players.keys()) ow?.removeOther(id);
    this.players.clear();
  }

  on(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** the room link to send to the other player */
  link(): string {
    return `${location.origin}${location.pathname}?room=${this.code ?? ''}`;
  }

  private connect(): void {
    if (!this.code) return;
    this.status = 'connecting';
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${this.code}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.hello();
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('ping'); }, 20_000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let m: ServerMsg;
      try { m = JSON.parse(String(e.data)) as ServerMsg; } catch { return; }
      this.handle(m);
    };
    ws.onclose = (e) => {
      clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      const ow = currentOverworld();
      for (const id of this.players.keys()) ow?.removeOther(id);
      this.players.clear();
      if (e.code === 4001) { this.status = 'full'; this.lastError = 'That room already has two keepers.'; return; }
      if (e.code === 4000) { this.status = 'off'; this.lastError = 'This journey was opened in another tab.'; return; }
      this.status = 'connecting';
      this.retry = Math.min(this.retry + 1, 5);
      this.retryTimer = window.setTimeout(() => this.connect(), 1000 * 2 ** (this.retry - 1));
    };
  }

  private hello(): void {
    const s = sv();
    const prisms = PRISMS.filter((p) => (s.bag[p] ?? 0) > 0).length;
    this.send({
      t: 'hello', v: PROTOCOL, id: s.id, name: s.name, look: s.look as unknown as LookData,
      map: s.map, x: s.x, y: s.y, dir: s.dir, lead: s.party[0]?.species, prisms,
      ...(this.battle ? { inBattle: { id: this.battle.id, turn: this.battle.turn } } : {}),
      ...(this.trade ? { inTrade: true } : {}),
    } as ClientMsg);
  }

  /** tell the room where we are now */
  moved(): void {
    const s = sv();
    this.send({ t: 'move', map: s.map, x: s.x, y: s.y, dir: s.dir });
  }

  private place(p: PlayerInfo): void {
    this.players.set(p.id, p);
    currentOverworld()?.setOther(p.id, p.name, p.look as unknown as Look, p.map, p.x, p.y, p.dir);
  }

  private handle(m: ServerMsg): void {
    const ow = currentOverworld();
    switch (m.t) {
      case 'welcome':
        this.status = 'online';
        this.lastError = '';
        for (const p of m.players) this.place(p);
        break;
      case 'full':
        this.status = 'full';
        this.lastError = 'That room already has two keepers.';
        break;
      case 'joined':
        this.place(m.p);
        ow?.notify(`${m.p.name} joined the room!`);
        g.audio.sfx('sparkle');
        break;
      case 'left': {
        const p = this.players.get(m.id);
        this.players.delete(m.id);
        ow?.removeOther(m.id);
        if (p) ow?.notify(`${p.name} left the room.`);
        break;
      }
      case 'moved': {
        const p = this.players.get(m.id);
        if (p) this.place({ ...p, map: m.map, x: m.x, y: m.y, dir: m.dir });
        break;
      }
      case 'emote': {
        const o = ow?.others.get(m.id);
        if (o) o.w.emote = { e: m.e, t: 1.4 } as never;
        break;
      }
      case 'chat': {
        const p = this.players.get(m.id);
        if (p) ow?.notify(`${p.name}: ${m.text}`);
        break;
      }
      case 'invited': void this.invited(m.kind, m.from, m.name); break;
      case 'answered': this.waiting?.finish(m.yes ? 'yes' : m.busy ? 'busy' : 'no'); break;
      case 'cancelled': this.waiting?.finish('cancelled'); this.pendingInvite?.(); break;
      case 'battle': void this.startBattle(m); break;
      case 'turn': this.battle?.id === m.id && this.battle.push(m.turn, m.view, m.events); break;
      case 'trade':
        if (this.trade) this.trade.update2(m.with, m.name, m.view);
        else this.trade = openTrade(m.with, m.name, m.view, () => { this.trade = null; });
        break;
      case 'traded': void this.traded(m.got, m.gave); break;
      case 'tradeClosed': this.trade?.close(m.reason); break;
      case 'error':
        this.lastError = m.msg;
        if (this.waiting) this.waiting.finish('error', m.msg); else ow?.notify(m.msg);
        break;
    }
    for (const l of this.listeners) l(m);
  }

  /** set while an invitation prompt is on screen, to close it if the inviter cancels */
  private pendingInvite: (() => void) | null = null;

  private async invited(kind: InviteKind, from: string, name: string): Promise<void> {
    const ow = currentOverworld();
    const free = ow && g.scenes.top === ow && !ow.isBusy && !this.battle && !this.trade;
    if (!free || (kind !== 'trade' && !sv().party.length)) {
      this.send({ t: 'answer', kind, to: from, yes: false, busy: true });
      return;
    }
    g.audio.sfx('spot');
    let cancelled = false;
    this.pendingInvite = () => { cancelled = true; };
    await ow.run(async () => {
      const yes = await yesNo(`${name} wants to ${INVITE_WORDS[kind]}. OK?`);
      this.pendingInvite = null;
      if (cancelled) { await say(`${name} changed their mind.`); return; }
      this.send({ t: 'answer', kind, to: from, yes, ...(yes && kind !== 'trade' ? { party: sv().party } : {}) });
    });
  }

  private async startBattle(m: Extract<ServerMsg, { t: 'battle' }>): Promise<void> {
    if (this.battle) return;
    this.waiting?.finish('yes');
    const driver = new RemoteDriver(m.id, m.view, m.events, m.turn, (action) => this.send({ t: 'act', action }), { side: m.side, slot: m.slot });
    this.battle = driver;
    const ow = currentOverworld();
    const go = async () => {
      const res = await runBattle({
        kind: m.kind, bg: m.kind === 'raid' ? 'storm' : getMap(sv().map).battleBg, driver, side: m.side, slot: m.slot,
        music: m.kind === 'raid' ? 'warden_battle' : 'trainer',
        foeName: m.kind === 'raid' ? 'the squall' : m.foe,
        foeLook: m.kind === 'pvp' ? (m.foeLook as unknown as Look) : undefined,
      });
      this.battle = null;
      if (m.kind === 'raid' && res === 'win') {
        sv().money += SQUALL_PRIZE;
        addItem('brightlantern', 2);
        await say(`The squall blew itself out! You and ${m.foe} each found $${SQUALL_PRIZE} and 2 Bright Lanterns in the calm.`);
      } else if (m.kind === 'pvp') {
        await say(res === 'win' ? `You beat ${m.foe}! Good battle.` : res === 'lose' || res === 'forfeit' ? `${m.foe} won this time. Rematch?` : 'It\'s a draw!');
      }
      ow?.autosave();
    };
    if (ow) await ow.run(go); else await go();
  }

  private async traded(got: import('../../shared/creature.ts').Kin, gave: string): Promise<void> {
    const s = sv();
    const pi = s.party.findIndex((k) => k.uid === gave);
    if (pi >= 0) s.party.splice(pi, 1);
    else { const bi = s.box.findIndex((k) => k.uid === gave); if (bi >= 0) s.box.splice(bi, 1); }
    const where = addKin(got);
    this.trade?.close(`${kinName(got)} ${where === 'party' ? 'joined your team' : 'went to your Kin Box'}!`, true);
    currentOverworld()?.autosave();
  }

  /** walk up to the other keeper and press Z */
  async meet(ow: Overworld, o: Other): Promise<void> {
    if (!this.online) return;
    const c = await ask(`${o.name} is here!`, ['Battle', 'Trade', 'Squall', 'Wave', 'Cancel'], { cancel: 4 });
    if (c === 4) return;
    if (c === 3) {
      this.send({ t: 'emote', e: '♥' });
      ow.player.emote = { e: '♥', t: 1.4 } as never;
      return;
    }
    const kind: InviteKind = c === 0 ? 'battle' : c === 1 ? 'trade' : 'squall';
    if (kind !== 'trade' && !sv().party.length) { await say('You need a kin first!'); return; }
    if (kind === 'trade' && !sv().party.length && !sv().box.length) { await say('You don\'t have any kin to trade.'); return; }
    if (kind === 'squall') {
      const ok = await yesNo('Squalls are storm-swollen kin. You\'ll fight one together, side by side. Ready?');
      if (!ok) return;
    }
    this.send({ t: 'invite', kind, to: o.id, ...(kind !== 'trade' ? { party: sv().party } : {}) });
    const w = new WaitScene(`Waiting for ${o.name} to answer...`, () => this.send({ t: 'cancel' }));
    this.waiting = w;
    g.scenes.push(w);
    const res = await w.done;
    this.waiting = null;
    if (res.kind === 'no') await say(`${o.name} said no thanks.`);
    else if (res.kind === 'busy') await say(`${o.name} is busy right now.`);
    else if (res.kind === 'error') await say(res.msg || 'Something went wrong.');
    else if (res.kind === 'cancelled' && res.byOther) await say(`${o.name} left.`);
  }
}

export const net = new Net();
setTradeSender((m) => net.send(m as ClientMsg));

/** connect the overworld to the room */
export function wireOverworld(ow: Overworld): void {
  ow.onMoved = () => net.moved();
  ow.onMeetOther = (o) => { void ow.run(() => net.meet(ow, o)); };
  for (const p of net.players.values()) ow.setOther(p.id, p.name, p.look as unknown as Look, p.map, p.x, p.y, p.dir);
}
