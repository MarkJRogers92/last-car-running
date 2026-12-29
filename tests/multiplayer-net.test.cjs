'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../dist/world.js');
const Net = require('../dist/net.js');

/**
 * Minimal in-process relay implementing the exact wire contract of
 * relay/room.js and relay/dev-relay.cjs with zero TCP sockets.
 */
function createMemoryRelay() {
  const rooms = new Map();
  let seq = 0;

  function makeSocketPair(room, peerId, role, code) {
    const serverListeners = { message: [], close: [] };
    const clientListeners = { open: [], message: [], close: [], error: [] };
    const emit = (map, type, ev) => {
      for (const fn of map[type].slice()) fn(ev);
    };

    const clientWs = {
      readyState: 1, // OPEN
      addEventListener(type, fn) {
        if (clientListeners[type]) clientListeners[type].push(fn);
      },
      removeEventListener(type, fn) {
        const list = clientListeners[type];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      send(raw) {
        if (clientWs.readyState !== 1) return;
        emit(serverListeners, 'message', { data: raw });
      },
      close(closeCode = 1000, reason = '') {
        if (clientWs.readyState === 3) return;
        clientWs.readyState = 3;
        emit(serverListeners, 'close', { code: closeCode, reason });
        emit(clientListeners, 'close', { code: closeCode, reason, wasClean: true });
      },
    };

    const peer = {
      peerId,
      role,
      code,
      closed: false,
      sendToClient(obj) {
        if (peer.closed || clientWs.readyState !== 1) return;
        emit(clientListeners, 'message', { data: JSON.stringify(obj) });
      },
      closeFromServer(closeCode = 1000, reason = '') {
        if (peer.closed) return;
        peer.closed = true;
        clientWs.readyState = 3;
        emit(clientListeners, 'close', { code: closeCode, reason, wasClean: true });
      },
    };

    serverListeners.message.push((ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (role === 'guest') {
        const host = room.get(0);
        if (host && !host.closed) host.sendToClient({ from: peerId, m: msg });
      } else if (role === 'host') {
        if (!msg || typeof msg !== 'object' || msg.m === undefined) return;
        const to = msg.to;
        if (to === undefined || to === null || to === '*') {
          for (const p of room.values()) {
            if (p.role === 'guest' && !p.closed) p.sendToClient(msg.m);
          }
        } else {
          const target = room.get(Number(to));
          if (target && target.role === 'guest' && !target.closed) target.sendToClient(msg.m);
        }
      }
    });

    serverListeners.close.push(() => {
      if (peer.closed) return;
      peer.closed = true;
      room.delete(peerId);
      if (role === 'host') {
        for (const g of Array.from(room.values())) {
          if (g.role !== 'guest' || g.closed) continue;
          g.sendToClient({ sys: 'host_left' });
          g.closeFromServer(4000, 'Host disconnected');
          room.delete(g.peerId);
        }
        rooms.delete(code);
      } else {
        const host = room.get(0);
        if (host && !host.closed) host.sendToClient({ sys: 'peer_leave', peerId });
      }
    });

    // Deliver open + welcome synchronously via microtask so listeners attach cleanly.
    queueMicrotask(() => {
      if (clientWs.readyState !== 1) return;
      emit(clientListeners, 'open', {});
      peer.sendToClient({ sys: 'welcome', peerId, role, code });
      if (role === 'guest') {
        const host = room.get(0);
        if (host && !host.closed) host.sendToClient({ sys: 'peer_join', peerId });
      }
    });

    return { clientWs, peer };
  }

  return {
    createRoom() {
      const code = `RM${String(++seq).padStart(2, '2')}`;
      return { code };
    },
    connect({ code, role }) {
      const upper = String(code || '').toUpperCase();
      if (role === 'create') {
        const room = rooms.get(upper) || new Map();
        if (room.has(0)) throw new Error('Room already has host');
        rooms.set(upper, room);
        const { clientWs, peer } = makeSocketPair(room, 0, 'host', upper);
        room.set(0, peer);
        return clientWs;
      }
      if (role === 'join') {
        const room = rooms.get(upper);
        const host = room && room.get(0);
        if (!host || host.closed) {
          const fakeClosed = {
            readyState: 3,
            addEventListener(type, fn) {
              if (type === 'close') queueMicrotask(() => fn({ code: 4004, reason: 'No active host', wasClean: true }));
            },
            removeEventListener() {},
            send() {},
            close() {},
          };
          return fakeClosed;
        }
        let peerId = -1;
        for (let id = 1; id <= 3; id++) {
          if (!room.has(id)) { peerId = id; break; }
        }
        if (peerId === -1) {
          return {
            readyState: 3,
            addEventListener(type, fn) {
              if (type === 'close') queueMicrotask(() => fn({ code: 4001, reason: 'Room full', wasClean: true }));
            },
            removeEventListener() {},
            send() {},
            close() {},
          };
        }
        const { clientWs, peer } = makeSocketPair(room, peerId, 'guest', upper);
        room.set(peerId, peer);
        return clientWs;
      }
      throw new Error(`Unknown role: ${role}`);
    },
  };
}

async function flushMicrotasks(turns = 6) {
  for (let i = 0; i < turns; i++) await new Promise((r) => queueMicrotask(r));
}

test('generic future-field round-trip preserves overcharge, reattaches spec, and rounds floats', () => {
  const src = W.create(0, 'mall', 'classic', 'full');
  src.humans = [0, 1];
  src.night = { wrecks: [{ x: 10, y: 20, a: 0.5, type: 0 }], collapsed: ['west'] };
  src.panels = true;
  src.shows = { seed: 99, next: 12, rest: 40, count: 1 };
  src.show = { kind: 'bowl', from: 1, at: 5, x: 100, y: 200, r: 64 };
  W.setupMatch(src, 6, 3, true);

  src.cars[0].overcharge = 4.25;
  src.cars[0].futureFlag = 'build-95';
  src.cars[0].x = 123.4567;
  src.cars[0].y = -45.6789;
  src.cars[0].vx = 12.344;
  src.cars[0].vy = -0.001;
  src.cars[0].z = 1.236;
  src.cars[0].vz = 9.876;
  src.cars[0].a = 1.5708;
  src.cars[0].av = 0.336;
  src.cars[0].boost = 88.888;
  src.cars[0].energy = 44.444;
  src.cars[0].hp = 91.119;
  src.hulks.push({ x: 300, y: 400, z: 0, a: 1.2, type: 2 });

  const encodedCar = Net.encodeCar(src.cars[0]);
  assert.equal(encodedCar.spec, undefined);
  assert.equal(encodedCar.overcharge, 4.25);
  assert.equal(encodedCar.futureFlag, 'build-95');
  assert.equal(encodedCar.x, 123.46);
  assert.equal(encodedCar.y, -45.68);
  assert.equal(encodedCar.vx, 12.34);
  assert.ok(Object.is(encodedCar.vy, 0));
  assert.equal(encodedCar.z, 1.24);
  assert.equal(encodedCar.vz, 9.88);
  assert.equal(encodedCar.a, 1.57);
  assert.equal(encodedCar.av, 0.34);
  assert.equal(encodedCar.boost, 88.89);
  assert.equal(encodedCar.energy, 44.44);
  assert.equal(encodedCar.hp, 91.12);

  const decodedCar = Net.decodeCar(encodedCar, W.GARAGE);
  assert.equal(decodedCar.spec, W.GARAGE[src.cars[0].type]);
  assert.equal(decodedCar.overcharge, 4.25);

  const snap = Net.encodeSnap(src, { tick: 7, ack: 3, lastSentEid: 0 });
  const dst = W.create(0, 'mall', 'classic', 'full');
  dst.humans = [0, 1];
  W.setupMatch(dst, 6, 3, true);

  Net.applySnap(dst, snap, W.GARAGE);

  assert.equal(dst.cars[0].overcharge, 4.25);
  assert.equal(dst.cars[0].futureFlag, 'build-95');
  assert.equal(dst.cars[0].spec, W.GARAGE[dst.cars[0].type]);
  assert.equal(dst.cars[0].x, 123.46);
  assert.equal(dst.hulks.length, 1);
  assert.deepEqual(dst.night.collapsed, ['west']);
  assert.equal(dst.panels, true);
  assert.deepEqual(dst.shows, { seed: 99, next: 12, rest: 40, count: 1 });
  assert.deepEqual(dst.show, { kind: 'bowl', from: 1, at: 5, x: 100, y: 200, r: 64 });
});

test('dirty prop delta sends only damaged crate and strips static matchRules spots/fresh and car spec', () => {
  const host = W.create(0, 'mall', 'classic', 'full');
  host.humans = [0, 1];
  W.setupMatch(host, 6, 3, true);
  assert.ok(host.props.length > 50, 'full mall map should have many static props');

  const crateIdx = host.props.findIndex((p) => p.kind === 'crate');
  assert.ok(crateIdx >= 0);
  W.hitProp(host, host.props[crateIdx], 5, 0, 0);

  const snap = Net.encodeSnap(host, { tick: 1, ack: 0, lastSentEid: 0 });
  assert.equal(snap.props.length, 1);
  assert.equal(snap.props[0].i, crateIdx);
  assert.equal(snap.props[0].hp, host.props[crateIdx].hp);
  assert.equal(snap.props[0].broken, false);
  assert.equal(snap.rules.spots, undefined);
  assert.equal(snap.rules.fresh, undefined);
  for (const c of snap.cars) assert.equal(c.spec, undefined);

  const guest = W.create(0, 'mall', 'classic', 'full');
  guest.humans = [0, 1];
  W.setupMatch(guest, 6, 3, true);
  const propsRef = guest.props;
  const spotsRef = guest.matchRules.spots;
  const freshRef = guest.matchRules.fresh;

  Net.applySnap(guest, snap, W.GARAGE);
  assert.equal(guest.props, propsRef);
  assert.equal(guest.matchRules.spots, spotsRef);
  assert.equal(guest.matchRules.fresh, freshRef);
  assert.equal(guest.props[crateIdx].hp, host.props[crateIdx].hp);
  assert.equal(guest.props[crateIdx].broken, false);

  // Breaking the crate updates broken + brokenAt
  host.time = 12.5;
  W.hitProp(host, host.props[crateIdx], 999, 0, 0);
  const snap2 = Net.encodeSnap(host, { tick: 2, ack: 1, lastSentEid: 0 });
  Net.applySnap(guest, snap2, W.GARAGE);
  assert.equal(guest.props, propsRef);
  assert.equal(guest.props[crateIdx].broken, true);
  assert.equal(guest.props[crateIdx].brokenAt, 12.5);
  // Empty zones/strikes/metalDebris arrays must encode and clear stale guest entries
  const emptyHost = W.create(0, 'mall', 'classic', 'compact');
  emptyHost.humans = [0, 1];
  emptyHost.zones = [];
  emptyHost.strikes = [];
  emptyHost.metalDebris = [];
  const emptySnap = Net.encodeSnap(emptyHost, { tick: 3, ack: 1, lastSentEid: 0 });
  assert.deepEqual(emptySnap.zones, []);
  assert.deepEqual(emptySnap.strikes, []);
  assert.deepEqual(emptySnap.metalDebris, []);
  const staleGuest = W.create(0, 'mall', 'classic', 'compact');
  staleGuest.zones = [{ x: 1, y: 2, r: 30 }];
  staleGuest.strikes = [{ x: 1, y: 2, at: 5 }];
  staleGuest.metalDebris = [{ x: 1, y: 2 }];
  Net.applySnap(staleGuest, emptySnap, W.GARAGE);
  assert.deepEqual(staleGuest.zones, []);
  assert.deepEqual(staleGuest.strikes, []);
  assert.deepEqual(staleGuest.metalDebris, []);
});

test('build-version mismatch rejects guest without adding to roster and fires onMismatch', async () => {
  const relay = createMemoryRelay();
  let mismatchPayload = null;
  let lobbyUpdates = 0;

  const host = Net.createSession({
    relay,
    build: 91,
    name: 'Host',
    car: 0,
    onLobby() { lobbyUpdates++; },
  });
  const { code } = await host.createRoom();
  await flushMicrotasks();

  const guest = Net.createSession({
    relay,
    build: 90,
    name: 'OldGuest',
    car: 1,
    token: 'old-tok',
    onMismatch(info) { mismatchPayload = info; },
  });
  await guest.joinRoom(code);
  await flushMicrotasks();

  assert.deepEqual(mismatchPayload, { hostBuild: 91, guestBuild: 90 });
  assert.equal(host.getPlayers().length, 1);
  assert.equal(host.getPlayers()[0].peerId, 0);
  assert.equal(lobbyUpdates, 0);

  guest.close();
  await flushMicrotasks();
  assert.equal(host.getPlayers().length, 1);
  host.close();
});

test('guest disconnect triggers AI takeover, token reconnect within 15s restores control, and expiry after 15s locks AI', async () => {
  const relay = createMemoryRelay();
  let clock = 1000;
  const now = () => clock;
  const statuses = [];

  const host = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'Host',
    car: 0,
    onPeerStatus(info) { statuses.push({ peerId: info.peerId, seatId: info.seatId, status: info.status }); },
  });
  const { code } = await host.createRoom();
  await flushMicrotasks();

  const g1 = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'Guest1',
    car: 1,
    token: 'tok-guest-1',
  });
  await g1.joinRoom(code);
  await flushMicrotasks();

  assert.equal(host.getPlayers().length, 2);
  host.startMatch({ seed: 413, arena: 'mall', size: 'compact', gridCount: 4, returns: 1, skill: 'normal', humans: [0, 1] });
  await flushMicrotasks();

  // Mid-match disconnect -> immediate AI takeover
  g1.close();
  await flushMicrotasks();
  let seat1 = host.getPlayers().find((p) => p.seatId === 1);
  assert.ok(seat1);
  assert.equal(seat1.connected, false);
  assert.equal(seat1.aiTakeover, true);
  assert.equal(host.isAiTakeover(1), true);

  // Wrong token cannot reclaim seat 1
  const impostor = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'Impostor',
    car: 2,
    token: 'wrong-token',
  });
  await impostor.joinRoom(code);
  await flushMicrotasks();
  assert.equal(host.isAiTakeover(1), true);
  impostor.close();
  await flushMicrotasks();

  // Reconnect with matching token at +5s restores human control
  clock += 5000;
  const g1Re = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'Guest1',
    car: 1,
    token: 'tok-guest-1',
  });
  await g1Re.joinRoom(code);
  await flushMicrotasks();
  seat1 = host.getPlayers().find((p) => p.seatId === 1);
  assert.equal(seat1.connected, true);
  assert.equal(seat1.aiTakeover, false);
  assert.equal(host.isAiTakeover(1), false);
  assert.equal(g1Re.getLocalId(), 1);

  // Disconnect again and advance past +15s window -> token cleared, seat stays AI permanently
  g1Re.close();
  await flushMicrotasks();
  assert.equal(host.isAiTakeover(1), true);

  clock += 15000;
  const g1Late = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'Guest1',
    car: 1,
    token: 'tok-guest-1',
  });
  await g1Late.joinRoom(code);
  await flushMicrotasks();
  seat1 = host.getPlayers().find((p) => p.seatId === 1);
  assert.equal(seat1.connected, false);
  assert.equal(seat1.aiTakeover, true);
  assert.equal(host.isAiTakeover(1), true);
  assert.ok(statuses.some((e) => e.status === 'ai_takeover'));
  assert.ok(statuses.some((e) => e.status === 'reconnected'));
  assert.ok(statuses.some((e) => e.status === 'expired'));

  g1Late.close();
  host.close();
});

test('rollback/replay converges via W.step(), blends 20-unit error, snaps 90-unit error, interpolates remotes, and dedupes eids', () => {
  let clock = 0;
  const now = () => clock;
  const seenEvents = [];
  const seenImpacts = [];

  const guest = Net.createSession({
    now,
    build: 90,
    world: W,
    onEvents(evs) { seenEvents.push(...evs); },
    onImpacts(imps) { seenImpacts.push(...imps); },
  });
  guest.setLocalId(1);

  // Build matching authoritative & guest states with clear lane for car 1
  const hostState = W.create(0, 'mall', 'classic', 'compact');
  hostState.humans = [0, 1];
  hostState.props = [];
  hostState.cars[1].x = 900;
  hostState.cars[1].y = 465;
  hostState.cars[1].a = 0;
  hostState.cars[1].vx = 0;
  hostState.cars[1].vy = 0;

  const guestState = W.create(0, 'mall', 'classic', 'compact');
  guestState.humans = [0, 1];
  guestState.props = [];
  guestState.cars[1].x = 900;
  guestState.cars[1].y = 465;
  guestState.cars[1].a = 0;
  guestState.cars[1].vx = 0;
  guestState.cars[1].vy = 0;

  // Step host for 2 ticks with gas:1; guest predicts 4 ticks with gas:1
  const driveIn = { gas: 1, steer: 0 };
  for (let i = 0; i < 2; i++) W.step(hostState, { 0: {}, 1: driveIn }, 1 / 60);
  for (let i = 0; i < 4; i++) guest.predictStep(guestState, driveIn, 1 / 60, { send: false });

  // First baseline snap (primes hasSnapped + eid=1,2)
  hostState.events = [{ type: 'fire', car: 0, x: 1, y: 2, eid: 1 }];
  const baseImp = [{ target: 2, by: 0, amount: 4, eid: 2 }];
  const snap1 = Net.encodeSnap(hostState, { tick: 2, ack: 2, lastSentEid: 0, imp: baseImp });
  const r1 = guest.reconcile(guestState, snap1);
  assert.equal(r1.snapped, false);
  assert.equal(r1.replayed, 2);
  assert.deepEqual(seenEvents.map((e) => e.eid), [1]);
  assert.deepEqual(seenImpacts.map((i) => i.eid), [2]);

  // Reconcile with +20 unit offset on host & duplicate eid 1,2 plus new eid 3
  const expectedBeforeOffset = guestState.cars[1].x;
  hostState.cars[1].x += 20;
  hostState.events.push({ type: 'fire', car: 1, x: 3, y: 4, eid: 3 });
  clock = 50;
  const snap2 = Net.encodeSnap(hostState, { tick: 4, ack: 2, lastSentEid: 0, imp: [{ target: 2, by: 0, amount: 4, eid: 2 }] });
  const r2 = guest.reconcile(guestState, snap2);
  assert.equal(r2.snapped, false);
  assert.ok(r2.error > 15 && r2.error < 25, `expected ~20 unit error, got ${r2.error}`);
  assert.ok(r2.blend.x < -15 && r2.blend.x > -25, `expected ~-20 blend offset, got ${r2.blend.x}`);
  assert.ok(Math.abs(guestState.cars[1].x - (expectedBeforeOffset + 20)) < 1, 'guest state should converge to authoritative + replayed pose');
  // Duplicate eids 1 & 2 suppressed; only eid 3 fires
  assert.deepEqual(seenEvents.map((e) => e.eid), [1, 3]);
  assert.deepEqual(seenImpacts.map((i) => i.eid), [2]);

  // Blend decays smoothly over 80 ms
  clock = 90; // +40 ms into 80 ms blend
  const midBlend = guest.getErrorOffset();
  assert.ok(Math.abs(midBlend.x - r2.blend.x * 0.5) < 0.5, `expected ~half blend at 40ms, got ${midBlend.x}`);
  clock = 130; // +80 ms -> fully blended
  assert.equal(guest.getErrorOffset().x, 0);

  // Offset +90 units snaps immediately
  hostState.cars[1].x += 90;
  const snap3 = Net.encodeSnap(hostState, { tick: 6, ack: 2, lastSentEid: 3 });
  const r3 = guest.reconcile(guestState, snap3);
  assert.equal(r3.snapped, true);
  assert.equal(r3.blend.x, 0);
  assert.equal(guest.getErrorOffset().x, 0);

  // Remote interpolation buffer (3 snapshots, 90 ms delay, snap > 250 units)
  const interpGuest = Net.createSession({ now, build: 90, world: W, interpDelayMs: 90, snapThreshold: 250 });
  const makeRemoteSnap = (x, time) => {
    const s = W.create(0, 'mall', 'classic', 'compact');
    s.humans = [0, 1];
    s.time = time;
    s.cars[0].x = x;
    return Net.encodeSnap(s, { tick: Math.round(time * 60), ack: 0, lastSentEid: 0 });
  };
  clock = 1000;
  interpGuest.pushRemoteSnap(makeRemoteSnap(100, 0));
  clock = 1050;
  interpGuest.pushRemoteSnap(makeRemoteSnap(200, 0.05));
  clock = 1100;
  interpGuest.pushRemoteSnap(makeRemoteSnap(250, 0.1));
  // At now=1115, targetTime = 1115 - 90 = 1025 -> halfway between 1000 (x=100) and 1050 (x=200)
  const lerpCars = interpGuest.getInterpolatedCars(1115);
  assert.ok(Math.abs(lerpCars[0].x - 150) < 0.01, `expected interpolated x=150, got ${lerpCars[0].x}`);

  // Displacement > 250 units snaps immediately instead of lerping
  clock = 1150;
  interpGuest.pushRemoteSnap(makeRemoteSnap(600, 0.15)); // 250 -> 600 (+350 > 250)
  const snapCars = interpGuest.getInterpolatedCars(1215); // targetTime = 1125 between 1100 (250) and 1150 (600)
  assert.equal(snapCars[0].x, 600);
});

test('input throttle sends ~20 Hz steady, flushes discrete button edge immediately, and caps at 30 msgs/sec', async () => {
  const relay = createMemoryRelay();
  let clock = 0;
  const now = () => clock;
  const received = [];

  const host = Net.createSession({
    relay,
    now,
    build: 90,
    onInput(peerId, msg) { received.push({ t: clock, peerId, ...msg }); },
  });
  const { code } = await host.createRoom();
  await flushMicrotasks();

  const guest = Net.createSession({ relay, now, build: 90, token: 'throttle-tok' });
  await guest.joinRoom(code);
  await flushMicrotasks();

  // 60 steady steering updates across 1 second
  for (let i = 0; i < 60; i++) {
    clock = (i * 1000) / 60;
    guest.sendInput({ gas: 1, steer: i % 2 ? 1 : -1 });
  }
  await flushMicrotasks();
  assert.ok(received.length >= 19 && received.length <= 21, `expected ~20 steady msgs/sec, got ${received.length}`);

  // Discrete button edge flushes immediately (10 ms after prior steady send)
  received.length = 0;
  clock = 2000;
  guest.sendInput({ gas: 1, steer: 0 });
  await flushMicrotasks();
  assert.equal(received.length, 1);

  clock = 2010;
  guest.sendInput({ gas: 1, steer: 0, fire: true });
  await flushMicrotasks();
  assert.equal(received.length, 2, 'discrete fire edge should flush immediately');
  assert.equal(received[1].input.fire, true);

  // Falling discrete edge clears immediately too
  clock = 2020;
  guest.sendInput({ gas: 1, steer: 0, fire: false });
  await flushMicrotasks();
  assert.equal(received.length, 3, 'falling discrete edge should flush immediately');
  assert.equal(received[2].input.fire, false);

  // Explicit flushInput bypasses steady interval for idle clear (respecting 30 Hz cap)
  clock = 2030;
  guest.sendInput({ gas: 0, steer: 0, fire: false });
  guest.flushInput();
  await flushMicrotasks();
  assert.equal(received.length, 4, 'flushInput should send idle state immediately');
  assert.equal(received[3].input.gas, 0);

  // Spam 60 discrete button toggles across 1 second -> hard cap <= 30 msgs/sec
  received.length = 0;
  clock = 4000;
  for (let i = 0; i < 60; i++) {
    clock = 4000 + (i * 1000) / 60;
    guest.sendInput({ gas: 1, steer: 0, fire: i % 2 === 0 });
  }
  await flushMicrotasks();
  assert.ok(received.length <= 30, `expected hard cap <= 30 msgs/sec, got ${received.length}`);

  guest.close();
  host.close();
});

// A host and a guest on the same board, joined by the in-process relay.
async function pair(arena = 'pier', opts = {}) {
  const relay = createMemoryRelay();
  const wire = [];
  const listen = { ...relay, connect(o) {
    const ws = relay.connect(o);
    if (o.role === 'create') { const send = ws.send; ws.send = (raw) => { wire.push(raw); send(raw); }; }
    return ws;
  } };
  const make = () => {
    const s = W.create(0, arena, 'classic', 'full');
    s.humans = [0, 1];
    s.seed = 99;
    if (opts.weather) s.element = W.Weather.element(arena, s.hour);
    W.stockArena(s);
    W.setupMatch(s, 6, 0, true);
    s.panels = true;
    return s;
  };
  const events = [];
  const host = Net.createSession({ relay: listen, now: opts.now, name: 'Host', car: 0, onHorn: opts.onHorn });
  const { code } = await host.createRoom();
  await flushMicrotasks();
  const guest = Net.createSession({ relay, now: opts.now, name: 'Pal', car: 1, token: 'pal', onEvents: (list) => events.push(...list) });
  await guest.joinRoom(code);
  await flushMicrotasks();
  const h = make(), g = make();
  host.startMatch({});
  guest.attachState(g);
  const snaps = () => wire.map((raw) => JSON.parse(raw)).filter((q) => q.m?.t === 'snap').map((q) => q.m);
  return { relay, code, host, guest, h, g, events, wire, snaps, send: () => { host.broadcastSnap(h, { ev: h.events, imp: [] }); h.events = []; } };
}

test('a guest learns the crown, the final two, spent supplies and the weather', async () => {
  const q = await pair('pier', { weather: true });
  const { h, g } = q;
  h.crown = { id: 3, span: 15, end: 40 };
  h.duel = { id: 2, at: 30 };
  h.pickups[0].ready = Infinity;
  h.time = 47;
  h.weather = W.Weather.weather(h);
  q.send();
  assert.deepEqual(g.crown, { id: 3, span: 15, end: 40 });
  assert.deepEqual(g.duel, { id: 2, at: 30 });
  assert.equal(g.pickups[0].ready, Infinity, 'a supply that is gone stays gone');
  assert.deepEqual(g.weather, h.weather);
  delete h.crown;
  delete h.duel;
  q.send();
  assert.equal(g.crown, undefined);
  assert.equal(g.duel, undefined);
  q.host.close();
});

test('cars and moving landmarks stay the same objects from one update to the next', async () => {
  const q = await pair('mall');
  const cars = q.g.cars.slice(), hazards = q.g.hazards.slice();
  assert.ok(hazards.length, 'the mall has a tram');
  q.h.cars[2].x += 40;
  q.h.cars[2].burning = 2;
  q.h.hazards[0].cx += 25;
  q.send();
  q.g.cars.forEach((c, i) => assert.equal(c, cars[i]));
  q.g.hazards.forEach((c, i) => assert.equal(c, hazards[i]));
  assert.equal(q.g.cars[2].burning, 2);
  assert.ok(Math.abs(q.g.attraction.x - q.h.attraction.x) < 0.01, 'the map marker follows the tram');
  delete q.h.cars[2].burning;
  q.send();
  assert.equal(q.g.cars[2].burning, undefined, 'a state that ended is cleared');
  q.host.close();
});

test('unchanged lists are sent once, and a returning friend gets them all again', async () => {
  const q = await pair('pier');
  q.h.metalDebris = [{ x: 1.23456789, y: 2, z: 0 }];
  q.send();
  q.h.time += 0.05;
  q.send();
  const [first, second] = q.snaps();
  assert.equal(first.metalDebris[0].x, 1.235, 'no needless decimals');
  assert.equal(second.metalDebris, undefined);
  assert.ok(second.same.includes('metalDebris') && second.same.includes('pickups'));
  assert.ok(JSON.stringify(second).length < JSON.stringify(first).length);

  // A guess the guest got wrong is still put right by an unchanged list.
  q.g.metalDebris = [];
  q.g.pickups[0].ready = 999;
  q.send();
  assert.equal(q.g.metalDebris.length, 1);
  assert.equal(q.g.pickups[0].ready, q.h.pickups[0].ready);

  q.guest.close();
  await flushMicrotasks();
  const back = Net.createSession({ relay: q.relay, name: 'Pal', car: 1, token: 'pal' });
  await back.joinRoom(q.code);
  await flushMicrotasks();
  q.send();
  assert.equal(q.snaps().at(-1).metalDebris.length, 1, 'whoever is back has none of them yet');
  back.close();
  q.host.close();
});

test('updates stay small enough for a home connection, and every numbered event arrives', async () => {
  const q = await pair('pier', { weather: true });
  let heard = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const held = q.h.events;
    q.h.events = [];
    W.step(q.h, { 0: { gas: 1, fire: true }, 1: { gas: 1, left: true } }, 1 / 60, () => {});
    for (const e of q.h.events) assert.ok(Number.isInteger(e.eid), `${e.type} has a number`);
    heard += q.h.events.length;
    q.h.events = held.concat(q.h.events);
    if (i % 3 === 2) q.send();
  }
  assert.equal(q.events.length, heard);
  const sizes = q.wire.filter((raw) => raw.includes('"t":"snap"')).map((raw) => raw.length);
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  assert.ok(mean < 16000, `an update averages ${Math.round(mean)} bytes`);
  q.host.close();
});

test('a friend who rejoins is listened to again from their first press', async () => {
  const q = await pair();
  for (let i = 0; i < 40; i++) q.guest.predictStep(q.g, { gas: 1, steer: 0 }, 1 / 60);
  q.guest.flushInput();
  assert.ok(q.host.getGuestAcks()[1] > 20);
  // The relay has not noticed the lost line yet, so the old seat still looks taken.
  const back = Net.createSession({ relay: q.relay, name: 'Pal', car: 1, token: 'pal' });
  await back.joinRoom(q.code);
  await flushMicrotasks();
  assert.equal(back.getLocalId(), 1);
  assert.equal(q.host.getPlayers().length, 2);
  assert.equal(q.host.getGuestAcks()[1], 0, 'their page counts from the start');
  back.attachState(q.g);
  for (let i = 0; i < 4; i++) back.predictStep(q.g, { gas: 1, steer: 0 }, 1 / 60);
  back.flushInput();
  assert.equal(q.host.getGuestAcks()[1], 4);
  q.guest.close();
  await flushMicrotasks();
  assert.equal(q.host.isAiTakeover(1), false, 'the old line closing late changes nothing');
  back.close();
  q.host.close();
});

test('nothing a friend sends can break the host\'s match', async () => {
  const q = await pair();
  const line = q.relay.connect({ code: q.code, role: 'join' });
  await flushMicrotasks();
  const send = (m) => line.send(typeof m === 'string' ? m : JSON.stringify(m));
  q.host.endMatch({});
  const build = Number(require('node:fs').readFileSync(require.resolve('../dist/index.html'), 'utf8').match(/BUILD (\d+)/)[1]);
  for (let i = 0; i < 3; i++) send({ t: 'hello', build, name: 'Odd' });
  assert.deepEqual(q.host.getPlayers().map((p) => p.seatId), [0, 1, 2], 'one seat for each friend');
  for (const bad of ['{"steer":"x","gas":1e999,"fire":"yes","__proto__":{"boost":true},"hp":500}', '[]', '"go"', 'null']) {
    send(`{"t":"inp","seq":1,"input":${bad}}`);
    const input = q.host.getGuestInputs()[2];
    assert.deepEqual([input.steer, input.gas, input.fire, input.boost, input.hp], [0, 0, false, false, undefined]);
    q.h.humans = [0, 1, 2];
    for (let i = 0; i < 5; i++) W.step(q.h, q.host.getGuestInputs(), 1 / 60);
  }
  send({ t: 'inp', seq: 2, input: { steer: -9, gas: 40, weapon: 'seeker', weaponRev: 3 } });
  const input = q.host.getGuestInputs()[2];
  assert.deepEqual([input.steer, input.gas, input.weapon, input.weaponRev], [-1, 1, 'seeker', 3]);
  for (const c of q.h.cars) assert.ok(Number.isFinite(c.x + c.y + c.vx + c.vy), 'car ' + c.id);
  q.host.close();
});

test('a quick tap that starts and ends between two steps still counts, once', async () => {
  const q = await pair();
  q.guest.sendInput({ fire: true });
  q.guest.sendInput({ fire: false });
  assert.equal(q.host.getGuestInputs()[1].fire, true);
  assert.equal(q.host.getGuestInputs()[1].fire, false);
  q.guest.sendInput({ fire: true });
  assert.equal(q.host.getGuestInputs()[1].fire, true);
  assert.equal(q.host.getGuestInputs()[1].fire, true, 'a held button stays held');
  q.host.close();
});

test('a closed line is reported with its reason, unless this side hung up', async () => {
  const relay = createMemoryRelay();
  const heard = [];
  const lost = Net.createSession({ relay, name: 'Pal', car: 0, onClose: (e) => heard.push(e.code) });
  await lost.joinRoom('ZZZZ');
  await flushMicrotasks();
  assert.deepEqual(heard, [4004]);
  const host = Net.createSession({ relay, name: 'Host', car: 0, onClose: () => heard.push('host') });
  await host.createRoom();
  await flushMicrotasks();
  host.close();
  await flushMicrotasks();
  assert.deepEqual(heard, [4004]);
});

test('one second of silence cancels gas and fire, including pending taps, without starting a bot', async () => {
  let clock = 0;
  const q = await pair('mall', { now: () => clock });
  q.guest.sendInput({ gas: 1, fire: true });
  assert.equal(q.host.getGuestInputs()[1].gas, 1);
  clock = 999;
  q.guest.sendInput({ gas: 1, fire: true, mine: true });
  clock += 1000;
  const idle = q.host.getGuestInputs()[1];
  assert.deepEqual([idle.gas, idle.fire, idle.mine], [0, false, false]);
  assert.equal(q.host.isAiTakeover(1), false);
  q.guest.sendInput({ gas: -1 });
  assert.equal(q.host.getGuestInputs()[1].gas, -1);
  q.host.close();
});

test('away beats the input cap, gives the bot the wheel, and discards buffered controls', async () => {
  let clock = 0;
  const q = await pair('mall', { now: () => clock });
  for (let i = 0; i < 32; i++) q.guest.sendInput({ gas: 1, fire: !!(i % 2) });
  assert.equal(q.host.getGuestAcks()[1], 30);
  q.guest.sendAway();
  assert.equal(q.host.isAiTakeover(1), true);
  clock = 1200;
  q.guest.tick();
  const c = q.h.cars[1], x = c.x, y = c.y;
  for (let i = 0; i < 30; i++) W.step(q.h, q.host.getGuestInputs(), 1 / 60);
  assert.ok(Math.hypot(c.x - x, c.y - y) > 1, 'the bot actually drives the car');
  assert.equal(q.host.isAiTakeover(1), true);
  q.guest.sendInput({ gas: -1 });
  assert.equal(q.host.isAiTakeover(1), false);
  const back = q.host.getGuestInputs()[1];
  assert.deepEqual([back.gas, back.fire], [-1, false]);
  q.host.close();
});

test('late arrivals wait outside the roster and get real seats in the next round', async () => {
  const q = await pair();
  const late = (name) => {
    const events = [];
    const client = Net.createSession({ relay: q.relay, name, onQueued: () => events.push('queued'),
      onLobby: m => events.push(['lobby', m.players.find(p => p.seatId === m.localId)?.name]),
      onMatchInit: m => events.push(['start', m.localId]), onMatchEnd: () => events.push('end'),
      onClose: e => events.push(e.code) });
    return { client, events };
  };
  const leaver = late('Gone'), bob = late('Bob'), ann = late('Ann'), extra = late('Extra');
  for (const p of [leaver, bob, extra]) await p.client.joinRoom(q.code);
  await flushMicrotasks();
  assert.deepEqual(extra.events, [4001]);
  leaver.client.close();
  await ann.client.joinRoom(q.code);
  await flushMicrotasks();
  q.host.updateSettings({ grid: 6 });
  assert.deepEqual(bob.events, ['queued']);
  assert.deepEqual(ann.events, ['queued']);
  q.host.endMatch({ winner: 0 });
  assert.deepEqual(bob.events, ['queued', ['lobby', 'Bob']]);
  assert.deepEqual(ann.events, ['queued', ['lobby', 'Ann']]);
  bob.client.sendProfile({ ready: true });
  assert.equal(q.host.getPlayers().find(p => p.name === 'Bob').ready, true);
  assert.equal(q.host.getPlayers().some(p => p.name === 'Gone'), false);
  q.host.startMatch({});
  for (const p of [bob, ann]) assert.deepEqual(p.events.at(-1), ['start', p.client.getLocalId()]);
  q.host.close();
});

test('a closing match socket can recover before the old close handshake finishes', async () => {
  const q = await pair('mall');
  let socket, tries = 0, restored = 0;
  const relay = { ...q.relay, connect(opts) {
    tries++;
    return socket = q.relay.connect(opts);
  } };
  q.guest.close();
  const guest = Net.createSession({ relay, name: 'Pal', token: 'pal', onReconnected: () => restored++ });
  await guest.joinRoom(q.code);
  await flushMicrotasks();
  const old = socket;
  old.readyState = 2; // CLOSING, but the relay may take seconds to confirm it.
  guest.tick();
  await flushMicrotasks();
  assert.equal(tries, 2);
  assert.equal(restored, 1);
  assert.equal(guest.getLocalId(), 1);
  old.close();
  guest.sendInput({ gas: 1 });
  assert.equal(q.host.getGuestInputs()[1].gas, 1);
  guest.close();
  q.host.close();
});

test('after a host outage, reused relay numbers cannot steal another returning driver’s controls', async () => {
  let clock = 0;
  const relay = createMemoryRelay(), now = () => clock;
  const host = Net.createSession({ relay, now });
  const { code } = await host.createRoom();
  const guests = [];
  for (let id = 1; id <= 3; id++) {
    const guest = Net.createSession({ relay, now, name: 'Guest ' + id });
    guests.push(guest);
    await guest.joinRoom(code);
    await flushMicrotasks();
  }
  host.startMatch({});
  host.recover();
  await flushMicrotasks();
  // The relay has closed the old room. Guests retry in reverse order.
  clock = 1100;
  for (const g of [...guests].reverse()) { g.tick(); await flushMicrotasks(); }
  host.tick();
  assert.deepEqual(host.getPlayers().map(p => p.peerId), [0, 3, 2, 1]);
  for (const [i, g] of guests.entries()) {
    assert.equal(g.getLocalId(), i + 1);
    g.sendInput({ gas: (i + 1) / 4 });
  }
  const inputs = host.getGuestInputs();
  assert.deepEqual(guests.map((_, i) => inputs[i + 1]?.gas), [.25, .5, .75]);
  host.close();
});

// A room with a friend in it, lines that can be cut, and a clock that both pages follow.
async function openRoom(names = ['Pal']) {
  const relay = createMemoryRelay();
  const room = { relay, clock: 0, log: [], people: {} };
  const person = (name, role) => {
    const line = { socket: null, down: false };
    const say = (what) => room.log.push(`${name} ${what}`);
    const session = Net.createSession({
      now: () => room.clock, name, role, token: name.toLowerCase(), build: 1,
      relay: { ...relay, connect(opts) {
        if (line.down) throw new Error('offline');
        if (line.full) { // The relay has not noticed yet that the old line is gone.
          const shut = { readyState: 1, send() {}, close() {} };
          queueMicrotask(() => shut.onclose?.({ code: 4001, reason: 'Room full' }));
          return shut;
        }
        return (line.socket = relay.connect(opts));
      } },
      onReconnecting: () => say('reconnecting'),
      onReconnected: ({ inMatch }) => say(inMatch ? 'back in the match' : 'back in the room'),
      onClose: () => say('closed'),
      onHostLeft: () => say('told the host left'),
      onMatchInit: (m) => { room.people[name].init = m; },
      onEvents: (list) => room.people[name].events.push(...list.map((e) => e.type)),
    });
    return (room.people[name] = { session, line, events: [] });
  };
  room.join = async (name) => {
    const p = person(name, 'guest');
    await p.session.joinRoom(room.code);
    await flushMicrotasks();
    return p;
  };
  room.host = person('Mark', 'host');
  room.code = (await room.host.session.createRoom()).code;
  await flushMicrotasks();
  for (const name of names) await room.join(name);
  room.wait = async (seconds) => {
    for (let i = 0; i < seconds * 2; i++) {
      room.clock += 500;
      for (const p of Object.values(room.people)) p.session.tick();
      await flushMicrotasks();
    }
  };
  room.cut = async (name) => { room.people[name].line.socket.close(1006, 'blip'); await flushMicrotasks(); };
  room.roster = () => room.host.session.getPlayers().map((p) => p.name + (p.connected ? '' : ' away'));
  return room;
}

for (const phase of ['before the first round', 'between rounds']) {
  test(`a friend whose line drops ${phase} keeps their seat`, async () => {
    const room = await openRoom();
    const pal = room.people.Pal;
    if (phase === 'between rounds') { room.host.session.startMatch({}); room.host.session.endMatch({ winner: 0 }); }
    pal.session.sendProfile({ ready: true, car: 3 });
    pal.line.down = true;
    await room.cut('Pal');
    assert.deepEqual(room.roster(), ['Mark', 'Pal away']);
    await room.wait(5);
    pal.line.down = false;
    await room.wait(2);
    assert.deepEqual(room.roster(), ['Mark', 'Pal']);
    assert.deepEqual(room.log, ['Pal reconnecting', 'Pal back in the room']);
    const seat = room.host.session.getPlayers()[1];
    assert.deepEqual([seat.seatId, seat.ready, seat.car], [1, true, 3]);
    assert.equal(pal.session.getPlayers().length, 2);
  });

  test(`the room survives the host's line dropping ${phase}`, async () => {
    const room = await openRoom(['Pal', 'Ann']);
    if (phase === 'between rounds') { room.host.session.startMatch({}); room.host.session.endMatch({ winner: 0 }); }
    room.host.line.down = true;
    await room.cut('Mark');
    await room.wait(5);
    room.host.line.down = false;
    await room.wait(5);
    assert.deepEqual(room.roster(), ['Mark', 'Pal', 'Ann']);
    assert.equal(room.log.filter((l) => l.endsWith('back in the room')).length, 3);
    assert.equal(room.log.some((l) => /closed|left/.test(l)), false);
    room.host.session.startMatch({ settings: {} });
    await flushMicrotasks();
    assert.equal(room.people.Pal.init.localId, 1);
    assert.equal(room.people.Ann.init.localId, 2);
  });
}

test('a dropped friend is let go after fifteen seconds, and one who leaves is let go at once', async () => {
  const room = await openRoom(['Pal', 'Ann']);
  room.people.Pal.line.down = true;
  await room.cut('Pal');
  await room.wait(14);
  assert.deepEqual(room.roster(), ['Mark', 'Pal away', 'Ann']);
  await room.wait(2);
  assert.deepEqual(room.roster(), ['Mark', 'Ann']);
  assert.equal(room.log.at(-1), 'Pal closed');
  room.people.Ann.session.close();
  await flushMicrotasks();
  assert.deepEqual(room.roster(), ['Mark']);
});

test('a host who is gone for good is reported after fifteen seconds, and one who leaves at once', async () => {
  const gone = await openRoom();
  gone.host.line.down = true;
  await gone.cut('Mark');
  await gone.wait(14);
  assert.deepEqual(gone.log.filter((l) => l.startsWith('Pal')), ['Pal reconnecting']);
  await gone.wait(2);
  assert.equal(gone.log.includes('Pal closed') && gone.log.includes('Mark closed'), true);
  const left = await openRoom();
  left.host.session.close();
  await flushMicrotasks();
  assert.deepEqual(left.log, ['Pal told the host left']);
});

test('a round that starts while a friend is away has their car waiting, with nothing missed', async () => {
  const room = await openRoom();
  const { host } = room, pal = room.people.Pal;
  const play = (type, eid) => {
    host.session.broadcastSnap({ cars: [], events: [{ type, eid }] }, {});
    return flushMicrotasks();
  };
  host.session.startMatch({ round: 1 });
  await flushMicrotasks();
  await play('first', 40);
  host.session.endMatch({ winner: 0 });
  pal.line.down = true;
  await room.cut('Pal');
  host.session.startMatch({ round: 2 });
  assert.equal(host.session.getGuestInputs()[1], null, 'a bot drives until they are back');
  await room.wait(3);
  pal.line.down = false;
  await room.wait(2);
  assert.equal(room.log.at(-1), 'Pal back in the match');
  assert.equal(pal.init.round, 2);
  assert.equal(host.session.isAiTakeover(1), false);
  await play('second', 2);
  assert.deepEqual(pal.events, ['first', 'second'], 'a new round numbers its events from the start');
});

test('a friend who drops in a match that ends without them still has a seat afterwards', async () => {
  const room = await openRoom();
  room.host.session.startMatch({});
  await flushMicrotasks();
  room.people.Pal.line.down = true;
  await room.cut('Pal');
  await room.wait(3);
  room.host.session.endMatch({ winner: 0 });
  assert.deepEqual(room.roster(), ['Mark', 'Pal away']);
  room.people.Pal.line.down = false;
  await room.wait(2);
  assert.deepEqual(room.roster(), ['Mark', 'Pal']);
  assert.equal(room.log.at(-1), 'Pal back in the room');
  // Someone who left on purpose is not waited for.
  room.host.session.startMatch({});
  room.people.Pal.session.close();
  await flushMicrotasks();
  assert.deepEqual(room.roster(), ['Mark', 'Pal away']);
  room.host.session.endMatch({ winner: 0 });
  assert.deepEqual(room.roster(), ['Mark']);
});

test('a kept seat never locks out a friend the room has space for', async () => {
  const room = await openRoom(['Pal', 'Ann', 'Bob']);
  room.people.Pal.line.down = true;
  await room.cut('Pal');
  await room.join('Zed');
  assert.deepEqual(room.roster().sort(), ['Ann', 'Bob', 'Mark', 'Zed']);
});

test('Ready does not carry over from the last round', async () => {
  const room = await openRoom();
  const pal = room.people.Pal.session;
  pal.sendProfile({ ready: true });
  room.host.session.startMatch({});
  room.host.session.endMatch({ winner: 0 });
  await flushMicrotasks();
  pal.sendProfile({ car: 2 });
  assert.equal(room.host.session.getPlayers()[1].ready, false);
});

test('the room counts rounds won by the people in it, and a returning friend keeps their score', async () => {
  const room = await openRoom();
  const { host } = room, pal = room.people.Pal;
  const round = async (winner) => { host.session.startMatch({}); host.session.endMatch({ winner }); await flushMicrotasks(); };
  const score = (who = host) => who.session.getPlayers().map((p) => p.wins);
  await round(0);
  await round(1);
  await round(1);
  await round(null);
  await round(5);
  assert.deepEqual(score(), [1, 2]);
  assert.deepEqual(score(pal), [1, 2]);
  // A stand-in's win is nobody's.
  host.session.startMatch({});
  pal.session.sendAway();
  host.session.endMatch({ winner: 1 });
  assert.deepEqual(score(), [1, 2]);
  // Longer away than the seat is kept, but the key is the same.
  pal.line.down = true;
  await room.cut('Pal');
  await room.wait(20);
  assert.deepEqual(score(), [1]);
  await room.join('Ann');
  assert.deepEqual(score(), [1, 0]);
  await room.join('Pal');
  assert.deepEqual(room.host.session.getPlayers().map((p) => [p.name, p.wins]), [['Mark', 1], ['Ann', 0], ['Pal', 2]]);
});

test('a horn is one bare message a second, and only counts from a seated friend in a match', async () => {
  let clock = 0;
  const heard = [];
  const q = await pair('mall', { now: () => clock, onHorn: (seat) => heard.push(seat) });
  assert.equal(q.guest.sendHorn(), true);
  assert.equal(q.guest.sendHorn(), false);
  assert.deepEqual(heard, [1]);
  clock = 1000;
  assert.equal(q.guest.sendHorn(), true);
  assert.deepEqual(heard, [1, 1]);
  const stranger = q.relay.connect({ code: q.code, role: 'join' });
  await flushMicrotasks();
  stranger.send(JSON.stringify({ t: 'horn', car: 0, cue: 'wreck' }));
  assert.deepEqual(heard, [1, 1]);
  q.host.endMatch({});
  clock = 3000;
  q.guest.sendHorn();
  assert.deepEqual(heard, [1, 1]);
  q.host.close();
});

test('the line report covers the last minute, from both ends', async () => {
  let clock = 0;
  const q = await pair('mall', { now: () => clock });
  assert.deepEqual(q.guest.lineReport(), { rtt: null, gap: null, fix: null, reconnects: 0 });
  // Presses are confirmed 80 ms later. Updates come every 50 ms, except one after 400.
  const second = (late = 0) => {
    for (let i = 0; i < 20; i++) {
      q.guest.predictStep(q.g, { gas: 1, steer: 0 }, 1 / 60);
      const acked = q.host.getGuestAcks()[1];
      clock += 50 + (i === 0 ? late : 0);
      assert.ok(acked);
      q.send();
    }
  };
  for (let i = 0; i < 5; i++) second(i === 2 ? 350 : 0);
  const near = q.guest.lineReport();
  assert.deepEqual([near.gap.mid, near.gap.high, near.gap.worst], [50, 50, 400]);
  assert.deepEqual([near.rtt.mid, near.rtt.worst], [50, 400]);
  assert.ok(near.fix.worst >= near.fix.mid && Number.isFinite(near.fix.worst));
  assert.equal(q.host.lineReport().gap.mid, 50, 'the host measures how steadily friends are heard');
  assert.equal(q.host.lineReport().rtt, null);
  // A friend who goes silent for two seconds shows up, even once a stand-in has the car.
  clock += 1500;
  q.host.getGuestInputs();
  clock += 500;
  second();
  assert.equal(q.host.lineReport().gap.worst, 2050);
  // Looking at another tab is not a stall.
  q.guest.sendAway();
  clock += 9000;
  second();
  assert.equal(q.host.lineReport().gap.worst, 2050);
  // Coming back on the grid after a wreck is not a correction.
  q.h.cars[1].hp = 0;
  second();
  Object.assign(q.h.cars[1], { hp: 90, x: q.h.cars[1].x + 900 });
  second();
  assert.ok(q.guest.lineReport().fix.worst < 100, String(q.guest.lineReport().fix.worst));
  // A minute on, the bad moment has gone.
  for (let i = 0; i < 61; i++) second();
  assert.equal(q.guest.lineReport().gap.worst, 50);
  clock += 61000;
  assert.equal(q.guest.lineReport().gap, null);
  q.host.close();
});

test('a friend keeps trying while a full relay still holds their old line', async () => {
  for (const playing of [true, false]) {
    const room = await openRoom(['Pal', 'Ann', 'Bo']);
    const pal = room.people.Pal;
    if (playing) room.host.session.startMatch({});
    await flushMicrotasks();
    pal.line.full = true;
    await room.cut('Pal');
    await room.wait(4);
    assert.ok(!room.log.includes('Pal closed'));
    pal.line.full = false;
    await room.wait(2);
    assert.ok(room.log.includes(playing ? 'Pal back in the match' : 'Pal back in the room'), room.log.join());
    assert.deepEqual(room.roster(), ['Mark', 'Pal', 'Ann', 'Bo']);
  }
});

test('a made-up name cannot jam a seat or stop a round from ending', async () => {
  const bad = { t: 'hello', build: 1, token: 'x', name: { toString: 1 }, car: 1 };
  const room = await openRoom([]);
  const knock = async (msg) => {
    const ws = room.relay.connect({ code: room.code, role: 'join' });
    await flushMicrotasks();
    ws.send(JSON.stringify(msg));
    await flushMicrotasks();
    return ws;
  };
  // Seated, dropped and back under the same key with a name that is not one.
  const eve = await knock({ ...bad, name: 'Eve' });
  assert.deepEqual(room.roster(), ['Mark', 'Eve']);
  eve.close(1006, 'blip');
  await flushMicrotasks();
  (await knock(bad)).close(1006, 'blip');
  await flushMicrotasks();
  await room.wait(16);
  assert.deepEqual(room.roster(), ['Mark']);
  // The same from somebody waiting for the next round.
  room.host.session.startMatch({});
  await knock(bad);
  room.host.session.endMatch({ winner: 0 });
  assert.equal(room.roster().length, 2);
});
