const decoder = new TextDecoder();
// A friend only sends a name, a car and button presses.
const MAX_GUEST_CHARS = 8192;

export class RoomRelay {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  _activePeers() {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment();
      if (att && !att.rejected && !att.closed) {
        out.push({ ws, peerId: att.peerId, role: att.role, code: att.code });
      }
    }
    return out;
  }

  _rejectWs(code, reason) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ rejected: true });
    server.close(code, reason);
    return new Response(null, { status: 101, webSocket: client });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/status') {
      const active = this._activePeers().length > 0;
      return new Response(JSON.stringify({ active }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const code = (url.searchParams.get('code') || '').toUpperCase();
    const role = url.searchParams.get('role');
    const peers = this._activePeers();

    if (role === 'create') {
      if (peers.some((p) => p.role === 'host')) {
        return this._rejectWs(4001, 'Room already has host');
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ peerId: 0, role: 'host', code });
      server.send(JSON.stringify({ sys: 'welcome', peerId: 0, role: 'host', code }));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (role === 'join') {
      const host = peers.find((p) => p.role === 'host');
      if (!host) {
        return this._rejectWs(4004, 'No active host');
      }
      const used = new Set(peers.map((p) => p.peerId));
      let peerId = -1;
      for (let id = 1; id <= 3; id++) {
        if (!used.has(id)) {
          peerId = id;
          break;
        }
      }
      if (peerId === -1) {
        return this._rejectWs(4001, 'Room full');
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ peerId, role: 'guest', code });
      server.send(JSON.stringify({ sys: 'welcome', peerId, role: 'guest', code }));
      try {
        host.ws.send(JSON.stringify({ sys: 'peer_join', peerId }));
      } catch {}
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Invalid role', { status: 400 });
  }

  async webSocketMessage(ws, message) {
    const att = ws.deserializeAttachment();
    if (!att || att.rejected || att.closed) return;

    const raw = typeof message === 'string' ? message : decoder.decode(message);
    if (att.role === 'guest' && raw.length > MAX_GUEST_CHARS) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg === undefined) return;

    if (att.role === 'guest') {
      const host = this._activePeers().find((p) => p.role === 'host');
      if (!host) return;
      try {
        host.ws.send(JSON.stringify({ from: att.peerId, m: msg }));
      } catch {}
      return;
    }

    if (att.role === 'host') {
      if (!msg || typeof msg !== 'object' || msg.m === undefined) return;
      const out = typeof msg.m === 'string' ? msg.m : JSON.stringify(msg.m);
      const to = msg.to;
      const peers = this._activePeers();
      if (to === undefined || to === null || to === '*') {
        for (const p of peers) {
          if (p.role !== 'guest') continue;
          try {
            p.ws.send(out);
          } catch {}
        }
      } else {
        const targetId = Number(to);
        const target = peers.find((p) => p.role === 'guest' && p.peerId === targetId);
        if (target) {
          try {
            target.ws.send(out);
          } catch {}
        }
      }
    }
  }

  _handleLeave(ws) {
    const att = ws.deserializeAttachment();
    if (!att || att.rejected || att.closed) return;
    ws.serializeAttachment({ peerId: att.peerId, role: att.role, code: att.code, closed: true });

    if (att.role === 'host') {
      const notice = JSON.stringify({ sys: 'host_left' });
      for (const peer of this._activePeers()) {
        if (peer.ws === ws || peer.role !== 'guest') continue;
        peer.ws.serializeAttachment({ peerId: peer.peerId, role: peer.role, code: peer.code, closed: true });
        try {
          peer.ws.send(notice);
        } catch {}
        try {
          peer.ws.close(4000, 'Host disconnected');
        } catch {}
      }
    } else if (att.role === 'guest') {
      const host = this._activePeers().find((p) => p.role === 'host');
      if (host) {
        try {
          host.ws.send(JSON.stringify({ sys: 'peer_leave', peerId: att.peerId }));
        } catch {}
      }
    }
  }

  async webSocketClose(ws) {
    this._handleLeave(ws);
  }

  async webSocketError(ws) {
    this._handleLeave(ws);
  }
}
