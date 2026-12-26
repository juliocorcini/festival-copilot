// GroupRoom — one Durable Object instance per squad (DEC-037). The DB stays the source of
// truth; this object's only job is realtime fan-out: when any member writes (join/leave now;
// plan + board in 4.3/4.4), the Worker POSTs `/notify` here and we broadcast a tiny
// `{ type:"changed", rev, topic }` to every connected client, which then re-fetches.
//
// Uses the **SQLite storage backend** (the only Durable Object backend on the Workers Free
// plan — free per DEC-037), declared via `new_sqlite_classes` in wrangler.toml. We use the
// hibernatable WebSocket API (`acceptWebSocket` / `getWebSockets`) so idle rooms cost nothing.
//
// Revocation: each socket is tagged with its userId. On leave/kick, the Worker calls
// POST /close/:userId to sever the connection BEFORE broadcasting the "members" notification.
// This guarantees a revoked user never receives post-revocation events.

import type { Env } from "../env";

interface ChangedMessage {
  type: "changed";
  rev: number;
  topic: string;
}

export class GroupRoom implements DurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: Env
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Client subscription — upgrade to a hibernatable WebSocket.
    // The Worker passes `?userId=<id>` so we can tag the socket for targeted close.
    if (url.pathname.endsWith("/socket")) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("expected websocket", { status: 426 });
      }
      const userId = url.searchParams.get("userId") ?? "unknown";
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      // Tag with userId for targeted close on leave/kick.
      this.state.acceptWebSocket(server, [userId]);
      return new Response(null, { status: 101, webSocket: client });
    }

    // Close all sockets for a specific user (called on leave/kick).
    // POST /close/:userId — the Worker calls this BEFORE notifyGroup so the
    // revoked user never receives the "members changed" broadcast.
    //
    // Also closes ALL untagged sockets (legacy connections from before userId
    // tagging was deployed). Untagged sockets can't be verified as belonging to
    // any specific user — fail-closed: sever them, they'll reconnect and get tagged.
    if (url.pathname.match(/^\/close\//) && request.method === "POST") {
      const userId = url.pathname.split("/close/")[1];
      if (!userId) return Response.json({ error: "missing userId" }, { status: 400 });

      let closed = 0;
      let untaggedClosed = 0;

      // Close sockets tagged with this userId
      const tagged = this.state.getWebSockets(userId);
      for (const ws of tagged) {
        try {
          ws.close(4001, "revoked");
          closed++;
        } catch { /* already closed */ }
      }

      // Close ALL untagged sockets (legacy — no way to verify membership)
      const all = this.state.getWebSockets();
      for (const ws of all) {
        try {
          const tags = this.state.getTags(ws);
          if (tags.length === 0) {
            ws.close(4002, "untagged_evicted");
            untaggedClosed++;
          }
        } catch { /* already closed */ }
      }

      return Response.json({ ok: true, closed, untaggedClosed });
    }

    // Server-side fan-out trigger (called by the Worker after a write).
    if (url.pathname.endsWith("/notify") && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as { topic?: string; excludeUserId?: string };
      const topic = body.topic ?? "group";
      const rev = ((await this.state.storage.get<number>("rev")) ?? 0) + 1;
      await this.state.storage.put("rev", rev);
      const payload = JSON.stringify({ type: "changed", rev, topic } satisfies ChangedMessage);

      // Fail-closed fan-out: only send to TAGGED sockets (verified members).
      // Untagged sockets (legacy) are excluded — they can't be verified as current
      // members and must reconnect to get tagged. excludeUserId is kept for callers
      // that need to suppress a specific user (e.g. mid-kick before /close completes).
      const exclude = body.excludeUserId ?? null;
      const sockets = this.state.getWebSockets();
      let sent = 0;
      let skippedUntagged = 0;
      for (const ws of sockets) {
        try {
          const tags = this.state.getTags(ws);
          // Skip untagged (legacy) sockets — can't verify membership
          if (tags.length === 0) { skippedUntagged++; continue; }
          // Skip excluded user
          if (exclude && tags.includes(exclude)) continue;
          ws.send(payload);
          sent++;
        } catch {
          // A dead socket will be reaped by the runtime; ignore.
        }
      }
      return Response.json({ ok: true, rev, clients: sent, skippedUntagged });
    }

    return new Response("not found", { status: 404 });
  }

  // Hibernation handlers. We only need a lightweight keepalive ("ping" -> "pong").
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (message === "ping") ws.send("pong");
  }

  async webSocketClose(ws: WebSocket, code: number, _reason: string, _clean: boolean): Promise<void> {
    try {
      ws.close(code < 1000 || code > 4999 ? 1000 : code);
    } catch {
      // already closed
    }
  }
}
