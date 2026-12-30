(function (root, factory) {
  const arenas = typeof module === 'object' ? require('./arenas.js') : root.LCRArenas;
  const sprint = typeof module === 'object' ? require('./sprint.js') : root.LCRSprint;
  const api = factory(arenas, sprint);
  if (typeof module === 'object') module.exports = api;
  else root.LCRRace = api;
})(globalThis, function (A, S) {
  'use strict';

  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // The same placement check protects tight start grids and respawns.
  function free(s, p, cars) {
    const b = s.bounds;
    return p.x >= b.left + 24 && p.x <= b.right - 24 && p.y >= b.top + 24 && p.y <= b.bottom - 24 &&
      cars.every(c => distance(c, p) > 44) &&
      !s.props.some(q => !q.broken && !(p.deck >= 0 && q.bridge === p.deck) && A.boxDistance(p.x, p.y, q) < 24);
  }

  function start(s, id, options = {}) {
    const reverse = !!options.reverse;
    if (!S.courses[id] || !s.full || s.cars.length < 2) return null;
    const gates = S.courseGrid(s, id, {reverse}), course = S.courses[id];
    const player = s.cars[0];
    const spawn = { x: player.x, y: player.y };
    const first = gates[0];
    const heading = reverse
      ? first.a
      : Math.atan2(first.y - spawn.y, first.x - spawn.x);
    const forwardX = Math.cos(heading);
    const forwardY = Math.sin(heading);
    const sideX = -forwardY;
    const sideY = forwardX;

    for (const car of s.cars) {
      const idOffset = car.id;
      if (idOffset > 0) {
        const side = idOffset % 2 ? 1 : -1;
        const occupied = s.cars.slice(0, idOffset);
        // Let the outer pair start beside the first row on a short run-up.
        const slots = [[72,side*40],[122,side*50],[12,side*64],[96,0],[0,side*106],[10,side*122],[10,-side*122],[165,0],[224,0]];
        for (const [back,across] of slots) {
          const p = {x:spawn.x-forwardX*back+sideX*across,y:spawn.y-forwardY*back+sideY*across,deck:-1};
          if (!free(s,p,occupied) || !A.passable(s,spawn,p,23)) continue;
          car.x=p.x;car.y=p.y;break;
        }
      }
      car.a = heading;
      car.vx = 0;
      car.vy = 0;
      car.deck = -1;
      car.flight = 0;
      car.roadZ = car.z = s.hills?.length ? A.terrainAt(s, car.x, car.y).z : 0;
      car.boost = Math.max(50, car.boost || 0);
      car.raceFinished = false;
      car.raceWrecked = false;
      delete car.raceBackAt;
      delete car.raceBackingUntil;
      delete car.findRamp;
    }

    const count = s.cars.length;
    const progress = Array(count).fill(0);
    const race = {
      id,
      gates,
      gate: gates[0],
      ticks: 0,
      rank: 1,
      standings: s.cars.map(car => car.id),
      progress,
      splits: Array.from({ length: count }, () => []),
      winner: null,
      done: false,
      limit: course.gold * 2 + 65,
      finishAt: null,
      lastStep: s.cars.map(() => ({x:0, y:0, time:-1, crossing:1})),
      reverse,
      respawns: Array(count).fill(0),
      drafting: Array(count).fill(-1),
      wakes: s.cars.map(() => ({leader:-1, held:0})),
      grid: s.cars.map(car => ({...car})),
      matchTime: 0
    };
    s.race = race;
    return race;
  }

  function hitGate(car, gate) {
    return (car.deck ?? -1) === (gate.deck ?? -1) && distance(car, gate) <= S.radius;
  }

  // Two cars can finish during the same simulation step. Intersect each
  // car's last short segment with the gate circle, keeping split times in ticks.
  function crossing(from, to, gate) {
    const dx = to.x-from.x, dy = to.y-from.y, d2 = dx*dx + dy*dy;
    if (!d2 || d2 > 60*60) return 1; // a teleport or a fresh grid
    const x = from.x-gate.x, y = from.y-gate.y, dot = x*dx + y*dy;
    const disc = dot*dot - d2*(x*x + y*y - S.radius*S.radius);
    return clamp((-dot - Math.sqrt(Math.max(0,disc))) / d2, 0, 1);
  }

  function sortStandings(race, s) {
    return s.cars.map(car => car.id).sort((a, b) => {
      if (race.progress[a] !== race.progress[b]) return race.progress[b] - race.progress[a];
      const aSplit = race.splits[a].at(-1) ?? Infinity;
      const bSplit = race.splits[b].at(-1) ?? Infinity;
      if (race.progress[a] === race.gates.length) {
        const gap = aSplit - bSplit || race.lastStep[a].crossing - race.lastStep[b].crossing;
        if (gap) return gap;
      }
      const aGate = race.gates[Math.min(race.progress[a], race.gates.length - 1)];
      const bGate = race.gates[Math.min(race.progress[b], race.gates.length - 1)];
      return distance(s.cars[a], aGate) - distance(s.cars[b], bGate) || aSplit - bSplit || a - b;
    });
  }

  function safelyReward(s, attackerId) {
    const attacker = s.cars[attackerId];
    if (!attacker) return;
    attacker.boost = Math.min(100, (attacker.boost || 0) + 24);
    attacker.hp = Math.min(attacker.maxHp || attacker.hp, attacker.hp + 8);
  }

  function wreck(s, car, by = -1) {
    const race = s?.race;
    if (!race || race.done || !car || car.hp > 0 || car.raceWrecked) return false;
    car.raceWrecked = true;
    car.hp = Math.max(0, car.hp);
    race.respawns[car.id]++;
    car.raceBackAt = race.matchTime + 1.55;
    race.drafting[car.id] = -1;
    if (Number.isInteger(by) && by >= 0 && by !== car.id && s.cars[by]?.hp > 0) {
      safelyReward(s, by);
    }
    return true;
  }

  function respawn(s, race, car) {
    const n=race.progress[car.id],grid=race.grid[car.id],last=n?race.gates[n-1]:grid;
    const next=race.gates[n] || last,heading=Math.atan2(next.y-last.y,next.x-last.x);
    const u=Math.cos(heading),v=Math.sin(heading),deck=last.deck??-1;
    const others=s.cars.filter(c=>c!==car && c.hp>0);
    let spot=null;
    for(const [back,side] of [[0,0],[48,0],[0,48],[0,-48],[50,54],[50,-54],[98,0],[0,98],[0,-98]]){
      const p={x:last.x-u*back-v*side,y:last.y-v*back+u*side,deck};
      if(free(s,p,others)){spot=p;break;}
    }
    // If another driver is parked on this gate, try again next tick.
    if(!spot)return;
    const bridge=s.bridges[deck],z=bridge?A.elevation(bridge,A.bridgeUV(spot,bridge)[0]):A.terrainAt(s,spot.x,spot.y).z;
    for(const key of Object.keys(car))if(!(key in grid))delete car[key];
    Object.assign(car,grid,spot,{a:heading,z,roadZ:z,hp:grid.maxHp*.72,safeUntil:s.time+.9});
    s.remotes=s.remotes.filter(b=>b.owner!==car.id);
    if(s.stopLines)s.stopLines=s.stopLines.filter(line=>line.owner!==car.id);
    race.drafting[car.id] = -1;
    s.events.push({type:'raceRespawn',car:car.id,x:spot.x,y:spot.y});
  }

  // A clean line behind one fast car earns boost. Switch cars or lose
  // contact and the short run-up starts again. No speed or grip changes.
  function moving(s, c) {
    if (!(c.hp>0) || c.raceWrecked || c.raceFinished || c.safeUntil > s.time || c.cloak > 0 ||
        c.flight > 0 || c.leap || Math.abs(c.z - c.roadZ) > 1) return false;
    const forward = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
    return forward >= 140 && forward * forward >= .72 * (c.vx * c.vx + c.vy * c.vy);
  }

  function draft(s, car, dt, blocked) {
    const race = s.race, wake = race.wakes[car.id];
    let leader = -1, nearest = 260 * 260;
    if (moving(s, car)) {
      const fx = Math.cos(car.a), fy = Math.sin(car.a);
      for (const other of s.cars) {
        if (other === car || other.deck !== car.deck) continue;
        const x = other.x - car.x, y = other.y - car.y, d2 = x*x + y*y;
        const ahead = x*fx + y*fy;
        if (d2 >= nearest || ahead < 55 || Math.abs(y*fx - x*fy) > Math.min(44, ahead*.42)) continue;
        if (!moving(s, other)) continue;
        const u = Math.cos(other.a), v = Math.sin(other.a);
        if (fx*u + fy*v < .9 || Math.abs(y*u - x*v) > 38 || x*u + y*v < 55) continue;
        if (A.apart(s, car, other) > 24 || blocked(s, car, other)) continue;
        nearest = d2;
        leader = other.id;
      }
    }
    if (leader < 0 || leader !== wake.leader) wake.held = 0;
    wake.leader = leader;
    if (leader >= 0) wake.held += dt;
    const earning = wake.held > .3 + 1e-9;
    race.drafting[car.id] = earning ? leader : -1;
    if (earning) car.boost = Math.min(100, car.boost + 18 * Math.min(dt, wake.held - .3));
  }

  const wall = (s, a, b) => !A.passable(s, a, b, 12);
  function tick(s, dt = 1 / 60, blocked = wall) {
    const race = s.race;
    if (!race || race.done) return race;
    const previous = race.matchTime;
    const step = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, .1);
    race.matchTime += step;
    race.ticks = Math.round(race.matchTime * 60);

    for (const car of s.cars) {
      if (car.hp <= 0 && !car.raceWrecked) wreck(s, car, -1);
      if (car.raceBackAt && race.matchTime >= car.raceBackAt) respawn(s, race, car);
      if (car.raceFinished || car.raceWrecked) continue;
      const next = race.progress[car.id];
      if (next >= race.gates.length) continue;
      const gate = race.gates[next], last = race.lastStep[car.id];
      if (!hitGate(car, gate)) {
        if (next === race.gates.length - 1 && car.deck === gate.deck) {
          last.x = car.x;last.y = car.y;last.time = race.matchTime;
        }
        continue;
      }

      race.progress[car.id]++;
      race.splits[car.id].push(race.ticks);
      // Two small resupplies keep the long straights dangerous. Leave the
      // player's active weapon alone if they already chose one.
      const supply = next === 0 ? 'seeker' : next === 3 ? 'weapon' : null;
      if (supply === 'seeker') car.seeker = Math.min(6, (car.seeker || 0) + 2);
      if (supply === 'weapon') car.ammo = Math.min(12, (car.ammo || 0) + 3);
      car.boost = Math.min(100, (car.boost || 0) + 58);
      s.events.push({type:'raceGate',car:car.id,gate:next+1,supply,x:car.x,y:car.y});
      if (race.progress[car.id] >= race.gates.length) {
        car.raceFinished = true;
        if (last.time === previous) last.crossing = crossing(last, car, gate);
        if (car.id === 0) race.finishAt = race.ticks;
      }
    }

    // Resolve all wrecks on this step before closing the finish line.
    race.gate = race.gates[Math.min(race.progress[0], race.gates.length - 1)];
    race.standings = sortStandings(race, s);
    race.rank = race.standings.indexOf(0) + 1;
    if (race.progress[race.standings[0]] === race.gates.length) race.winner = race.standings[0];
    race.done = race.winner !== null || race.matchTime >= race.limit;
    if (race.done) race.drafting.fill(-1);
    else for (const car of s.cars) draft(s, car, step, blocked);
    return race;
  }

  function weaponsOpen(s) {
    const race = s?.race;
    return !!race?.progress?.some(count => count > 0);
  }

  function ai(s, car) {
    const race = s.race;
    if (!race || car.raceFinished || car.raceWrecked) return { gas: 0, steer: 0 };
    const gate = race.gates[Math.min(race.progress[car.id], race.gates.length - 1)];
    // A hit can knock a driver beside or under the ramp. Only then leave
    // the racing line and use the street network until back on the deck.
    if (S.missedRamp(s, car, gate)) car.findRamp = true;
    else if (car.findRamp && (gate.deck < 0 || car.deck === gate.deck)) delete car.findRamp;
    const goal = car.findRamp ? A.route(s, car, gate) : gate;
    const angle = wrap(Math.atan2(goal.y - car.y, goal.x - car.x) - car.a);
    const d = distance(car, goal);
    const speed = Math.hypot(car.vx, car.vy);
    if (car.stuck > 0.55 && !hitGate(car, gate)) {
      if (!(car.raceBackingUntil > s.time)) car.raceBackingUntil = s.time + 0.65;
    }
    if (car.raceBackingUntil > s.time && !hitGate(car, gate)) {
      const reverseAngle = wrap(angle + Math.PI);
      return { gas: -0.85, steer: -clamp(reverseAngle * 2.7, -0.8, 0.8) };
    }
    delete car.raceBackingUntil;
    if (car.findRamp) {
      const slow = speed > 160 && d < 196 || speed > 110 && Math.abs(angle) > .45;
      return {gas:slow ? -1 : 1, steer:clamp(angle*3.4, -1, 1)};
    }
    const brake = !!gate.turn && d < Math.max(195, speed * 0.69) && speed > 215;
    let front = Infinity, tail = Infinity, close = Infinity;
    const open = weaponsOpen(s), seeking = car.seeker > 0 && !car.breaker && (!car.equipped || car.equipped === 'seeker');
    if (open) for (const rival of s.cars) {
      if (rival === car || !rival.hp || rival.safeUntil > s.time || rival.raceFinished || rival.cloak > 0) continue;
      const range = distance(car, rival);
      if (range > 600 || A.apart(s, car, rival) > 32) continue;
      const aim = Math.abs(wrap(Math.atan2(rival.y - car.y, rival.x - car.x) - car.a));
      if (aim < (seeking ? .5 : .19)) front = Math.min(front, range);
      if (aim > 2.9) tail = Math.min(tail, range);
      close = Math.min(close, range);
    }
    const danger = tail < 220 && car.boost > 50 && front > 410;
    // Repo, Switchback and the area specials can disrupt a nearby
    // rival without turning the driver away from the next checkpoint.
    const special = [1,4,6].includes(car.type) ? close < 172 :
      [2,10].includes(car.type) ? tail < 162 :
      [5,8].includes(car.type) ? front < 185 && !brake && Math.abs(angle) < .1 : false;
    return {
      gas: brake ? -1 : 1,
      steer: clamp(angle * 3.5, -1, 1),
      boost: !brake && Math.abs(angle) < 0.17 && (d > 365 || !gate.turn) && car.boost > 15,
      fire: front < (seeking ? 600 : 525) && !(car.cool > 0),
      mine: danger && tail < 104,
      rear: danger && tail >= 104 && !seeking,
      drift: Math.abs(angle) > 0.9 && speed > 200,
      special
    };
  }

  return { start, tick, ai, wreck, weaponsOpen, hitGate };
});
