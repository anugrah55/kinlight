// The Kinlight server: a Worker that hands each room code to its own Durable Object.
// Multiplayer is filled in step by step; for now a room just answers that it exists.
import { DurableObject } from 'cloudflare:workers';

export class Room extends DurableObject {
  async fetch(_req: Request): Promise<Response> {
    return new Response('room not ready yet', { status: 501 });
  }
}

export default {
  async fetch(req: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{6})$/);
    if (m) {
      const rooms = (ctx as unknown as { exports: { Room: DurableObjectNamespace<Room> } }).exports.Room;
      return rooms.get(rooms.idFromName(m[1])).fetch(req);
    }
    // static files are served before the Worker runs, so anything that reaches here is unknown
    return new Response('Not found', { status: 404 });
  },
};
