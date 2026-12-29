'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const W = require('../dist/world.js');
const A = require('../dist/arenas.js');
const Atlas = require('../dist/atlas.js');

const sceneSrc = fs.readFileSync(require.resolve('../dist/scene3d.js'), 'utf8');
const atlasSrc = fs.readFileSync(require.resolve('../dist/atlas.js'), 'utf8');

function makeAtlasContext() {
  const ids = {};
  const el = () => ({ dataset: {}, style: {}, textContent: '', hidden: false, disabled: false, children: [], setAttribute() {}, getBoundingClientRect: () => ({ width: 0, height: 0 }) });
  const ctx = vm.createContext({
    LCRArenas: A,
    Wreck: W,
    document: { getElementById: (k) => (ids[k] ??= el()) },
  });
  vm.runInContext(atlasSrc, ctx);
  return ctx;
}

function makeSceneContext() {
  const ctx = vm.createContext({
    window: {},
    LCRArenas: A,
    Wreck: W,
    LCRAtlas: Atlas,
  });
  ctx.window = ctx;
  vm.runInContext(
    sceneSrc.replace('root.LCR3D={draw};', 'root.LCR3D={draw,camera:()=>cam,linedUp};'),
    ctx
  );
  return ctx;
}

function mockCanvas(seenTexts) {
  return new Proxy(
    {},
    {
      get: (_o, k) =>
        k === 'fillText'
          ? (t) => seenTexts && seenTexts.push(String(t))
          : String(k).startsWith('create')
          ? () => ({ addColorStop() {} })
          : () => {},
    }
  );
}

test('LCRAtlas.navigate centers on viewCar without mutating state', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].x = 100; s.cars[0].y = 100;
  s.cars[1].x = 1200; s.cars[1].y = 800;
  const before = JSON.stringify(s);
  const nav0 = Atlas.navigate(s, 0);
  const nav1 = Atlas.navigate(s, 1);
  assert.equal(JSON.stringify(s), before);
  assert.ok(nav0 && nav1);
  assert.notEqual(JSON.stringify(nav0), JSON.stringify(nav1));

  // Missing/invalid viewCar safely falls back to car 0
  const navFallback = Atlas.navigate(s, 99);
  assert.deepEqual(navFallback.path, nav0.path);
  assert.equal(JSON.stringify(s), before);
});

test('LCRAtlas.radar, hunt, and nearestPickup respect viewCar without mutating state', () => {
  const ctx = makeAtlasContext();
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].x = 100; s.cars[0].y = 100;
  s.cars[1].x = 1800; s.cars[1].y = 1200;
  s.cars[2].x = 1850; s.cars[2].y = 1220;
  s.pickups = [
    { x: 140, y: 120, kind: 'repair', ready: 0 },
    { x: 1820, y: 1210, kind: 'repair', ready: 0 },
  ];

  assert.equal(ctx.LCRAtlas.nearestPickup(s, 'repair', 0), s.pickups[0]);
  assert.equal(ctx.LCRAtlas.nearestPickup(s, 'repair', 1), s.pickups[1]);

  const hunted1 = ctx.LCRAtlas.hunt(s, 1);
  assert.ok(hunted1 && hunted1.id !== 1, 'hunt(s, 1) must not target car 1 itself');

  const texts0 = [];
  const texts1 = [];
  const before = JSON.stringify(s);
  ctx.LCRAtlas.radar(mockCanvas(texts0), s, 1280, 720, 'KB', false, 0);
  ctx.LCRAtlas.radar(mockCanvas(texts1), s, 1280, 720, 'KB', false, 1);
  assert.equal(JSON.stringify(s), before);
  assert.ok(texts0.length > 0 && texts1.length > 0);
});

test('scene3d.js preserves required exports and threads viewCar through cars[0] reads', () => {
  assert.ok(sceneSrc.includes('root.LCR3D={draw};'));
  assert.ok(sceneSrc.includes('o.viewCar'));
  assert.equal((sceneSrc.match(/\.cars\[0\]/g) || []).length, 0);
  assert.equal((sceneSrc.match(/\.cars\?\.\[0\]/g) || []).length, 0);
});

test('LCR3D.draw centers camera on o.viewCar and isolates viewCar mechanics without mutating state', () => {
  const ctx = makeSceneContext();
  const api = ctx.LCR3D;
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  s.props = [];
  s.cars.length = 3;
  Object.assign(s.cars[0], { x: 200, y: 300, a: 0, hp: 100 });
  Object.assign(s.cars[1], { x: 1100, y: 700, a: Math.PI / 2, hp: 100 });
  Object.assign(s.cars[2], { x: 1100, y: 860, a: 0, hp: 100 });
  s.remotes = [{ x: 1120, y: 720, z: 0, owner: 1, life: 10 }];

  const seen0 = [];
  const seen1 = [];
  const before = JSON.stringify(s);

  api.draw(mockCanvas(seen0), s, { w: 1280, h: 720, dt: 1 / 60, mode: 'playing', viewCar: 0 });
  const cam0 = { ...api.camera() };
  assert.equal(JSON.stringify(s), before);
  assert.ok(Math.hypot(cam0.driverX - 200, cam0.driverY - 300) < 1);
  assert.ok(!seen0.includes('C4 ARMED'));

  api.draw(mockCanvas(seen1), s, { w: 1280, h: 720, dt: 1 / 60, mode: 'playing', viewCar: 1 });
  const cam1 = { ...api.camera() };
  assert.equal(JSON.stringify(s), before);
  assert.ok(Math.hypot(cam1.driverX - 1100, cam1.driverY - 700) < 1);
  assert.ok(seen1.includes('C4 ARMED'));

  // Missing/out-of-range viewCar falls back safely to car 0
  api.draw(mockCanvas([]), s, { w: 1280, h: 720, dt: 1 / 60, mode: 'playing', viewCar: 99 });
  const camFallback = { ...api.camera() };
  assert.ok(Math.hypot(camFallback.driverX - 200, camFallback.driverY - 300) < 1);
  assert.equal(JSON.stringify(s), before);

  // Standalone linedUp still works and defaults to car 0 after draw()
  Object.assign(s.cars[0], { x: 200, y: 300, a: 0 });
  Object.assign(s.cars[2], { x: 400, y: 300, a: 0 });
  assert.equal(api.linedUp(s), s.cars[2]);
});

// Every colour painted on a canvas, and every name written on it.
function inkCanvas() {
  const ink = { fills: new Set(), names: [] };
  const g = { fillStyle: '' };
  ink.g = new Proxy(g, {
    get: (o, k) =>
      k === 'fill' ? () => ink.fills.add(o.fillStyle)
      : k === 'fillText' ? (t) => ink.names.push([String(t), o.fillStyle])
      : k in o ? o[k] : String(k).startsWith('create') ? () => ({ addColorStop() {} }) : () => {},
  });
  return ink;
}
const FRIEND = '#6cb4ff';

test('people are blue with a diamond on the radar and in their labels, and bots are not', () => {
  const board = (size) => {
    const s = W.create(0, 'mall', 'classic', size);
    W.setupMatch(s, 4, 0, size === 'full');
    s.props = [];
    Object.assign(s.cars[0], { x: 600, y: 600, a: 0, rivalName: 'Mark' });
    Object.assign(s.cars[1], { x: 760, y: 600, rivalName: 'Pal' });
    Object.assign(s.cars[2], { x: 760, y: 660 });
    return s;
  };
  const full = board('full'), lot = board('compact');
  const onRadar = () => {
    const ink = inkCanvas();
    makeAtlasContext().LCRAtlas.radar(ink.g, full, 1280, 720, 'KB', false, 0, 0);
    return ink.fills.has(FRIEND);
  };
  const labels = () => {
    const ink = inkCanvas();
    makeSceneContext().LCR3D.draw(ink.g, lot, { w: 1280, h: 720, dt: 1 / 60, mode: 'playing', viewCar: 0 });
    return ink.names.filter(([, color]) => color === FRIEND).map(([text]) => text);
  };
  assert.equal(onRadar(), false, 'nothing changes in a match alone');
  assert.deepEqual(labels(), []);

  full.humans = lot.humans = [0, 1];
  const before = JSON.stringify([full, lot]);
  assert.equal(onRadar(), true);
  assert.deepEqual(labels(), ['◆ PAL']);
  assert.equal(JSON.stringify([full, lot]), before);

  // Holding the crown, or being one of the last two, does not hide who it is.
  full.crown = lot.crown = { id: 1, end: 99, span: 15 };
  lot.duel = { id: 1, at: 1 };
  assert.equal(onRadar(), true);
  assert.deepEqual(labels(), ['◆ PAL']);

  // Off the edge of the radar the pointer keeps the colour. A wreck shows nothing.
  full.cars[1].x = 1700;
  assert.equal(onRadar(), true);
  full.cars[1].hp = 0;
  assert.equal(onRadar(), false);
});
