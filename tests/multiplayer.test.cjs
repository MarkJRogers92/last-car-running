'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../dist/world.js');
const Net = require('../dist/net.js');
const Shows = require('../dist/shows.js');
const Collapse = require('../dist/collapse.js');
const Atlas = require('../dist/atlas.js');
const { createMemoryRelay } = require('../relay/dev-relay.cjs');

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await new Promise((r) => queueMicrotask(r));
  }
}

function buildArenaState(init) {
  const s = W.create(init.choices[0], init.arena, 'classic', init.size);
  s.seed = init.seed >>> 0;
  s.humans = init.humans.slice();
  for (let i = 0; i < init.choices.length; i++) {
    const type = init.choices[i];
    const spec = W.GARAGE[type];
    Object.assign(s.cars[i], { type, spec, hp: spec.hp, maxHp: spec.hp });
  }
  if (init.fullFeatures) {
    s.night = { wrecks: [] };
    s.panels = true;
    s.shows = Shows.setup(init.showSeed);
    Collapse.begin(s);
  }
  W.setupMatch(s, init.gridCount, init.returns, true);
  return s;
}

function rankStandings(s, players) {
  const drivers = s.matchRules?.drivers || [];
  const names = new Map(players.map((p) => [p.seatId, p.name]));
  return s.cars
    .map((c) => {
      const d = drivers[c.id] || { kos: 0, dealt: 0, crowns: 0 };
      return {
        id: c.id,
        name: names.get(c.id) || c.rivalName || c.spec.name,
        car: c.type,
        alive: c.hp > 0,
        hp: Math.round(c.hp),
        kos: d.kos || 0,
        dealt: Math.round(d.dealt || 0),
        crowns: d.crowns || 0,
      };
    })
    .sort((a, b) => Number(b.alive) - Number(a.alive) || b.kos - a.kos || b.dealt - a.dealt || b.hp - a.hp || a.id - b.id);
}

function assertMonotonicUniqueEids(list, label) {
  assert.ok(list.length > 0, `expected non-empty ${label}`);
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    const eid = list[i].eid;
    assert.ok(Number.isInteger(eid) && eid > 0, `${label}[${i}] must have positive integer eid`);
    assert.ok(!seen.has(eid), `${label} delivered duplicate eid ${eid}`);
    seen.add(eid);
    if (i > 0) assert.ok(eid > list[i - 1].eid, `${label} eids must be strictly monotonic`);
  }
  return seen;
}

async function runThreeClientContract(t, { name, size, gridCount, arena, fullFeatures }) {
  const relay = createMemoryRelay();
  t.after(() => relay.closeAll());

  let clock = 10_000;
  const now = () => clock;
  const dt = 1 / 60;

  let hostLobby = null;
  let g1Lobby = null;
  let g2Lobby = null;
  let g1Init = null;
  let g2Init = null;
  let g1End = null;
  let g2End = null;
  const g1Snaps = [];
  const g2Snaps = [];
  const g1Events = [];
  const g2Events = [];
  const g1Impacts = [];
  const g2Impacts = [];
  let mismatchInfo = null;

  const host = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'HostDriver',
    car: 0,
    onLobby(info) { hostLobby = info; },
  });
  const { code } = await host.createRoom();
  await flushMicrotasks();

  // Build handshake check: mismatched client build is rejected before joining roster.
  const staleClient = Net.createSession({
    relay,
    now,
    build: 89,
    name: 'OldBuild',
    car: 3,
    token: 'tok-stale',
    onMismatch(info) { mismatchInfo = info; },
  });
  await staleClient.joinRoom(code);
  await flushMicrotasks();
  assert.deepEqual(mismatchInfo, { hostBuild: 90, guestBuild: 89 });
  staleClient.close();
  await flushMicrotasks();

  const g1 = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'GuestOne',
    car: 1,
    token: 'tok-guest-1',
    onLobby(info) { g1Lobby = info; },
    onMatchInit(msg) { g1Init = msg; },
    onSnap(snap, info) { g1Snaps.push({ snap, info }); },
    onEvents(evs) { g1Events.push(...evs); },
    onImpacts(imps) { g1Impacts.push(...imps); },
    onMatchEnd(msg) { g1End = msg; },
  });

  const g2 = Net.createSession({
    relay,
    now,
    build: 90,
    name: 'GuestTwo',
    car: 2,
    token: 'tok-guest-2',
    onLobby(info) { g2Lobby = info; },
    onMatchInit(msg) { g2Init = msg; },
    onSnap(snap, info) { g2Snaps.push({ snap, info }); },
    onEvents(evs) { g2Events.push(...evs); },
    onImpacts(imps) { g2Impacts.push(...imps); },
    onMatchEnd(msg) { g2End = msg; },
  });

  await g1.joinRoom(code);
  await g2.joinRoom(code);
  await flushMicrotasks();

  assert.equal(hostLobby.hostBuild, 90);
  assert.equal(g1Lobby.hostBuild, 90);
  assert.equal(g2Lobby.hostBuild, 90);
  assert.equal(host.getPlayers().length, 3);

  // All 3 mark ready (host starts ready: true).
  g1.sendProfile({ ready: true });
  g2.sendProfile({ ready: true });
  await flushMicrotasks();

  for (const roster of [host.getPlayers(), g1.getPlayers(), g2.getPlayers()]) {
    assert.equal(roster.length, 3);
    assert.ok(roster.every((p) => p.ready === true), `${name}: all 3 players should be ready`);
  }

  const initPayload = {
    seed: 413,
    arena,
    size,
    gridCount,
    returns: 0,
    skill: 'normal',
    humans: [0, 1, 2],
    choices: [0, 1, 2],
    showSeed: 909,
    fullFeatures,
  };
  host.startMatch(initPayload);
  await flushMicrotasks();

  assert.ok(g1Init && g2Init, `${name}: both guests must receive match:init`);
  const localIds = [host.getLocalId(), g1Init.localId, g2Init.localId];
  assert.deepEqual(localIds, [0, 1, 2]);
  assert.equal(new Set(localIds).size, 3);

  const hostState = buildArenaState(initPayload);
  const g1State = buildArenaState(g1Init);
  const g2State = buildArenaState(g2Init);
  g1.attachState(g1State);
  g2.attachState(g2State);

  // All 3 clients construct matching arenas.
  for (const st of [hostState, g1State, g2State]) {
    assert.equal(st.cars.length, gridCount);
    assert.deepEqual(st.humans, [0, 1, 2]);
    assert.deepEqual(st.cars.slice(0, 3).map((c) => c.type), [0, 1, 2]);
    assert.equal(st.props.length, hostState.props.length);
    assert.equal(st.matchRules.count, gridCount);
    if (fullFeatures) {
      assert.ok(st.night && !st.night.pact, `${name}: s.night must exist without AI pacts`);
      assert.equal(st.panels, true);
      assert.ok(st.shows);
      assert.equal(st.matchRules.rivals, undefined);
    }
  }
  assert.deepEqual(
    g1State.cars.map((c) => [c.x, c.y, c.a, c.type]),
    hostState.cars.map((c) => [c.x, c.y, c.a, c.type])
  );
  assert.deepEqual(
    g2State.cars.map((c) => [c.x, c.y, c.a, c.type]),
    hostState.cars.map((c) => [c.x, c.y, c.a, c.type])
  );

  const g1PropsRef = g1State.props;
  const g2PropsRef = g2State.props;
  const g1SpotsRef = g1State.matchRules.spots;
  const g2SpotsRef = g2State.matchRules.spots;

  // Stage a clean skirmish lane so cars[0] fires into AI cars[3], producing real
  // `ev` (fire/hit) and `imp` (onImpact) entries with monotonic eids across snapshots.
  for (const st of [hostState, g1State, g2State]) {
    st.cars[0].x = 400; st.cars[0].y = 465; st.cars[0].a = 0; st.cars[0].vx = 0; st.cars[0].vy = 0; st.cars[0].cool = 0; st.cars[0].safeUntil = 0;
    st.cars[3].x = 510; st.cars[3].y = 465; st.cars[3].a = Math.PI / 2; st.cars[3].vx = 0; st.cars[3].vy = 0; st.cars[3].safeUntil = 0;
  }

  let tick = 0;
  let pendingImpacts = [];
  const runTicks = async (count, hostInputFn, g1InputFn, g2InputFn) => {
    for (let i = 0; i < count; i++) {
      tick++;
      clock += 1000 / 60;
      const g1In = g1InputFn(i);
      const g2In = g2InputFn(i);
      if (g1State.cars[1].hp > 0) g1.predictStep(g1State, g1In, dt);
      if (g2State.cars[2].hp > 0) g2.predictStep(g2State, g2In, dt);
      await flushMicrotasks(2);

      const inputs = { 0: hostInputFn(i), ...host.getGuestInputs() };
      W.step(hostState, inputs, dt, (rec) => pendingImpacts.push(rec));

      if (tick % 3 === 0) {
        host.broadcastSnap(hostState, { tick, imp: pendingImpacts });
        pendingImpacts = [];
        await flushMicrotasks(4);
      }
    }
  };

  // Phase 1: 30 ticks (0.5s = 10 snapshots at 20 Hz) with live combat + throttled inputs.
  await runTicks(
    30,
    (i) => ({ gas: 1, steer: 0, fire: i % 10 === 0 }),
    () => ({ gas: 1, steer: 0 }),
    (i) => ({ gas: 1, steer: i % 2 ? 0.5 : -0.5, fire: i === 2 })
  );

  assert.equal(g1Snaps.length, 10, `${name}: Guest 1 should receive 10 snapshots over 30 ticks at 20 Hz`);
  assert.equal(g2Snaps.length, 10, `${name}: Guest 2 should receive 10 snapshots over 30 ticks at 20 Hz`);
  assert.ok(g1Snaps.at(-1).snap.ack > 0, `${name}: Guest 1 throttled inputs must advance host ack`);
  assert.ok(g2Snaps.at(-1).snap.ack > 0, `${name}: Guest 2 throttled inputs must advance host ack`);

  for (const { snap } of [...g1Snaps, ...g2Snaps]) {
    assert.equal(snap.cars.length, gridCount);
    for (const c of snap.cars) assert.equal(c.spec, undefined, 'snapshot car must omit spec');
    assert.ok(snap.rules, 'snapshot must include dynamic rules');
    assert.equal(snap.rules.spots, undefined, 'snapshot rules must omit static spots');
    assert.equal(snap.rules.fresh, undefined, 'snapshot rules must omit static fresh');
  }
  for (const st of [g1State, g2State]) {
    for (const c of st.cars) assert.equal(c.spec, W.GARAGE[c.type], 'decoded car must reattach spec');
  }
  assert.equal(g1State.props, g1PropsRef);
  assert.equal(g2State.props, g2PropsRef);
  assert.equal(g1State.matchRules.spots, g1SpotsRef);
  assert.equal(g2State.matchRules.spots, g2SpotsRef);

  // Verify monotonic, duplicate-free eids across both `ev` and `imp`.
  const g1EvIds = assertMonotonicUniqueEids(g1Events, `${name} g1Events`);
  const g2EvIds = assertMonotonicUniqueEids(g2Events, `${name} g2Events`);
  const g1ImpIds = assertMonotonicUniqueEids(g1Impacts, `${name} g1Impacts`);
  const g2ImpIds = assertMonotonicUniqueEids(g2Impacts, `${name} g2Impacts`);
  for (const eid of g1ImpIds) assert.ok(!g1EvIds.has(eid), `${name}: ev/imp eids must not collide`);
  for (const eid of g2ImpIds) assert.ok(!g2EvIds.has(eid), `${name}: ev/imp eids must not collide`);

  // Read-only view checks must leave simulation state completely untouched.
  for (const [st, viewCar] of [[hostState, 0], [g1State, 1], [g2State, 2]]) {
    const before = JSON.stringify(st);
    const nav = Atlas.navigate(st, viewCar);
    assert.ok(nav);
    assert.equal(JSON.stringify(st), before, `${name}: LCRAtlas.navigate must not mutate state for viewCar=${viewCar}`);
  }

  // Phase 2: Wreck host (cars[0], returns = 0) early while Guests 1 & 2 remain alive.
  hostState.cars[0].safeUntil = 0;
  hostState.cars[0].shield = 0;
  W.damage(hostState, hostState.cars[0], 9999);
  assert.equal(hostState.cars[0].hp, 0);
  assert.equal(hostState.cars[0].returns ?? 0, 0);
  assert.equal(hostState.cars[0].backAt, undefined);
  assert.equal(W.outcome(hostState), null, `${name}: outcome must remain null after host wrecks while guests live`);

  // Host continues stepping and broadcasting 20 Hz snapshots while spectating.
  const snapsBeforeSpectate = g1Snaps.length;
  const g2XBefore = g2State.cars[2].x;
  const g2YBefore = g2State.cars[2].y;
  await runTicks(
    18,
    () => ({}),
    () => ({ gas: 1, steer: 0 }),
    () => ({ gas: 1, steer: 0 })
  );
  assert.equal(W.outcome(hostState), null);
  assert.equal(g1Snaps.length, snapsBeforeSpectate + 6, `${name}: host must keep streaming 20 Hz snaps while spectating`);
  assert.equal(g2Snaps.length, snapsBeforeSpectate + 6);
  assert.equal(g1State.cars[0].hp, 0);
  assert.equal(g2State.cars[0].hp, 0);
  assert.ok(g1State.cars[1].hp > 0 && g2State.cars[2].hp > 0);
  assert.ok(Math.hypot(g2State.cars[2].x - g2XBefore, g2State.cars[2].y - g2YBefore) > 1);
  if (fullFeatures) {
    assert.equal(hostState.night.pact, undefined, `${name}: MP full map must never form AI pacts`);
  }

  // Phase 3: Wreck remaining contenders (AIs + Guest 1), leaving Guest 2 as survivor.
  for (let i = 1; i < hostState.cars.length; i++) {
    if (i === 2) continue;
    const c = hostState.cars[i];
    if (c.hp > 0) {
      c.safeUntil = 0;
      c.shield = 0;
      W.damage(hostState, c, 9999);
    }
  }
  assert.equal(W.outcome(hostState), 'done');
  assert.equal(hostState.mpWinner, 2);

  const standings = rankStandings(hostState, host.getPlayers());
  assert.equal(standings[0].id, 2);
  assert.equal(standings[0].alive, true);

  host.endMatch({ winner: hostState.mpWinner, standings });
  await flushMicrotasks();

  assert.equal(g1End.winner, 2);
  assert.equal(g2End.winner, 2);
  assert.deepEqual(g1End.standings, standings);
  assert.deepEqual(g2End.standings, standings);

  // All 3 return cleanly to the same room code with guest ready flags reset for rematch.
  assert.equal(hostLobby.code, code);
  assert.equal(g1Lobby.code, code);
  assert.equal(g2Lobby.code, code);
  for (const roster of [host.getPlayers(), g1.getPlayers(), g2.getPlayers()]) {
    assert.equal(roster.length, 3);
    assert.equal(roster.find((p) => p.seatId === 0).ready, true);
    assert.equal(roster.find((p) => p.seatId === 1).ready, false);
    assert.equal(roster.find((p) => p.seatId === 2).ready, false);
  }

  // Confirm rematch readiness works immediately in the same room.
  g1.sendProfile({ ready: true });
  g2.sendProfile({ ready: true });
  await flushMicrotasks();
  assert.ok(host.getPlayers().every((p) => p.ready === true));

  g1.close();
  g2.close();
  host.close();
  relay.closeAll();
  await flushMicrotasks();
}

test('3-client contract (compact 4-car grid: 3 humans + 1 AI)', async (t) => {
  await runThreeClientContract(t, {
    name: 'compact-4',
    size: 'compact',
    gridCount: 4,
    arena: 'mall',
    fullFeatures: false,
  });
});

test('3-client contract (full-map 6-car grid: 3 humans + 3 AI, night/panels/shows/matchRules)', async (t) => {
  await runThreeClientContract(t, {
    name: 'full-6',
    size: 'full',
    gridCount: 6,
    arena: 'mall',
    fullFeatures: true,
  });
});
