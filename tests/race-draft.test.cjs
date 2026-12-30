'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Race = require('../dist/race.js');
const W = require('../dist/world.js');
const A = require('../dist/arenas.js');

function place(s, car, origin, along, across, speed = 350, angleOffset = 0) {
  car.a = origin.a + angleOffset;
  car.x = origin.x + origin.fx * along - origin.fy * across;
  car.y = origin.y + origin.fy * along + origin.fx * across;
  car.vx = Math.cos(car.a) * speed;
  car.vy = Math.sin(car.a) * speed;
  car.deck = -1;
  car.flight = 0;
  const z = s.hills?.length ? A.terrainAt(s, car.x, car.y).z : 0;
  car.z = z;
  car.roadZ = z;
}

function setupRace(carCount = 2, course = 'mall') {
  const s = W.create(0, course, 'classic', 'full');
  s.cars = s.cars.slice(0, carCount);
  const race = Race.start(s, course);
  const a = s.cars[0].a;
  const origin = { x: s.cars[0].x, y: s.cars[0].y, a, fx: Math.cos(a), fy: Math.sin(a) };
  for (const car of s.cars) car.boost = 20;
  return { s, race, origin };
}

function stepTicks(s, count, dt = 1 / 60) {
  for (let i = 0; i < count; i++) Race.tick(s, dt);
}

test('drafting initializes inactive, holds ~0.3s, pays only wake time, and caps at 100', () => {
  const { s, race, origin } = setupRace(2);
  const [follower, leader] = s.cars;
  assert.deepEqual(race.drafting, [-1, -1]);
  place(s, leader, origin, 0, 0, 350);
  place(s, follower, origin, -120, 0, 350);

  stepTicks(s, 18, 1 / 60);
  assert.equal(race.drafting[0], -1);
  assert.equal(follower.boost, 20);

  stepTicks(s, 12, 1 / 60);
  assert.equal(race.drafting[0], 1);
  assert.ok(follower.boost > 20 && follower.boost <= 20 + 18 * 0.2 + 1e-6);

  // Step-size check: 6 * 0.05s = 0.3s earns nothing yet; next 0.05s earns 0.05s worth.
  const { s: s2, race: r2, origin: o2 } = setupRace(2);
  place(s2, s2.cars[1], o2, 0, 0, 350);
  place(s2, s2.cars[0], o2, -120, 0, 350);
  stepTicks(s2, 6, 0.05);
  assert.equal(r2.drafting[0], -1);
  assert.equal(s2.cars[0].boost, 20);
  stepTicks(s2, 1, 0.05);
  assert.equal(r2.drafting[0], 1);
  assert.ok(s2.cars[0].boost > 20 && s2.cars[0].boost <= 20 + 18 * 0.05 + 1e-6);

  // Cap at 100 and reset when leaving the wake.
  follower.boost = 99;
  stepTicks(s, 20, 1 / 60);
  assert.equal(follower.boost, 100);

  place(s, follower, origin, -120, 90, 350);
  stepTicks(s, 1, 1 / 60);
  assert.equal(race.drafting[0], -1);
  follower.boost = 20;
  place(s, follower, origin, -120, 0, 350);
  stepTicks(s, 15, 1 / 60);
  assert.equal(race.drafting[0], -1);
  assert.equal(follower.boost, 20);
  stepTicks(s, 6, 1 / 60);
  assert.equal(race.drafting[0], 1);
  assert.ok(follower.boost > 20);
});

test('drafting refuses invalid geometry (far, beside, ahead, off-angle, oncoming)', () => {
  const cases = [
    ['far', (s, o, f, l) => { place(s, l, o, 0, 0, 350); place(s, f, o, -320, 0, 350); }],
    ['beside', (s, o, f, l) => { place(s, l, o, 0, 0, 350); place(s, f, o, 0, 60, 350); }],
    ['rear-quarter', (s, o, f, l) => { place(s, l, o, 0, 0, 350); place(s, f, o, -55, 55, 350); }],
    ['ahead', (s, o, f, l) => { place(s, l, o, -120, 0, 350); place(s, f, o, 0, 0, 350); }],
    ['off-angle', (s, o, f, l) => { place(s, l, o, 0, 0, 350); place(s, f, o, -120, 0, 350, 0.7); }],
    ['oncoming', (s, o, f, l) => { place(s, l, o, 0, 0, 350, Math.PI); place(s, f, o, -120, 0, 350); }]
  ];
  for (const [label, arrange] of cases) {
    const { s, race, origin } = setupRace(2);
    const [follower, leader] = s.cars;
    arrange(s, origin, follower, leader);
    stepTicks(s, 30, 1 / 60);
    assert.equal(race.drafting[0], -1, label);
    assert.equal(follower.boost, 20, label);
  }
});

test('drafting refuses stationary, reversing, dead, finished, cloaked, protected, airborne, different-deck, and walled cars', () => {
  const cases = [
    ['stationary leader', (s, o, f, l) => { l.vx = 0; l.vy = 0; }],
    ['reversing leader', (s, o, f, l) => { place(s, l, o, 0, 0, -250); }],
    ['stationary follower', (s, o, f) => { f.vx = 0; f.vy = 0; }],
    ['dead leader', (s, o, f, l) => { l.hp = 0; }],
    ['dead follower', (s, o, f) => { f.hp = 0; }],
    ['finished leader', (s, o, f, l) => { l.raceFinished = true; }],
    ['finished follower', (s, o, f) => { f.raceFinished = true; }],
    ['cloaked leader', (s, o, f, l) => { l.cloak = 1; }],
    ['cloaked follower', (s, o, f) => { f.cloak = 1; }],
    ['protected follower', (s, o, f) => { f.safeUntil = s.time + 5; }],
    ['protected leader', (s, o, f, l) => { l.safeUntil = s.time + 5; }],
    ['airborne leader flight', (s, o, f, l) => { l.flight = 0.5; }],
    ['airborne leader z', (s, o, f, l) => { l.z = l.roadZ + 30; }],
    ['airborne follower', (s, o, f) => { f.flight = 0.5; }],
    ['different deck', (s, o, f, l) => { l.deck = 0; }]
  ];
  for (const [label, mutate] of cases) {
    const { s, race, origin } = setupRace(2);
    const [follower, leader] = s.cars;
    place(s, leader, origin, 0, 0, 350);
    place(s, follower, origin, -120, 0, 350);
    mutate(s, origin, follower, leader);
    stepTicks(s, 30, 1 / 60);
    assert.equal(race.drafting[0], -1, label);
    assert.equal(follower.boost, 20, label);
  }

  const origPassable = A.passable;
  const origApart = A.apart;
  try {
    const { s, race, origin } = setupRace(2);
    // Expensive checks are skipped when cheap geometry/guard filters reject.
    let apartCalls = 0;
    let passableCalls = 0;
    A.apart = (...args) => { apartCalls++; return origApart(...args); };
    A.passable = (...args) => { passableCalls++; return origPassable(...args); };
    place(s, s.cars[1], origin, 0, 0, 350);
    place(s, s.cars[0], origin, -320, 0, 350);
    stepTicks(s, 10, 1 / 60);
    assert.equal(apartCalls, 0);
    assert.equal(passableCalls, 0);
    assert.equal(race.drafting[0], -1);

    // Wall in between refuses drafting.
    place(s, s.cars[0], origin, -120, 0, 350);
    A.passable = () => false;
    stepTicks(s, 30, 1 / 60);
    assert.equal(race.drafting[0], -1);
    assert.equal(s.cars[0].boost, 20);

    // Height difference above surface refuses drafting.
    A.passable = origPassable;
    A.apart = () => 30;
    stepTicks(s, 30, 1 / 60);
    assert.equal(race.drafting[0], -1);
    assert.equal(s.cars[0].boost, 20);
  } finally {
    A.passable = origPassable;
    A.apart = origApart;
  }
});

test('swapping targets resets the 0.3s warmup threshold', () => {
  const { s, race, origin } = setupRace(3);
  const [follower, leaderA, leaderB] = s.cars;
  place(s, leaderA, origin, 0, 0, 350);
  place(s, follower, origin, -140, 0, 350);
  place(s, leaderB, origin, -60, 120, 350);

  stepTicks(s, 25, 1 / 60);
  assert.equal(race.drafting[0], 1);
  const beforeSwap = follower.boost;
  assert.ok(beforeSwap > 20);

  // Move leaderB directly ahead, closer than leaderA.
  place(s, leaderB, origin, -60, 0, 350);
  stepTicks(s, 12, 1 / 60);
  assert.equal(race.drafting[0], -1);
  assert.equal(follower.boost, beforeSwap);

  stepTicks(s, 12, 1 / 60);
  assert.equal(race.drafting[0], 2);
  assert.ok(follower.boost > beforeSwap);
});

test('drafting does not stack across multiple aligned leaders ahead', () => {
  const { s: s1, race: r1, origin: o1 } = setupRace(3);
  place(s1, s1.cars[1], o1, -100, 0, 350);
  place(s1, s1.cars[0], o1, -200, 0, 350);
  place(s1, s1.cars[2], o1, 0, 500, 350);
  stepTicks(s1, 48, 1 / 60);
  const singleGain = s1.cars[0].boost - 20;
  assert.equal(r1.drafting[0], 1);

  const { s: s2, race: r2, origin: o2 } = setupRace(3);
  place(s2, s2.cars[2], o2, 0, 0, 350);
  place(s2, s2.cars[1], o2, -100, 0, 350);
  place(s2, s2.cars[0], o2, -200, 0, 350);
  stepTicks(s2, 48, 1 / 60);
  const stackedGain = s2.cars[0].boost - 20;
  assert.equal(r2.drafting[0], 1);
  assert.ok(Math.abs(stackedGain - singleGain) < 1e-6);
  assert.ok(stackedGain <= 18 * 0.5 + 1e-6);
});

test('drafting clears on wreck and respawn and applies equally to AI cars until race end', () => {
  const { s, race, origin } = setupRace(2);
  const [follower, leader] = s.cars;
  place(s, leader, origin, 0, 0, 350);
  place(s, follower, origin, -120, 0, 350);
  stepTicks(s, 30, 1 / 60);
  assert.equal(race.drafting[0], 1);

  follower.hp = 0;
  assert.equal(Race.wreck(s, follower, -1), true);
  assert.equal(race.drafting[0], -1);

  stepTicks(s, 100, 1 / 60);
  assert.ok(s.events.some(e => e.type === 'raceRespawn' && e.car === 0));
  assert.equal(race.drafting[0], -1);

  s.time = follower.safeUntil + .1;
  follower.boost = 20;
  place(s, leader, origin, 0, 0, 350);
  place(s, follower, origin, -120, 0, 350);
  stepTicks(s, 12, 1 / 60);
  assert.equal(race.drafting[0], -1);
  assert.equal(follower.boost, 20);
  stepTicks(s, 12, 1 / 60);
  assert.equal(race.drafting[0], 1);
  assert.ok(follower.boost > 20);

  // AI car (id 1) drafts player car (id 0) with identical rules.
  const { s: sAi, race: rAi, origin: oAi } = setupRace(2);
  place(sAi, sAi.cars[0], oAi, 0, 0, 350);
  place(sAi, sAi.cars[1], oAi, -120, 0, 350);
  stepTicks(sAi, 30, 1 / 60);
  assert.equal(rAi.drafting[1], 0);
  assert.ok(sAi.cars[1].boost > 20);

  rAi.matchTime = rAi.limit;
  Race.tick(sAi, 1 / 60);
  assert.equal(rAi.done, true);
  assert.equal(rAi.drafting[1], -1);
});
