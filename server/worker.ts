// The Kinlight server: a Worker that hands each room code to its own Durable Object.
// A Room keeps up to two keepers in touch: where each one is, invitations, battles between them
// (run here with the shared battle engine, so both pages see the same dice) and trades.
// Rooms use the WebSocket Hibernation API: anything that must survive a quiet spell lives in
// storage or in each socket's attachment, never only in memory.
import { DurableObject } from 'cloudflare:workers';
import { createBattle, submit, viewFor, fromKin, bossKin, aiAction, trainerAt, type BattleState, type BattleEvent, type Pos, type Trainer, type Action } from '../shared/battle.ts';
import { validKin, makeKin, type Kin } from '../shared/creature.ts';
import { Rng, randomSeed } from '../shared/rng.ts';
import { PROTOCOL, ROOM_SIZE, validCode, type ClientMsg, type ServerMsg, type PlayerInfo, type InviteKind, type TradeView, type Facing } from '../shared/protocol.ts';

/** how long a keeper has to choose a move before the game picks one for them */
const TURN_MS = 90_000;
/** how long a dropped keeper has to come back before they lose the battle */
const GRACE_MS = 30_000;
/** invitations nobody answers fade away */
const INVITE_MS = 60_000;
const SQUALL_BOSSES = ['stormpuff', 'cragclaw', 'lumoth', 'burrowbit', 'mossbear', 'echowing', 'stormink', 'furnhound', 'cobbleclad', 'jellizap', 'shadelynx', 'wispire', 'lumistag'];
const DIRS: Facing[] = ['up', 'down', 'left', 'right'];

interface Invite { kind: InviteKind; from: string; to: string; party?: Kin[]; at: number }

interface Seat { id: string; pos: Pos }

interface BattleRec {
  id: string;
  kind: 'pvp' | 'raid';
  state: BattleState;
  seats: Seat[];
  turn: number;
  lastEvents: BattleEvent[];
  deadline: number;
  /** keeper id -> when their grace period ends, for keepers whose page dropped */
  gone: Record<string, number>;
  boss?: string;
}

interface TradeRec { a: string; b: string; offers: Record<string, Kin | null>; ok: Record<string, boolean> }

type Hello = Extract<ClientMsg, { t: 'hello' }> & { inBattle?: { id: string; turn: number }; inTrade?: boolean };

function str(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
}

function int(v: unknown, lo: number, hi: number): number | null {
  return Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null;
}

function validParty(p: unknown): p is Kin[] {
  return Array.isArray(p) && p.length >= 1 && p.length <= 6 && p.every((k) => validKin(k)) && new Set(p.map((k: Kin) => k.uid)).size === p.length;
}

export class Room extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    // keep-alive pings are answered without waking the room
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ------------------------------------------------------------------ sockets and players
  private info(ws: WebSocket): PlayerInfo | null {
    try { return (ws.deserializeAttachment() as PlayerInfo | null) ?? null; } catch { return null; }
  }

  private players(): { ws: WebSocket; p: PlayerInfo }[] {
    const out: { ws: WebSocket; p: PlayerInfo }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const p = this.info(ws);
      if (p && ws.readyState === WebSocket.OPEN) out.push({ ws, p });
    }
    return out;
  }

  private socketOf(id: string): WebSocket | null {
    return this.players().find((x) => x.p.id === id)?.ws ?? null;
  }

  private nameOf(id: string): string {
    return this.players().find((x) => x.p.id === id)?.p.name ?? 'Your friend';
  }

  private send(ws: WebSocket | null, m: ServerMsg): void {
    if (!ws) return;
    try { ws.send(JSON.stringify(m)); } catch { /* the socket is closing */ }
  }

  private to(id: string, m: ServerMsg): void {
    this.send(this.socketOf(id), m);
  }

  private others(id: string, m: ServerMsg): void {
    for (const x of this.players()) if (x.p.id !== id) this.send(x.ws, m);
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 64_000) return;
    let m: ClientMsg;
    try { m = JSON.parse(raw) as ClientMsg; } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'hello') return this.hello(ws, m as Hello);
    const me = this.info(ws);
    if (!me) return this.send(ws, { t: 'error', msg: 'Say hello first.' });
    switch (m.t) {
      case 'move': return this.move(ws, me, m);
      case 'emote': { const e = str(m.e, 4); if (e) this.others(me.id, { t: 'emote', id: me.id, e }); return; }
      case 'chat': { const text = str(typeof m.text === 'string' ? m.text.trim() : '', 80); if (text) this.others(me.id, { t: 'chat', id: me.id, text }); return; }
      case 'invite': return this.invite(me, m);
      case 'answer': return this.answer(me, m);
      case 'cancel': return this.cancelInvite(me.id);
      case 'act': return this.act(me, m.action);
      case 'resume': return this.resume(me, m.turn);
      case 'forfeit': return this.forfeit(me.id, 'forfeit');
      case 'offer': return this.offer(me, m.kin);
      case 'confirm': return this.confirm(me, m.yes);
      case 'leaveTrade': return this.closeTrade(`${me.name} left the trade.`);
    }
  }

  private async hello(ws: WebSocket, m: Hello): Promise<void> {
    const id = str(m.id, 40), name = str(m.name, 16), map = str(m.map, 40);
    const x = int(m.x, 0, 999), y = int(m.y, 0, 999);
    if (m.v !== PROTOCOL) return this.send(ws, { t: 'error', msg: 'Please reload the page: the game was updated.' });
    if (!id || !name || !map || x === null || y === null || !m.look || typeof m.look !== 'object') return this.send(ws, { t: 'error', msg: 'Bad hello.' });
    // the same keeper reconnecting replaces their old connection
    const old = this.players().filter((p) => p.p.id === id && p.ws !== ws);
    const distinct = new Set(this.players().filter((p) => p.ws !== ws && p.p.id !== id).map((p) => p.p.id));
    if (distinct.size >= ROOM_SIZE) { this.send(ws, { t: 'full' }); ws.close(4001, 'room full'); return; }
    const look = m.look as unknown as Record<string, unknown>;
    const info: PlayerInfo = {
      id, name, map, x, y,
      dir: DIRS.includes(m.dir) ? m.dir : 'down',
      look: { style: String(look.style).slice(0, 12), hair: String(look.hair).slice(0, 9), skin: String(look.skin).slice(0, 9), shirt: String(look.shirt).slice(0, 9), pants: String(look.pants).slice(0, 9) },
      lead: str(m.lead, 20) ?? undefined,
      prisms: int(m.prisms, 0, 4) ?? 0,
    };
    ws.serializeAttachment(info);
    for (const o of old) { o.ws.serializeAttachment(null); try { o.ws.close(4000, 'replaced'); } catch { /* already gone */ } }
    this.send(ws, { t: 'welcome', you: id, players: this.players().filter((p) => p.p.id !== id).map((p) => p.p) });
    if (!old.length) this.others(id, { t: 'joined', p: info });
    else this.others(id, { t: 'moved', id, map, x, y, dir: info.dir });

    // pick up where we left off, or let go of things this page no longer knows about
    const b = await this.battle();
    if (b && b.seats.some((s) => s.id === id)) {
      if (m.inBattle?.id === b.id) {
        delete b.gone[id];
        await this.saveBattle(b);
        await this.resume(info, m.inBattle.turn);
      } else {
        await this.forfeit(id, 'gone');
      }
    }
    const t = await this.trade();
    if (t && (t.a === id || t.b === id) && !m.inTrade) await this.closeTrade(`${name} left the trade.`);
  }

  private move(ws: WebSocket, me: PlayerInfo, m: Extract<ClientMsg, { t: 'move' }>): void {
    const map = str(m.map, 40), x = int(m.x, 0, 999), y = int(m.y, 0, 999);
    if (!map || x === null || y === null) return;
    const dir = DIRS.includes(m.dir) ? m.dir : me.dir;
    ws.serializeAttachment({ ...me, map, x, y, dir });
    this.others(me.id, { t: 'moved', id: me.id, map, x, y, dir });
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  private async dropped(ws: WebSocket): Promise<void> {
    const me = this.info(ws);
    if (!me) return;
    ws.serializeAttachment(null);
    // still here on another connection (a page reload raced the old socket)
    if (this.players().some((p) => p.p.id === me.id)) return;
    this.others(me.id, { t: 'left', id: me.id });
    const inv = await this.invitation();
    if (inv && (inv.from === me.id || inv.to === me.id)) {
      await this.ctx.storage.delete('invite');
      this.to(inv.from === me.id ? inv.to : inv.from, { t: 'cancelled', from: me.id });
    }
    const t = await this.trade();
    if (t && (t.a === me.id || t.b === me.id)) await this.closeTrade(`${me.name} lost their connection.`);
    const b = await this.battle();
    if (b && b.seats.some((s) => s.id === me.id)) {
      b.gone[me.id] = Date.now() + GRACE_MS;
      await this.saveBattle(b);
    }
  }

  // ------------------------------------------------------------------ invitations
  private async invitation(): Promise<Invite | null> {
    const inv = (await this.ctx.storage.get<Invite>('invite')) ?? null;
    if (inv && Date.now() - inv.at > INVITE_MS) { await this.ctx.storage.delete('invite'); return null; }
    return inv;
  }

  private async busy(id: string): Promise<boolean> {
    const b = await this.battle();
    if (b && b.seats.some((s) => s.id === id)) return true;
    const t = await this.trade();
    return !!t && (t.a === id || t.b === id);
  }

  private async invite(me: PlayerInfo, m: Extract<ClientMsg, { t: 'invite' }>): Promise<void> {
    const kind = m.kind;
    if (kind !== 'battle' && kind !== 'trade' && kind !== 'squall') return;
    const target = this.players().find((p) => p.p.id === m.to);
    if (!target || m.to === me.id) return this.to(me.id, { t: 'error', msg: 'Your friend isn\'t here any more.' });
    if (await this.invitation()) return this.to(me.id, { t: 'error', msg: 'Someone is already waiting on an answer.' });
    if (await this.busy(me.id) || await this.busy(m.to)) return this.to(me.id, { t: 'answered', kind, from: m.to, yes: false, busy: true });
    if (kind !== 'trade' && !validParty(m.party)) return this.to(me.id, { t: 'error', msg: 'That team can\'t battle.' });
    await this.ctx.storage.put('invite', { kind, from: me.id, to: m.to, party: kind === 'trade' ? undefined : m.party, at: Date.now() } satisfies Invite);
    this.send(target.ws, { t: 'invited', kind, from: me.id, name: me.name });
  }

  private async cancelInvite(id: string): Promise<void> {
    const inv = await this.invitation();
    if (!inv || inv.from !== id) return;
    await this.ctx.storage.delete('invite');
    this.to(inv.to, { t: 'cancelled', from: id });
  }

  private async answer(me: PlayerInfo, m: Extract<ClientMsg, { t: 'answer' }>): Promise<void> {
    const inv = await this.invitation();
    if (!inv || inv.to !== me.id || inv.from !== m.to || inv.kind !== m.kind) {
      if (m.yes) this.to(me.id, { t: 'error', msg: 'That invitation ran out. Ask again!' });
      this.to(m.to, { t: 'answered', kind: m.kind, from: me.id, yes: false });
      return;
    }
    await this.ctx.storage.delete('invite');
    if (!m.yes) { this.to(inv.from, { t: 'answered', kind: inv.kind, from: me.id, yes: false, busy: !!m.busy }); return; }
    if (!this.socketOf(inv.from)) return this.to(me.id, { t: 'error', msg: 'Your friend isn\'t here any more.' });
    if (inv.kind === 'trade') {
      this.to(inv.from, { t: 'answered', kind: 'trade', from: me.id, yes: true });
      const t: TradeRec = { a: inv.from, b: me.id, offers: { [inv.from]: null, [me.id]: null }, ok: { [inv.from]: false, [me.id]: false } };
      await this.ctx.storage.put('trade', t);
      this.sendTrade(t);
      return;
    }
    if (!validParty(m.party) || !inv.party) return this.to(me.id, { t: 'error', msg: 'That team can\'t battle.' });
    this.to(inv.from, { t: 'answered', kind: inv.kind, from: me.id, yes: true });
    await this.startBattle(inv.kind === 'squall' ? 'raid' : 'pvp', [{ id: inv.from, party: inv.party }, { id: me.id, party: m.party }]);
  }

  // ------------------------------------------------------------------ battles
  private async battle(): Promise<BattleRec | null> {
    return (await this.ctx.storage.get<BattleRec>('battle')) ?? null;
  }

  private async saveBattle(b: BattleRec): Promise<void> {
    await this.ctx.storage.put('battle', b);
    await this.schedule(b);
  }

  private async schedule(b: BattleRec | null): Promise<void> {
    const times = b && !b.state.over ? [b.deadline, ...Object.values(b.gone)] : [];
    if (!times.length) { await this.ctx.storage.deleteAlarm(); return; }
    await this.ctx.storage.setAlarm(Math.min(...times));
  }

  private trainerFor(id: string, party: Kin[], raid: boolean): Trainer {
    const t: Trainer = { id, name: this.nameOf(id), party: party.map((k) => fromKin(k, { fullHp: true })), active: 0 };
    if (raid) t.autoReplace = false;
    return t;
  }

  private async startBattle(kind: 'pvp' | 'raid', who: { id: string; party: Kin[] }[]): Promise<void> {
    const seed = randomSeed();
    const rng = new Rng(seed ^ 0x5a17);
    let sides: Trainer[][];
    let seats: Seat[];
    let boss: string | undefined;
    if (kind === 'pvp') {
      sides = [[this.trainerFor(who[0].id, who[0].party, false)], [this.trainerFor(who[1].id, who[1].party, false)]];
      seats = [{ id: who[0].id, pos: { side: 0, slot: 0 } }, { id: who[1].id, pos: { side: 1, slot: 0 } }];
    } else {
      const top = (p: Kin[]) => Math.max(...p.map((k) => k.level));
      const level = Math.max(5, Math.min(60, Math.round((top(who[0].party) + top(who[1].party)) / 2) + 3));
      const pool = SQUALL_BOSSES.slice(0, level < 15 ? 4 : level < 25 ? 8 : SQUALL_BOSSES.length);
      boss = rng.pick(pool);
      const bk = bossKin(makeKin(boss, level, rng, 'Squall', 'the storm'), 2);
      bk.name = `Squall ${bk.name}`;
      sides = [[this.trainerFor(who[0].id, who[0].party, true), this.trainerFor(who[1].id, who[1].party, true)], [{ id: 'squall', name: 'the squall', party: [bk], active: 0, ai: 'boss' }]];
      seats = [{ id: who[0].id, pos: { side: 0, slot: 0 } }, { id: who[1].id, pos: { side: 0, slot: 1 } }];
    }
    const { state, events } = createBattle(kind, sides, seed);
    const b: BattleRec = { id: crypto.randomUUID().slice(0, 8), kind, state, seats, turn: 0, lastEvents: events, deadline: Date.now() + TURN_MS, gone: {}, boss };
    await this.saveBattle(b);
    for (const s of seats) {
      const other = seats.find((o) => o.id !== s.id)!;
      const otherInfo = this.players().find((p) => p.p.id === other.id)?.p;
      this.to(s.id, {
        t: 'battle', id: b.id, kind, side: s.pos.side, slot: s.pos.slot, turn: 0,
        foe: otherInfo?.name ?? 'Your friend', foeLook: otherInfo?.look, boss,
        view: viewFor(state, s.pos.side), events,
      });
    }
  }

  private seatOf(b: BattleRec, id: string): Seat | undefined {
    return b.seats.find((s) => s.id === id);
  }

  private async act(me: PlayerInfo, action: Action): Promise<void> {
    const b = await this.battle();
    const seat = b && this.seatOf(b, me.id);
    if (!b || !seat || b.state.over || !action || typeof action !== 'object') return;
    if (action.kind === 'forfeit') return this.forfeit(me.id, 'forfeit');
    const events = submit(b.state, seat.pos, action);
    if (!events.length) {
      // waiting on the other keeper (or the action wasn't allowed)
      await this.ctx.storage.put('battle', b);
      return;
    }
    await this.publish(b, events);
  }

  /** send a finished turn to both keepers and remember it for anyone who reconnects */
  private async publish(b: BattleRec, events: BattleEvent[]): Promise<void> {
    b.turn++;
    b.lastEvents = events;
    b.deadline = Date.now() + TURN_MS;
    for (const s of b.seats) this.to(s.id, { t: 'turn', id: b.id, turn: b.turn, view: viewFor(b.state, s.pos.side), events });
    if (b.state.over) {
      for (const s of b.seats) this.to(s.id, { t: 'battleOver', id: b.id, reason: b.state.result === 'forfeit' ? 'forfeit' : 'done', winner: b.state.winner });
      await this.ctx.storage.delete('battle');
      await this.schedule(null);
      return;
    }
    await this.saveBattle(b);
  }

  private async resume(me: PlayerInfo, turn: number): Promise<void> {
    const b = await this.battle();
    const seat = b && this.seatOf(b, me.id);
    if (!b || !seat) return;
    if (Number.isInteger(turn) && turn < b.turn) this.to(me.id, { t: 'turn', id: b.id, turn: b.turn, view: viewFor(b.state, seat.pos.side), events: b.lastEvents });
  }

  /** end the battle with this keeper on the losing side */
  private async forfeit(id: string, why: 'forfeit' | 'gone'): Promise<void> {
    const b = await this.battle();
    const seat = b && this.seatOf(b, id);
    if (!b || !seat || b.state.over) return;
    const st = b.state;
    const name = trainerAt(st, seat.pos)?.name ?? 'A keeper';
    st.over = true;
    st.need = [];
    st.winner = b.kind === 'raid' ? 1 : 1 - seat.pos.side;
    st.result = 'forfeit';
    const events: BattleEvent[] = [
      { t: 'text', s: why === 'gone' ? `${name} lost their connection.` : `${name} gave up the battle.` },
      { t: 'end', winner: st.winner, result: 'forfeit' },
    ];
    await this.publish(b, events);
  }

  async alarm(): Promise<void> {
    const b = await this.battle();
    if (!b || b.state.over) return;
    const now = Date.now();
    for (const [id, until] of Object.entries(b.gone)) {
      if (until <= now && !this.socketOf(id)) return this.forfeit(id, 'gone');
      if (this.socketOf(id)) delete b.gone[id];
    }
    if (b.deadline <= now) {
      // choose for whoever is taking too long, so the other keeper isn't stuck waiting
      const rng = new Rng(b.state.rng ^ 0x7e11);
      let events: BattleEvent[] = [];
      for (const need of [...b.state.need]) {
        const pos = { side: need.side, slot: need.slot };
        const tr = trainerAt(b.state, pos)!;
        const a: Action = need.kind === 'replace'
          ? { kind: 'switch', to: tr.party.findIndex((k, i) => i !== tr.active && k.hp > 0) }
          : aiAction(b.state, pos, rng);
        events = events.concat(submit(b.state, pos, a));
      }
      if (events.length) {
        events.unshift({ t: 'text', s: 'Time\'s up! The kin acted on their own.' });
        return this.publish(b, events);
      }
      b.deadline = now + TURN_MS;
    }
    await this.saveBattle(b);
  }

  // ------------------------------------------------------------------ trades
  private async trade(): Promise<TradeRec | null> {
    return (await this.ctx.storage.get<TradeRec>('trade')) ?? null;
  }

  private sendTrade(t: TradeRec): void {
    for (const [me, them] of [[t.a, t.b], [t.b, t.a]]) {
      const view: TradeView = { mine: t.offers[me]?.uid ?? null, theirs: t.offers[them] ?? null, myOk: t.ok[me], theirOk: t.ok[them] };
      this.to(me, { t: 'trade', with: them, name: this.nameOf(them), view });
    }
  }

  private async offer(me: PlayerInfo, kin: Kin | null): Promise<void> {
    const t = await this.trade();
    if (!t || (t.a !== me.id && t.b !== me.id)) return;
    if (kin !== null && !validKin(kin)) return this.to(me.id, { t: 'error', msg: 'That kin can\'t be traded.' });
    t.offers[me.id] = kin;
    t.ok[t.a] = false;
    t.ok[t.b] = false;
    await this.ctx.storage.put('trade', t);
    this.sendTrade(t);
  }

  private async confirm(me: PlayerInfo, yes: boolean): Promise<void> {
    const t = await this.trade();
    if (!t || (t.a !== me.id && t.b !== me.id)) return;
    const mine = t.offers[me.id], other = me.id === t.a ? t.b : t.a, theirs = t.offers[other];
    if (!mine || !theirs) return;
    t.ok[me.id] = !!yes;
    if (t.ok[t.a] && t.ok[t.b]) {
      await this.ctx.storage.delete('trade');
      this.to(me.id, { t: 'traded', got: theirs, gave: mine.uid });
      this.to(other, { t: 'traded', got: mine, gave: theirs.uid });
      return;
    }
    await this.ctx.storage.put('trade', t);
    this.sendTrade(t);
  }

  private async closeTrade(reason: string): Promise<void> {
    const t = await this.trade();
    if (!t) return;
    await this.ctx.storage.delete('trade');
    this.to(t.a, { t: 'tradeClosed', reason });
    this.to(t.b, { t: 'tradeClosed', reason });
  }
}

export default {
  async fetch(req: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]+)$/);
    if (m && validCode(m[1])) {
      const rooms = (ctx as unknown as { exports: { Room: DurableObjectNamespace<Room> } }).exports.Room;
      return rooms.get(rooms.idFromName(m[1])).fetch(req);
    }
    // static files are served before the Worker runs, so anything that reaches here is unknown
    return new Response('Not found', { status: 404 });
  },
};
