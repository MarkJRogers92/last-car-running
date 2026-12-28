const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../dist/world.js');
const Shows = require('../dist/shows.js');
const Collapse = require('../dist/collapse.js');

test('multi-human inputs drive independent cars and leave non-humans on AI', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  const x0 = s.cars[0].x, x1 = s.cars[1].x;
  // Car 0 faces +x (a=0), car 1 faces -x (a=PI).
  // Car 0 pushes gas:1 (+x), car 1 pushes gas:-1 (reverse -> +x),
  // whereas an AI car would chase targets instead of holding a straight input.
  // Also test missing input key defaults safely to {}.
  for (let i = 0; i < 30; i++) {
    W.step(s, { 0: { gas: 1, steer: 0 }, 1: { gas: -1, steer: 0 } }, 1 / 60);
  }
  assert.ok(s.cars[0].x > x0, `car 0 should move forward (+x), got ${s.cars[0].x} vs ${x0}`);
  assert.ok(s.cars[1].x > x1, `car 1 should reverse (+x), got ${s.cars[1].x} vs ${x1}`);
  // Missing human seat input should not throw and should hold idle (no gas)
  const s2 = W.create(0, 'mall', 'classic', 'compact');
  s2.humans = [0, 1];
  const s2x1 = s2.cars[1].x;
  W.step(s2, { 0: { gas: 1 } }, 1 / 60);
  assert.equal(s2.cars[1].x, s2x1);
  // Car 2 is AI and still drives on its own
  const s3 = W.create(0, 'mall', 'classic', 'compact');
  s3.humans = [0, 1];
  const x2 = s3.cars[2].x, y2 = s3.cars[2].y;
  for (let i = 0; i < 20; i++) W.step(s3, { 0: {}, 1: {} }, 1 / 60);
  assert.notEqual(Math.hypot(s3.cars[2].x - x2, s3.cars[2].y - y2), 0);
});

test('outcome keeps MP match running after car 0 is eliminated until <= 1 contender remains', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1, 2];
  W.setupMatch(s, 4, 0, true);
  s.cars[0].hp = 0;
  s.cars[0].returns = 0;
  s.cars[3].hp = 0;
  assert.equal(W.outcome(s), null);
  W.step(s, { 0: {}, 1: {}, 2: {} }, 1 / 60);
  assert.equal(s.matchRules.done, undefined);
  assert.equal(W.outcome(s), null);
  s.cars[1].hp = 0;
  assert.equal(W.outcome(s), 'done');
  assert.equal(s.mpWinner, 2);

  const draw = W.create(0, 'mall', 'classic', 'compact');
  draw.humans = [0, 1];
  for (const c of draw.cars) c.hp = 0;
  assert.equal(W.outcome(draw), 'draw');
});

test('duplicate car models allowed across human seats and feuds/pacts disabled in MP', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[1].type = s.cars[0].type;
  s.cars[1].spec = W.GARAGE[s.cars[0].type];
  s.night = { wrecks: [] };
  W.setupMatch(s, 6, 0, true);
  assert.equal(s.cars.length, 6);
  assert.equal(s.cars[0].type, s.cars[1].type);
  assert.equal(s.matchRules.rivals, undefined);

  // Even when one car has a big lead and others are close, MP never forms s.night.pact
  s.matchRules.drivers[0].kos = 2;
  s.matchRules.drivers[0].dealt = 100;
  for (let i = 1; i < s.cars.length; i++) {
    s.cars[i].x = s.cars[0].x + 200 + i * 20;
    s.cars[i].y = s.cars[0].y;
    s.cars[i].z = s.cars[0].z;
  }
  W.step(s, { 0: {}, 1: {} }, 1 / 60);
  assert.equal(s.night.pact, undefined);
});

test('s.skill hurt discount disabled in MP (1.0x damage) and s.assist applies to all humans', () => {
  const shootVictim = (mp, victimId) => {
    const s = W.create(0, 'mall', 'classic', 'compact');
    if (mp) s.humans = [0, 1];
    s.skill = 'easy';
    // Clear props from a quiet lane so the shot always connects cleanly
    s.props = [];
    const shooter = s.cars[2];
    const victim = s.cars[victimId];
    // Park all other cars far away so they cannot interfere or catch bullets
    s.cars.forEach((c, idx) => {
      if (idx !== 2 && idx !== victimId) { c.x = 1400; c.y = 800 - idx * 80; c.hp = 0; }
    });
    shooter.x = 400; shooter.y = 465; shooter.a = 0; shooter.vx = 0; shooter.vy = 0; shooter.cool = 0;
    victim.x = 520; victim.y = 465; victim.a = Math.PI / 2; victim.vx = 0; victim.vy = 0;
    const before = victim.hp;
    const inputs = mp ? { 0: {}, 1: {} } : {};
    // Fire car 2 as a human in a separate check? Better: test car 2 shooting car 0 vs car 1 directly.
    // Give shooter a manual shot aimed straight at victim.
    s.shots.push({ x: shooter.x + 31, y: shooter.y, vx: 680, vy: 0, life: 0.85, owner: 2, power: false, bounces: 0 });
    for (let i = 0; i < 15; i++) W.step(s, inputs, 1 / 60);
    return before - victim.hp;
  };

  const mpDmg0 = shootVictim(true, 0);
  const mpDmg1 = shootVictim(true, 1);
  const soloDmg0 = shootVictim(false, 0);
  assert.ok(mpDmg0 > 0, `expected positive MP damage to car 0, got ${mpDmg0}`);
  assert.equal(mpDmg0, mpDmg1, `MP car 0 (${mpDmg0}) must take full 1.0x damage matching car 1 (${mpDmg1})`);
  assert.ok(soloDmg0 < mpDmg0, `solo car 0 (${soloDmg0}) should still get SKILLS.easy.hurt discount vs MP (${mpDmg0})`);
  assert.ok(Math.abs(soloDmg0 - mpDmg0 * W.SKILLS.easy.hurt) < 1e-6);

  // s.assist applies to car 1 (and all humans) in MP
  const sa = W.create(0, 'mall', 'classic', 'compact');
  sa.humans = [0, 1];
  sa.assist = true;
  sa.props = [];
  sa.cars[0].x = 200; sa.cars[0].y = 200; sa.cars[0].a = 0.04;
  sa.cars[2].x = 320; sa.cars[2].y = 200; sa.cars[2].hp = 100;
  sa.cars[1].x = 200; sa.cars[1].y = 600; sa.cars[1].a = 0.04;
  sa.cars[3].x = 320; sa.cars[3].y = 600; sa.cars[3].hp = 100;
  assert.notEqual(W.shotHeading(sa, sa.cars[0], 'standard'), sa.cars[0].a);
  assert.notEqual(W.shotHeading(sa, sa.cars[1], 'standard'), sa.cars[1].a);
});

test('events stamp monotonic eid, onImpact receives eid, and hitProp records dirtyProps (partial + break)', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  const crateIdx = s.props.findIndex(p => p.kind === 'crate');
  // Partial damage must also record dirtyProps
  W.hitProp(s, s.props[crateIdx], 1, 0, 0);
  assert.equal(s.props[crateIdx].broken, false);
  assert.deepEqual(s.dirtyProps, [crateIdx]);
  // Breaking the same prop should not duplicate its index
  W.hitProp(s, s.props[crateIdx], 999, 0, 0);
  assert.equal(s.props[crateIdx].broken, true);
  assert.deepEqual(s.dirtyProps, [crateIdx]);

  const impacts = [];
  s.props = [];
  s.cars[0].x = 400; s.cars[0].y = 465; s.cars[0].a = 0;
  s.cars[1].x = 470; s.cars[1].y = 465; s.cars[1].a = 0;
  s.cars[2].x = 1200; s.cars[2].y = 200;
  s.cars[3].x = 1200; s.cars[3].y = 700;
  for (let i = 0; i < 15; i++) {
    W.step(s, { 0: { fire: i === 0 }, 1: {} }, 1 / 60, rec => impacts.push(rec));
  }
  assert.ok(s.events.length > 0);
  const eids = s.events.map(e => e.eid).filter(Number.isInteger);
  assert.equal(eids.length, s.events.length);
  for (let i = 1; i < eids.length; i++) assert.ok(eids[i] > eids[i - 1]);
  assert.ok(impacts.length > 0);
  for (const rec of impacts) assert.ok(Number.isInteger(rec.eid));
});

test('shows continue after car 0 is wrecked in MP and collapse prompt/cue accept viewCar', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].hp = 0;
  s.night = { wrecks: [] };
  Collapse.begin(s);
  const site = s.night.sites[0];
  s.cars[1].x = site.tx; s.cars[1].y = site.ty; s.cars[1].hp = 100;
  assert.ok(Collapse.prompt(s, 1).length > 0);
  assert.equal(Collapse.prompt(s, 0), '');
  Collapse.trigger(s, 1);
  assert.ok(Number.isInteger(s.events.at(-1).eid));
  s.cars[1].x = site.x; s.cars[1].y = site.y; s.cars[1].z = site.z; s.cars[1].vx = 0; s.cars[1].vy = 0;
  assert.ok(Collapse.cue(s, 1).length > 0);
  assert.equal(Collapse.cue(s, 0), '');

  s.shows = Shows.setup(42);
  s.shows.next = 0;
  const started = [];
  Shows.step(s, 1 / 60, {
    strike() {}, blast() {}, floor: () => 0, fire() {}, smash() {}, fling() {}, clear() {},
    event: (type, x, y, id) => { started.push(type); s.events.push({ type, x, y, car: id }); }
  });
  assert.ok(s.show, 'show should start in MP even when car 0 is wrecked');
  assert.ok(started.includes('showWarn'));
});

test('solo state without s.humans preserves exact Build 90 outcome behavior and no dirtyProps or eid', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  const crateIdx = s.props.findIndex(p => p.kind === 'crate');
  W.hitProp(s, s.props[crateIdx], 1, 0, 0);
  assert.equal(s.dirtyProps, undefined);
  W.step(s, { fire: true }, 1 / 60);
  assert.ok(s.events.length > 0);
  assert.equal(s.events[0].eid, undefined);
  s.cars[0].hp = 0;
  assert.equal(W.outcome(s), 'loss');
  assert.equal(s.dirtyProps, undefined);
});

test('ironworks crane skips mutating s.props in MP while solo still caps at 12 containers', () => {
  const mp = W.create(0, 'ironworks', 'classic', 'full');
  mp.humans = [0, 1];
  mp.shows = Shows.setup(7);
  const preCrateIdx = mp.props.findIndex(p => p.kind === 'crate');
  assert.ok(preCrateIdx >= 0);
  W.hitProp(mp, mp.props[preCrateIdx], 1, 0, 0);
  const lenBefore = mp.props.length;
  const dirtyBefore = [...mp.dirtyProps];
  mp.show = {
    kind: 'crane', from: 0, at: 0, until: 10, left: 0, due: 10, hurt: [], hits: {},
    marks: [{ x: 100, y: 100, z: 0, r: 92, from: 0, at: 0, w: 48, h: 104 }]
  };
  Shows.step(mp, 1 / 60, {
    strike() {}, blast() {}, floor: () => 0, fire() {}, smash() {}, fling() {}, clear() {},
    event: (type, x, y, id) => mp.events.push({ type, x, y, car: id })
  });
  assert.equal(mp.props.length, lenBefore);
  assert.deepEqual(mp.dirtyProps, dirtyBefore);
  assert.ok(mp.events.some(e => e.type === 'container'));

  const s = W.create(0, 'ironworks', 'classic', 'full');
  s.shows = Shows.setup(7);
  for (let i = 0; i < 12; i++) {
    s.props.push({ x: 200 + i * 120, y: 200, w: 48, h: 104, kind: 'crate', feature: 'container', baseZ: 0, hp: 46, landed: 0, drop: 'rail', broken: false });
  }
  s.show = {
    kind: 'crane', from: 0, at: 0, until: 10, left: 0, due: 10, hurt: [], hits: {},
    marks: [{ x: 100, y: 100, z: 0, r: 92, from: 0, at: 0, w: 48, h: 104 }]
  };
  Shows.step(s, 1 / 60, {
    strike() {}, blast() {}, floor: () => 0, fire() {}, smash() {}, fling() {}, clear() {},
    event: (type, x, y, id) => s.events.push({ type, x, y, car: id })
  });
  assert.equal(s.props.filter(p => p.feature === 'container').length, 12);
});

test('fillGrid does not copy host rivalName onto added AI seats 4-7', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].rivalName = 'HostName';
  s.cars[1].rivalName = 'GuestName';
  W.setupMatch(s, 8, 0, true);
  assert.equal(s.cars.length, 8);
  assert.equal(s.cars[0].rivalName, 'HostName');
  assert.equal(s.cars[1].rivalName, 'GuestName');
  for (let i = 4; i < 8; i++) {
    assert.equal(s.cars[i].rivalName, undefined, `AI seat ${i} must not inherit host rivalName`);
  }
});

test('car 0 drops salvage when wrecked in full-map MP while solo car 0 does not', () => {
  const mp = W.create(0, 'mall', 'classic', 'full');
  mp.humans = [0, 1];
  mp.cars[0].seeker = 3;
  W.damage(mp, mp.cars[0], 999);
  const mpSalvage = mp.pickups.filter(p => p.salvage);
  assert.ok(mpSalvage.some(p => p.kind === 'repair'));
  assert.ok(mpSalvage.some(p => p.kind === 'seeker'));

  const solo = W.create(0, 'mall', 'classic', 'full');
  solo.cars[0].seeker = 3;
  W.damage(solo, solo.cars[0], 999);
  assert.equal(solo.pickups.filter(p => p.salvage).length, 0);
});

test('cargo supply drops continue in MP after car 0 is wrecked and ignore dead car 0 bias', () => {
  const mp = W.create(0, 'mall', 'classic', 'full');
  mp.humans = [0, 1, 2];
  mp.cars[0].hp = 0;
  mp.cars[3].hp = 0;
  mp.nextDrop = 0;
  W.step(mp, { 0: {}, 1: {}, 2: {} }, 1 / 60);
  assert.ok(mp.drop, 'MP should still dispatch cargo drops after car 0 is eliminated');
  assert.ok(mp.events.some(e => e.type === 'airdrop' && Number.isInteger(e.eid)));

  const mpSym = W.create(0, 'mall', 'classic', 'full');
  mpSym.humans = [0, 1, 2];
  mpSym.cars[3].hp = 0;
  // Park car 0 at the far edge and cars 1 & 2 together near the center road;
  // symmetric closest-pair selection should drop near cars 1 & 2, not bias toward car 0.
  mpSym.cars[0].x = mpSym.bounds.right - 100; mpSym.cars[0].y = mpSym.bounds.bottom - 100;
  mpSym.cars[1].x = mpSym.bounds.left + 900; mpSym.cars[1].y = mpSym.bounds.top + 900;
  mpSym.cars[2].x = mpSym.bounds.left + 1200; mpSym.cars[2].y = mpSym.bounds.top + 900;
  mpSym.nextDrop = 0;
  W.step(mpSym, { 0: {}, 1: {}, 2: {} }, 1 / 60);
  assert.ok(mpSym.drop);
  const d0 = Math.hypot(mpSym.drop.x - mpSym.cars[0].x, mpSym.drop.y - mpSym.cars[0].y);
  const d1 = Math.hypot(mpSym.drop.x - mpSym.cars[1].x, mpSym.drop.y - mpSym.cars[1].y);
  const d2 = Math.hypot(mpSym.drop.x - mpSym.cars[2].x, mpSym.drop.y - mpSym.cars[2].y);
  assert.ok(Math.min(d1, d2) >= 230 && Math.max(d1, d2) < d0, `expected drop closer to cars 1&2 than far car 0, got d0=${d0}, d1=${d1}, d2=${d2}`);

  const solo = W.create(0, 'mall', 'classic', 'full');
  solo.cars[0].hp = 0;
  solo.nextDrop = 0;
  W.step(solo, {}, 1 / 60);
  assert.equal(solo.drop, null);
});
