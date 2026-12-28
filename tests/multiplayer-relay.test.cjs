'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryRelay } = require('../relay/dev-relay.cjs');

const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;

function flushMicrotasks(rounds = 6) {
  let p = Promise.resolve();
  for (let i = 0; i < rounds; i++) {
    p = p.then(() => new Promise((r) => queueMicrotask(r)));
  }
  return p;
}

function wrapMemorySocket(ws) {
  const queue = [];
  const waiters = [];
  let opened = false;
  let closed = null;
  const closeWaiters = [];

  const ready = new Promise((resolve, reject) => {
    let settled = false;
    ws.addEventListener('open', () => {
      opened = true;
      if (!settled) { settled = true; resolve(client); }
    }, { once: true });
    ws.addEventListener('close', (ev) => {
      closed = { code: ev.code, reason: ev.reason, wasClean: ev.wasClean };
      while (closeWaiters.length) closeWaiters.shift()(closed);
      if (!settled) { settled = true; resolve(client); }
    }, { once: true });
    ws.addEventListener('error', (err) => {
      if (!settled) { settled = true; reject(new Error(err?.message || 'WebSocket error')); }
    }, { once: true });
  });

  ws.addEventListener('message', (ev) => {
    const raw = typeof ev.data === 'string' ? ev.data : String(ev.data);
    const data = JSON.parse(raw);
    if (waiters.length) waiters.shift()(data);
    else queue.push(data);
  });

  const client = {
    ws,
    get opened() { return opened; },
    send(obj) {
      ws.send(JSON.stringify(obj));
    },
    close(code = 1000, reason = '') {
      ws.close(code, reason);
    },
    async nextMessage() {
      if (queue.length) return queue.shift();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), 500);
        waiters.push((msg) => { clearTimeout(timer); resolve(msg); });
      });
    },
    async waitClose() {
      if (closed) return closed;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS close')), 500);
        closeWaiters.push((ev) => { clearTimeout(timer); resolve(ev); });
      });
    },
    async expectNoMessage() {
      await flushMicrotasks(8);
      assert.equal(queue.length, 0, `Expected no message, got: ${JSON.stringify(queue)}`);
    },
  };

  return ready;
}

test('createMemoryRelay: room code alphabet, 4-peer cap, routing, and host disconnect', async (t) => {
  const relay = createMemoryRelay();
  t.after(() => relay.closeAll());

  // Room code uses unambiguous 30-char alphabet
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const { code } = relay.createRoom();
    assert.match(code, CODE_RE);
    seen.add(code);
  }
  assert.ok(seen.size >= 15);

  const { code } = relay.createRoom();
  assert.equal(relay.hasRoom(code), false);

  // Joining a nonexistent room fails with close code 4004
  const missingGuest = await wrapMemorySocket(relay.connect({ code: 'ZZZZ', role: 'join' }));
  const missingClose = await missingGuest.waitClose();
  assert.equal(missingClose.code, 4004);
  assert.equal(missingGuest.ws.readyState, 3);

  // Joining a created code before host connects fails with 4004
  const earlyGuest = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  const earlyClose = await earlyGuest.waitClose();
  assert.equal(earlyClose.code, 4004);

  // Host connects (role=create) -> welcome { peerId: 0, role: 'host', code }
  // Listeners attached synchronously right after connect() receive welcome via queueMicrotask
  const hostWs = relay.connect({ code, role: 'create' });
  assert.equal(hostWs.readyState, 0);
  const host = await wrapMemorySocket(hostWs);
  assert.equal(host.opened, true);
  assert.equal(hostWs.readyState, 1);
  assert.deepEqual(await host.nextMessage(), { sys: 'welcome', peerId: 0, role: 'host', code });
  assert.equal(relay.hasRoom(code), true);

  // Duplicate role=create on active room closes with 4001 without disturbing host
  const dupHost = await wrapMemorySocket(relay.connect({ code, role: 'create' }));
  assert.equal((await dupHost.waitClose()).code, 4001);
  await host.expectNoMessage();

  // Guests 1, 2, 3 connect -> peerId 1, 2, 3 + peer_join on host
  const g1 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await g1.nextMessage(), { sys: 'welcome', peerId: 1, role: 'guest', code });
  assert.deepEqual(await host.nextMessage(), { sys: 'peer_join', peerId: 1 });

  const g2 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await g2.nextMessage(), { sys: 'welcome', peerId: 2, role: 'guest', code });
  assert.deepEqual(await host.nextMessage(), { sys: 'peer_join', peerId: 2 });

  const g3 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await g3.nextMessage(), { sys: 'welcome', peerId: 3, role: 'guest', code });
  assert.deepEqual(await host.nextMessage(), { sys: 'peer_join', peerId: 3 });

  // 5th peer (role=join) rejected with 4001 without disturbing 4 active peers
  const g4 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.equal((await g4.waitClose()).code, 4001);
  await Promise.all([
    host.expectNoMessage(),
    g1.expectNoMessage(),
    g2.expectNoMessage(),
    g3.expectNoMessage(),
  ]);

  // Guest 2 -> Host: wrapped with { from: 2, m }
  g2.send({ t: 'inp', seq: 7 });
  assert.deepEqual(await host.nextMessage(), { from: 2, m: { t: 'inp', seq: 7 } });

  // Host -> Guest 1 unicast: { to: 1, m }
  host.send({ to: 1, m: { t: 'only1' } });
  assert.deepEqual(await g1.nextMessage(), { t: 'only1' });
  await Promise.all([g2.expectNoMessage(), g3.expectNoMessage()]);

  // Host -> all guests: { to: '*', m }
  host.send({ to: '*', m: { t: 'all' } });
  assert.deepEqual(await g1.nextMessage(), { t: 'all' });
  assert.deepEqual(await g2.nextMessage(), { t: 'all' });
  assert.deepEqual(await g3.nextMessage(), { t: 'all' });

  // Host -> all guests with `to` omitted
  host.send({ m: { t: 'noTo' } });
  assert.deepEqual(await g1.nextMessage(), { t: 'noTo' });
  assert.deepEqual(await g2.nextMessage(), { t: 'noTo' });
  assert.deepEqual(await g3.nextMessage(), { t: 'noTo' });

  // Host disconnects -> guests receive { sys: 'host_left' } and close with 4000
  host.close(1000, 'bye');
  assert.deepEqual(await g1.nextMessage(), { sys: 'host_left' });
  assert.deepEqual(await g2.nextMessage(), { sys: 'host_left' });
  assert.deepEqual(await g3.nextMessage(), { sys: 'host_left' });

  const [c1, c2, c3] = await Promise.all([g1.waitClose(), g2.waitClose(), g3.waitClose()]);
  assert.equal(c1.code, 4000);
  assert.equal(c2.code, 4000);
  assert.equal(c3.code, 4000);
  assert.equal(relay.hasRoom(code), false);

  // Joining after host disconnect fails with 4004
  const afterGuest = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.equal((await afterGuest.waitClose()).code, 4004);
});

test('createMemoryRelay: guest disconnect emits peer_leave and reuses lowest free peerId; supports on* & removeEventListener', async (t) => {
  const relay = createMemoryRelay();
  t.after(() => relay.closeAll());
  const { code } = relay.createRoom();

  const hostEvents = [];
  const hostWs = relay.connect({ code, role: 'create' });
  let removedFired = false;
  const removedListener = () => { removedFired = true; };
  hostWs.addEventListener('message', removedListener);
  hostWs.removeEventListener('message', removedListener);
  hostWs.onmessage = (ev) => hostEvents.push(JSON.parse(ev.data));

  await flushMicrotasks();
  assert.equal(removedFired, false);
  assert.deepEqual(hostEvents.shift(), { sys: 'welcome', peerId: 0, role: 'host', code });

  const g1 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await g1.nextMessage(), { sys: 'welcome', peerId: 1, role: 'guest', code });
  await flushMicrotasks();
  assert.deepEqual(hostEvents.shift(), { sys: 'peer_join', peerId: 1 });

  const g2 = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await g2.nextMessage(), { sys: 'welcome', peerId: 2, role: 'guest', code });
  await flushMicrotasks();
  assert.deepEqual(hostEvents.shift(), { sys: 'peer_join', peerId: 2 });

  // Guest 1 disconnects -> host receives peer_leave(1)
  g1.close(1000, 'left');
  await g1.waitClose();
  await flushMicrotasks();
  assert.deepEqual(hostEvents.shift(), { sys: 'peer_leave', peerId: 1 });

  // New guest gets lowest free peerId (1)
  const gNew = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  assert.deepEqual(await gNew.nextMessage(), { sys: 'welcome', peerId: 1, role: 'guest', code });
  await flushMicrotasks();
  assert.deepEqual(hostEvents.shift(), { sys: 'peer_join', peerId: 1 });

  // Invalid code/role triggers onerror + close(1002)
  const badWs = relay.connect({ code: 'bad', role: 'join' });
  let sawError = false;
  let badClose = null;
  badWs.onerror = () => { sawError = true; };
  badWs.onclose = (ev) => { badClose = ev; };
  await flushMicrotasks();
  assert.equal(sawError, true);
  assert.equal(badClose.code, 1002);
});

test('RoomRelay (relay/room.js): WebSocketPair, attachments, message routing, and close codes', async (t) => {
  const { RoomRelay } = await import('../relay/room.js');

  class MockServerSocket {
    constructor() {
      this.sent = [];
      this.closed = null;
      this.attachment = null;
    }
    serializeAttachment(obj) {
      this.attachment = structuredClone(obj);
    }
    deserializeAttachment() {
      return this.attachment ? structuredClone(this.attachment) : null;
    }
    send(data) {
      if (this.closed) throw new Error('Socket already closed');
      this.sent.push(data);
    }
    close(code = 1000, reason = '') {
      this.closed = { code, reason };
    }
  }

  class MockWebSocketPair {
    constructor() {
      this[0] = { isClient: true };
      this[1] = new MockServerSocket();
    }
  }

  const OriginalResponse = globalThis.Response;
  const OriginalWebSocketPair = globalThis.WebSocketPair;

  class MockResponse extends OriginalResponse {
    constructor(body, init = {}) {
      if (init && init.status === 101) {
        super(null, { status: 200 });
        this._mockStatus = 101;
        this.webSocket = init.webSocket;
      } else {
        super(body, init);
        this._mockStatus = init?.status ?? 200;
      }
    }
    get status() {
      return this._mockStatus;
    }
  }

  globalThis.Response = MockResponse;
  globalThis.WebSocketPair = MockWebSocketPair;
  t.after(() => {
    globalThis.Response = OriginalResponse;
    globalThis.WebSocketPair = OriginalWebSocketPair;
  });

  const accepted = [];
  const ctx = {
    acceptWebSocket(ws) {
      accepted.push(ws);
    },
    getWebSockets() {
      return accepted.filter((ws) => !ws.closed);
    },
  };

  const room = new RoomRelay(ctx, {});
  const wsReq = (code, role) =>
    new Request(`https://relay.internal/ws?code=${code}&role=${role}`, {
      headers: { Upgrade: 'websocket' },
    });

  // /status inactive initially
  const status0 = await room.fetch(new Request('https://relay.internal/status'));
  assert.equal(status0.status, 200);
  assert.deepEqual(await status0.json(), { active: false });

  // Non-upgrade returns 426
  const noUpgrade = await room.fetch(new Request('https://relay.internal/ws?code=ABCD&role=create'));
  assert.equal(noUpgrade.status, 426);

  // Join without active host -> 4004
  const earlyJoinRes = await room.fetch(wsReq('ABCD', 'join'));
  assert.equal(earlyJoinRes.status, 101);
  const earlyJoinServer = accepted[accepted.length - 1];
  assert.deepEqual(earlyJoinServer.deserializeAttachment(), { rejected: true });
  assert.deepEqual(earlyJoinServer.closed, { code: 4004, reason: 'No active host' });

  // Host connects -> peerId 0, attachment serialized, welcome sent
  const hostRes = await room.fetch(wsReq('abcd', 'create'));
  assert.equal(hostRes.status, 101);
  const hostWs = accepted[accepted.length - 1];
  assert.deepEqual(hostWs.deserializeAttachment(), { peerId: 0, role: 'host', code: 'ABCD' });
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), {
    sys: 'welcome',
    peerId: 0,
    role: 'host',
    code: 'ABCD',
  });

  // /status active now
  const status1 = await room.fetch(new Request('https://relay.internal/status'));
  assert.deepEqual(await status1.json(), { active: true });

  // Second host rejected with 4001
  await room.fetch(wsReq('ABCD', 'create'));
  const dupHostWs = accepted[accepted.length - 1];
  assert.deepEqual(dupHostWs.closed, { code: 4001, reason: 'Room already has host' });

  // Guests 1, 2, 3 join
  await room.fetch(wsReq('ABCD', 'join'));
  const g1Ws = accepted[accepted.length - 1];
  assert.deepEqual(g1Ws.deserializeAttachment(), { peerId: 1, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(g1Ws.sent.shift()), { sys: 'welcome', peerId: 1, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { sys: 'peer_join', peerId: 1 });

  await room.fetch(wsReq('ABCD', 'join'));
  const g2Ws = accepted[accepted.length - 1];
  assert.deepEqual(g2Ws.deserializeAttachment(), { peerId: 2, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(g2Ws.sent.shift()), { sys: 'welcome', peerId: 2, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { sys: 'peer_join', peerId: 2 });

  await room.fetch(wsReq('ABCD', 'join'));
  const g3Ws = accepted[accepted.length - 1];
  assert.deepEqual(g3Ws.deserializeAttachment(), { peerId: 3, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(g3Ws.sent.shift()), { sys: 'welcome', peerId: 3, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { sys: 'peer_join', peerId: 3 });

  // 5th peer rejected with 4001
  await room.fetch(wsReq('ABCD', 'join'));
  const g4Ws = accepted[accepted.length - 1];
  assert.deepEqual(g4Ws.closed, { code: 4001, reason: 'Room full' });

  // Guest 2 -> Host (both string and Uint8Array binary payload)
  await room.webSocketMessage(g2Ws, JSON.stringify({ t: 'inp', seq: 7 }));
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { from: 2, m: { t: 'inp', seq: 7 } });

  const binMsg = new TextEncoder().encode(JSON.stringify({ t: 'bin', ok: true }));
  await room.webSocketMessage(g1Ws, binMsg);
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { from: 1, m: { t: 'bin', ok: true } });

  // Host -> Guest 1 unicast
  await room.webSocketMessage(hostWs, JSON.stringify({ to: 1, m: { t: 'only1' } }));
  assert.deepEqual(JSON.parse(g1Ws.sent.shift()), { t: 'only1' });
  assert.equal(g2Ws.sent.length, 0);
  assert.equal(g3Ws.sent.length, 0);

  // Host -> Guest broadcast ({ to: '*', m })
  await room.webSocketMessage(hostWs, JSON.stringify({ to: '*', m: { t: 'all' } }));
  assert.deepEqual(JSON.parse(g1Ws.sent.shift()), { t: 'all' });
  assert.deepEqual(JSON.parse(g2Ws.sent.shift()), { t: 'all' });
  assert.deepEqual(JSON.parse(g3Ws.sent.shift()), { t: 'all' });

  // Guest 1 closes -> peer_leave(1) on host, slot 1 reused on next join
  g1Ws.close(1000, 'bye');
  await room.webSocketClose(g1Ws);
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { sys: 'peer_leave', peerId: 1 });

  await room.fetch(wsReq('ABCD', 'join'));
  const gNewWs = accepted[accepted.length - 1];
  assert.deepEqual(gNewWs.deserializeAttachment(), { peerId: 1, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(gNewWs.sent.shift()), { sys: 'welcome', peerId: 1, role: 'guest', code: 'ABCD' });
  assert.deepEqual(JSON.parse(hostWs.sent.shift()), { sys: 'peer_join', peerId: 1 });

  // Host closes -> host_left + close(4000) to remaining guests
  hostWs.close(1000, 'host done');
  await room.webSocketClose(hostWs);
  for (const gWs of [g2Ws, g3Ws, gNewWs]) {
    assert.deepEqual(JSON.parse(gWs.sent.shift()), { sys: 'host_left' });
    assert.deepEqual(gWs.closed, { code: 4000, reason: 'Host disconnected' });
  }

  // /status inactive after host closes
  const status2 = await room.fetch(new Request('https://relay.internal/status'));
  assert.deepEqual(await status2.json(), { active: false });
});

test('both relays drop an oversized message from a guest, and pass a big one from the host', async (t) => {
  const relay = createMemoryRelay();
  t.after(() => relay.closeAll());
  const { code } = relay.createRoom();
  const host = await wrapMemorySocket(relay.connect({ code, role: 'create' }));
  const guest = await wrapMemorySocket(relay.connect({ code, role: 'join' }));
  await host.nextMessage(); await host.nextMessage(); await guest.nextMessage();
  const big = 'x'.repeat(20000);
  guest.send({ t: 'hello', name: big });
  await host.expectNoMessage();
  guest.send({ t: 'hello', name: 'Pal' });
  assert.equal((await host.nextMessage()).m.name, 'Pal');
  host.send({ to: 1, m: { t: 'snap', big } });
  assert.equal((await guest.nextMessage()).big, big);

  const { RoomRelay } = await import('../relay/room.js');
  const socket = (att) => ({ sent: [], deserializeAttachment: () => att, send(raw) { this.sent.push(raw); } });
  const h = socket({ peerId: 0, role: 'host', code }), g = socket({ peerId: 1, role: 'guest', code });
  const room = new RoomRelay({ getWebSockets: () => [h, g] }, {});
  await room.webSocketMessage(g, JSON.stringify({ t: 'hello', name: big }));
  assert.equal(h.sent.length, 0);
  await room.webSocketMessage(g, JSON.stringify({ t: 'hello', name: 'Pal' }));
  assert.equal(h.sent.length, 1);
  await room.webSocketMessage(h, JSON.stringify({ to: 1, m: { t: 'snap', big } }));
  assert.equal(g.sent.length, 1);
});
