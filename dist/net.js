(function(root, factory){
const node = typeof module === 'object';
const api = factory(node ? require('./world.js') : root.Wreck, root);
if (node) module.exports = api;
else root.LCRNet = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function(W, root){
'use strict';

// Update once after deploying relay/ via `wrangler deploy`.
const PROD_RELAY_URL = 'wss://lcr-relay.lastcar.workers.dev';
const isLocalHost = !!(root && root.location && (root.location.hostname === 'localhost' || root.location.hostname === '127.0.0.1'));
// WebKit blocks WebSockets on 4190. Use the same loopback port as dev-relay.cjs.
const RELAY_URL = isLocalHost ? 'ws://127.0.0.1:4191' : PROD_RELAY_URL;

const DEFAULT_BUILD = 111;
const ROUND_KEYS = new Set(['x', 'y', 'z', 'vx', 'vy', 'vz', 'a', 'av', 'boost', 'energy', 'hp']);
const DISCRETE_KEYS = ['fire', 'special', 'freeze', 'shield', 'mine', 'hop', 'rear', 'cycle', 'weaponCycle'];
const STEADY_INTERVAL_MS = 49.5; // ~20 Hz steady (tolerates 3 * 16.666 ms float rounding)
const HARD_CAP_WINDOW_MS = 1000;
const HARD_CAP_MSGS = 30;
const DEFAULT_INTERP_DELAY_MS = 90;
const DEFAULT_SNAP_THRESHOLD = 250;
const DEFAULT_RECONNECT_WINDOW_MS = 15000;
const BLEND_IGNORE_ERR = 4;
const BLEND_SNAP_ERR = 60;
const BLEND_DURATION_MS = 80;
const MAX_UNACKED = 120;
const MAX_SNAP_BUFFER = 3;
const MAX_NAME_LEN = 12;
const LINE_MS = 60000; // how far back the connection report looks
// Whole lists that often stay the same from one update to the next. Messages
// arrive in order, so an unchanged one is only named and the guest keeps its copy.
const STEADY_KEYS = ['props', 'mines', 'remotes', 'fires', 'arcs', 'hazards', 'stopLines', 'pickups', 'shows', 'show', 'drop',
  'zones', 'strikes', 'metalDebris', 'hulks', 'panels', 'night', 'rules', 'crown', 'duel'];
// Three decimals are finer than anything on screen.
const trimNumber = (_key, v) => (typeof v === 'number' && !Number.isInteger(v) && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);

function round2(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return v;
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
}

function cloneValue(val) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(cloneValue);
  const out = {};
  for (const k of Object.keys(val)) out[k] = cloneValue(val[k]);
  return out;
}

function angleGap(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function toHttpBase(relayUrl) {
  return String(relayUrl || RELAY_URL)
    .replace(/\/+$/, '')
    .replace(/^wss:/i, 'https:')
    .replace(/^ws:/i, 'http:');
}

function toWsBase(relayUrl) {
  return String(relayUrl || RELAY_URL).replace(/\/+$/, '');
}

function cleanName(name, fallback) {
  const s = (typeof name === 'string' ? name : '').trim().slice(0, MAX_NAME_LEN);
  return s || fallback || 'Driver';
}

function makeToken() {
  const c = root && root.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 't-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
}

/**
 * Shallow-clone a car omitting only static `spec` and rounding noisy floats to 2 decimals.
 * Every other own enumerable dynamic property is preserved verbatim.
 */
function encodeCar(car) {
  const out = {};
  if (!car || typeof car !== 'object') return out;
  for (const k of Object.keys(car)) {
    if (k === 'spec') continue;
    const v = car[k];
    out[k] = ROUND_KEYS.has(k) ? round2(v) : v;
  }
  return out;
}

/**
 * Reattach static `GARAGE[type]` spec onto an encoded dynamic car object.
 */
function decodeCar(dyn, garage) {
  const g = garage || (W && W.GARAGE) || [];
  const out = { ...dyn };
  if (dyn && dyn.type !== undefined && g[dyn.type]) {
    out.spec = g[dyn.type];
  } else if (dyn && dyn.spec !== undefined) {
    out.spec = dyn.spec;
  }
  return out;
}

function encodeRules(rules) {
  if (!rules || typeof rules !== 'object') return null;
  const out = {};
  for (const k of Object.keys(rules)) {
    if (k === 'spots' || k === 'fresh') continue;
    out[k] = cloneValue(rules[k]);
  }
  return out;
}

function encodeDirtyProps(s, dirtyOverride) {
  const props = s && s.props;
  const dirty = dirtyOverride || (s && s.dirtyProps);
  if (!Array.isArray(props) || !Array.isArray(dirty) || !dirty.length) return [];
  const seen = new Set();
  const out = [];
  for (let n = 0; n < dirty.length; n++) {
    const idx = dirty[n];
    if (!Number.isInteger(idx) || idx < 0 || idx >= props.length || seen.has(idx)) continue;
    const p = props[idx];
    if (!p) continue;
    seen.add(idx);
    const entry = { i: idx, hp: round2(p.hp), broken: !!p.broken };
    if (p.brokenAt !== undefined) entry.brokenAt = p.brokenAt;
    out.push(entry);
  }
  return out;
}

function filterSinceEid(list, lastSentEid) {
  if (!Array.isArray(list) || !list.length) return [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item && typeof item.eid === 'number' && item.eid > lastSentEid) {
      out.push(cloneValue(item));
    }
  }
  return out;
}

/**
 * Encode authoritative world state into a compact generic delta snapshot.
 */
function encodeSnap(s, meta) {
  const m = meta || {};
  const lastSentEid = m.lastSentEid || 0;
  const snap = {
    tick: m.tick || 0,
    time: s.time || 0,
    seed: (s.seed || 0) >>> 0,
    ack: m.ack !== undefined ? m.ack : null,
    cars: Array.isArray(s.cars) ? s.cars.map(encodeCar) : [],
    shots: cloneValue(s.shots || []),
    mines: cloneValue(s.mines || []),
    remotes: cloneValue(s.remotes || []),
    fires: cloneValue(s.fires || []),
    arcs: cloneValue(s.arcs || []),
    hazards: cloneValue(s.hazards || []),
    stopLines: cloneValue(s.stopLines || []),
    pickups: cloneValue(s.pickups || []),
    props: encodeDirtyProps(s, m.dirtyProps),
    shows: s.shows ? cloneValue(s.shows) : null,
    rules: encodeRules(s.matchRules),
    panels: s.panels !== undefined ? cloneValue(s.panels) : null,
    hulks: cloneValue(s.hulks || []),
    night: s.night ? cloneValue(s.night) : null,
    ev: filterSinceEid(m.ev !== undefined ? m.ev : s.events, lastSentEid),
    imp: filterSinceEid(m.imp, lastSentEid),
    crown: s.crown ? cloneValue(s.crown) : null,
    duel: s.duel ? cloneValue(s.duel) : null,
  };
  if (m.gridWait) snap.gridWait = m.gridWait;
  if (s.show !== undefined) snap.show = s.show ? cloneValue(s.show) : null;
  if (s.drop !== undefined) snap.drop = s.drop ? cloneValue(s.drop) : null;
  if (s.nextDrop !== undefined) snap.nextDrop = s.nextDrop;
  if (Array.isArray(s.zones)) snap.zones = cloneValue(s.zones);
  if (Array.isArray(s.strikes)) snap.strikes = cloneValue(s.strikes);
  if (Array.isArray(s.metalDebris)) snap.metalDebris = cloneValue(s.metalDebris);
  if (s.mpWinner !== undefined) snap.mpWinner = s.mpWinner;
  if (s.nextEventId !== undefined) snap.nextEventId = s.nextEventId;
  return snap;
}

// Refresh an object in place. The renderer remembers suspension, damage and
// moving landmarks by the object itself.
function refresh(old, next) {
  for (const k of Object.keys(old)) if (!(k in next)) delete old[k];
  return Object.assign(old, next);
}

/**
 * Apply an encoded snapshot onto local world state `s` without replacing
 * static `s.props` array reference or `s.matchRules.spots` / `s.matchRules.fresh`.
 */
function applySnap(s, snap, garage) {
  if (!s || !snap) return s;
  const g = garage || (W && W.GARAGE) || [];
  if (snap.time !== undefined) s.time = snap.time;
  if (snap.seed !== undefined) s.seed = snap.seed >>> 0;
  if (Array.isArray(snap.cars)) {
    const old = Array.isArray(s.cars) ? s.cars : [];
    s.cars = snap.cars.map((dyn, i) => {
      const car = decodeCar(dyn, g);
      return old[i] && old[i].id === car.id ? refresh(old[i], car) : car;
    });
  }
  if (snap.shots !== undefined) s.shots = cloneValue(snap.shots);
  if (snap.mines !== undefined) s.mines = cloneValue(snap.mines);
  if (snap.remotes !== undefined) s.remotes = cloneValue(snap.remotes);
  if (snap.fires !== undefined) s.fires = cloneValue(snap.fires);
  if (snap.arcs !== undefined) s.arcs = cloneValue(snap.arcs);
  if (snap.hazards !== undefined) {
    const old = Array.isArray(s.hazards) ? s.hazards : [];
    s.hazards = snap.hazards.map((h, i) => (old[i] && old[i].kind === h.kind ? refresh(old[i], cloneValue(h)) : cloneValue(h)));
  }
  if (snap.stopLines !== undefined) s.stopLines = cloneValue(snap.stopLines);
  if (snap.pickups !== undefined) {
    s.pickups = cloneValue(snap.pickups);
    // JSON has no Infinity, which marks a supply that is gone for good.
    for (const p of s.pickups) if (p && p.ready === null) p.ready = Infinity;
  }
  if (Array.isArray(snap.props) && Array.isArray(s.props)) {
    for (let i = 0; i < snap.props.length; i++) {
      const delta = snap.props[i];
      const p = delta && s.props[delta.i];
      if (!p) continue;
      p.hp = delta.hp;
      p.broken = !!delta.broken;
      if (delta.brokenAt !== undefined) p.brokenAt = delta.brokenAt;
      else if (!p.broken) delete p.brokenAt;
    }
  }
  if (snap.shows !== undefined) {
    if (snap.shows === null) delete s.shows;
    else s.shows = cloneValue(snap.shows);
  }
  if (snap.show !== undefined) {
    if (snap.show === null) delete s.show;
    else s.show = cloneValue(snap.show);
  }
  if (snap.rules) {
    if (s.matchRules && typeof s.matchRules === 'object') {
      const rules = s.matchRules;
      for (const k of Object.keys(rules)) {
        if (k === 'spots' || k === 'fresh') continue;
        if (!Object.prototype.hasOwnProperty.call(snap.rules, k)) delete rules[k];
      }
      for (const k of Object.keys(snap.rules)) {
        if (k === 'spots' || k === 'fresh') continue;
        rules[k] = cloneValue(snap.rules[k]);
      }
    } else {
      s.matchRules = cloneValue(snap.rules);
    }
  }
  if (snap.panels !== undefined) {
    if (snap.panels === null) delete s.panels;
    else s.panels = cloneValue(snap.panels);
  }
  if (snap.hulks !== undefined) s.hulks = cloneValue(snap.hulks);
  if (snap.night !== undefined) {
    if (snap.night === null) delete s.night;
    else s.night = cloneValue(snap.night);
  }
  if (snap.drop !== undefined) s.drop = cloneValue(snap.drop);
  if (snap.nextDrop !== undefined) s.nextDrop = snap.nextDrop;
  if (snap.zones !== undefined) s.zones = cloneValue(snap.zones);
  else if (Array.isArray(s.zones)) s.zones = [];
  if (snap.strikes !== undefined) s.strikes = cloneValue(snap.strikes);
  else if (Array.isArray(s.strikes)) s.strikes = [];
  if (snap.metalDebris !== undefined) s.metalDebris = cloneValue(snap.metalDebris);
  else if (Array.isArray(s.metalDebris)) s.metalDebris = [];
  if (snap.mpWinner !== undefined) s.mpWinner = snap.mpWinner;
  if (snap.nextEventId !== undefined) s.nextEventId = snap.nextEventId;
  for (const k of ['crown', 'duel']) {
    if (snap[k]) s[k] = cloneValue(snap[k]);
    else if (snap[k] === null) delete s[k];
  }
  // The weather only follows the clock, so it never has to be sent.
  if (s.weather && W && W.Weather) s.weather = W.Weather.weather(s);
  return s;
}

const HELD_KEYS = ['analog', 'holdBrake', 'fire', 'boost', 'drift', 'special', 'freeze', 'shield', 'mine', 'hop', 'rear'];

// The host drives cars with what friends send, so only known keys get through,
// and only as the kind of value the match expects.
function cleanInput(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const k of ['steer', 'gas']) out[k] = Number.isFinite(src[k]) ? Math.max(-1, Math.min(1, src[k])) : 0;
  for (const k of HELD_KEYS) out[k] = src[k] === true;
  if (typeof src.weapon === 'string' && Number.isFinite(src.weaponRev)) {
    out.weapon = src.weapon;
    out.weaponRev = src.weaponRev;
  }
  return out;
}

function hasDiscreteEdge(prev, next) {
  if (!next || typeof next !== 'object') return false;
  for (let i = 0; i < DISCRETE_KEYS.length; i++) {
    const k = DISCRETE_KEYS[i];
    if (Boolean(next[k]) !== Boolean(prev && prev[k])) return true;
  }
  if (next.weapon !== undefined && next.weapon !== (prev && prev.weapon)) return true;
  return false;
}

function snapshotProps(s) {
  if (!s || !Array.isArray(s.props)) return null;
  const out = new Array(s.props.length);
  for (let i = 0; i < s.props.length; i++) {
    const p = s.props[i];
    out[i] = p ? [p.hp, p.broken, p.brokenAt !== undefined, p.brokenAt] : null;
  }
  return out;
}

function recordPropDiffs(s, before, undoMap) {
  if (!s || !Array.isArray(s.props) || !before) return;
  const len = Math.min(s.props.length, before.length);
  for (let i = 0; i < len; i++) {
    const p = s.props[i];
    const b = before[i];
    if (!p || !b) continue;
    const hasAt = p.brokenAt !== undefined;
    if (p.hp !== b[0] || p.broken !== b[1] || hasAt !== b[2] || p.brokenAt !== b[3]) {
      if (!undoMap.has(i)) undoMap.set(i, b);
    }
  }
}

function restoreProps(s, undoMap) {
  if (!s || !Array.isArray(s.props) || !undoMap.size) return;
  for (const [i, b] of undoMap) {
    const p = s.props[i];
    if (!p) continue;
    p.hp = b[0];
    p.broken = b[1];
    if (b[2]) p.brokenAt = b[3];
    else delete p.brokenAt;
  }
  undoMap.clear();
}

function attachSocketListeners(ws, handlers) {
  if (typeof ws.addEventListener === 'function') {
    ws.addEventListener('open', handlers.open);
    ws.addEventListener('message', handlers.message);
    ws.addEventListener('close', handlers.close);
    ws.addEventListener('error', handlers.error);
  } else {
    ws.onopen = handlers.open;
    ws.onmessage = handlers.message;
    ws.onclose = handlers.close;
    ws.onerror = handlers.error;
  }
}

/**
 * Create a multiplayer session managing relay transport, handshake, lobby,
 * input throttling, snapshot interpolation, rollback/replay, and reconnects.
 */
function createSession(opts) {
  const o = opts || {};
  const world = o.world || W;
  const relayUrl = o.relayUrl || RELAY_URL;
  const createSocket = o.createSocket || ((url) => new WebSocket(url));
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const relay = o.relay || null;
  const now = o.now || (() => Date.now());
  const build = o.build !== undefined ? o.build : DEFAULT_BUILD;
  const stepDt = o.dt || 1 / 60;
  const interpDelayMs = o.interpDelayMs !== undefined ? o.interpDelayMs : DEFAULT_INTERP_DELAY_MS;
  const snapThreshold = o.snapThreshold !== undefined ? o.snapThreshold : DEFAULT_SNAP_THRESHOLD;
  const reconnectWindowMs = o.reconnectWindowMs !== undefined ? o.reconnectWindowMs : DEFAULT_RECONNECT_WINDOW_MS;

  let role = o.role || null; // 'host' | 'guest'
  let roomCode = o.code ? String(o.code).trim().toUpperCase() : null;
  let ws = null;
  let closed = false;
  let joined = false; // the room has let this page in, so a lost line is worth waiting for
  let recovery = null;
  let localId = role === 'host' ? 0 : null;
  let token = o.token || makeToken();
  let profile = {
    name: cleanName(o.name, role === 'host' ? 'Host' : 'Driver'),
    car: Number.isInteger(o.car) ? o.car : 0,
    looks: o.looks ? cloneValue(o.looks) : null,
    ready: !!o.ready,
  };

  // Host state
  let inMatch = false;
  let roundId = 0;
  let lastMatchInit = null;
  let lobbySettings = o.settings ? cloneValue(o.settings) : {};
  let lastSentEid = 0;
  let snapTick = 0;
  let sentLists = {}; // the last text sent for each steady list
  const seats = new Map(); // seatId -> seat record
  const waiting = new Map(); // peerId -> next-round hello
  const peerToSeat = new Map(); // peerId -> seatId
  const wonBefore = new Map(); // a friend's key -> rounds won, for as long as the room is open

  // Guest / shared netcode state
  let guestPlayers = [];
  let attachedState = null;
  let lastSeenEid = 0;
  let seq = 0;
  let unacked = [];
  let hasSnapped = false;
  let localPropUndo = new Map();
  let snapBuffer = [];
  let keptLists = {}; // the guest's copy of the steady lists
  let blend = { x: 0, y: 0, remainMs: 0, durationMs: BLEND_DURATION_MS, lastAt: now() };

  // Input throttle state
  let lastSentAt = -Infinity;
  let lastSentInput = null;
  let lastRawInput = null;
  let pendingInput = null;
  let pendingSeq = 0;
  let pendingEdge = false;
  let sendTimes = [];
  let hornAt = -Infinity;

  // The last minute of the line, for the connection report: [when, value].
  const line = { rtt: [], gap: [], fix: [] };
  let unconfirmed = []; // [seq, when it was sent]
  let snapAt = null;
  let reconnects = 0;

  function noteLine(kind, value) {
    const t = now(), list = line[kind];
    list.push([t, value]);
    while (t - list[0][0] > LINE_MS) list.shift();
  }

  function lineReport() {
    const t = now(), out = { reconnects };
    for (const kind of Object.keys(line)) {
      const v = line[kind].filter((q) => t - q[0] <= LINE_MS).map((q) => q[1]).sort((a, b) => a - b);
      out[kind] = v.length ? { mid: v[v.length >> 1], high: v[Math.floor((v.length - 1) * 0.95)], worst: v.at(-1) } : null;
    }
    return out;
  }

  function initHostSeat() {
    seats.set(0, {
      peerId: 0,
      seatId: 0,
      token: null,
      name: profile.name,
      car: profile.car,
      looks: profile.looks ? cloneValue(profile.looks) : null,
      ready: true,
      wins: 0,
      connected: true,
      aiTakeover: false,
      disconnectedAt: null,
      lastAck: 0,
      lastInput: {},
    });
    peerToSeat.set(0, 0);
  }

  function publicSeat(seat) {
    return {
      peerId: seat.peerId,
      seatId: seat.seatId,
      name: seat.name,
      car: seat.car,
      looks: seat.looks ? cloneValue(seat.looks) : null,
      ready: !!seat.ready,
      wins: seat.wins,
      connected: !!seat.connected,
      aiTakeover: !!seat.aiTakeover,
    };
  }

  function getPlayers() {
    if (role === 'host') {
      expireDisconnected();
      return Array.from(seats.values())
        .sort((a, b) => a.seatId - b.seatId)
        .map(publicSeat);
    }
    return guestPlayers.map((p) => ({ ...p, looks: p.looks ? cloneValue(p.looks) : null }));
  }

  const rawSend = (obj) => sendText(JSON.stringify(obj));

  function sendText(text) {
    if (!ws || closed) return false;
    try {
      ws.send(text);
      return true;
    } catch {
      return false;
    }
  }

  function sendTo(peerId, msg) {
    if (role !== 'host') return false;
    return rawSend({ to: peerId, m: msg });
  }

  function broadcast(msg) {
    if (role !== 'host') return false;
    return rawSend({ to: '*', m: msg });
  }

  function emitLobby() {
    if (role !== 'host') return;
    const players = getPlayers();
    const msg = { t: 'lobby', code: roomCode, players, hostBuild: build, settings: cloneValue(lobbySettings) };
    broadcast(msg);
    if (o.onLobby) o.onLobby({ code: roomCode, role, localId: 0, players, hostBuild: build, settings: cloneValue(lobbySettings) });
  }

  function emitPeerStatus(peerId, seatId, status, seat) {
    const players = getPlayers();
    const player = seat ? publicSeat(seat) : null;
    if (o.onPeerStatus) o.onPeerStatus({ peerId, seatId, status, players, player });
    if (role === 'host' && (status === 'ai_takeover' || status === 'reconnected' || status === 'expired')) {
      broadcast({ t: 'peer_status', peerId, seatId, status, players });
    }
  }

  function expireDisconnected() {
    if (role !== 'host') return;
    for (const seat of seats.values()) {
      if (seat.seatId === 0 || seat.connected || !seat.token || isHeld(seat)) continue;
      if (inMatch) {
        seat.token = null;
        seat.aiTakeover = true;
        emitPeerStatus(seat.peerId, seat.seatId, 'expired', seat);
      } else {
        seats.delete(seat.seatId);
        emitPeerStatus(seat.peerId, seat.seatId, 'left', seat);
        emitLobby();
      }
    }
  }

  // A friend whose line dropped has a short while to come back to the same seat.
  function isHeld(seat) {
    return !!seat.token && now() - seat.disconnectedAt < reconnectWindowMs;
  }

  function allocateSeatId(preferredId) {
    if (preferredId >= 1 && preferredId <= 3 && !seats.has(preferredId)) return preferredId;
    for (let id = 1; id <= 3; id++) {
      if (!seats.has(id)) return id;
    }
    return -1;
  }

  function handleHostHello(peerId, msg) {
    if (peerToSeat.has(peerId) || waiting.has(peerId)) return; // one seat for each friend
    const guestBuild = msg.build;
    if (guestBuild !== build) {
      sendTo(peerId, { t: 'mismatch', hostBuild: build, guestBuild });
      return;
    }
    expireDisconnected();
    const guestToken = typeof msg.token === 'string' && msg.token ? msg.token : null;

    let seat = null;
    if (guestToken) {
      for (const q of seats.values()) {
        // The relay can be slow to notice a lost line, so the key is enough.
        if (q.seatId > 0 && q.token === guestToken) { seat = q; break; }
      }
    }
    if (!seat) {
      if (inMatch) {
        waiting.set(peerId, msg);
        sendTo(peerId, { t: 'queued' });
        return;
      }
      seatGuest(peerId, msg, guestToken);
      emitLobby();
      return;
    }
    if (peerToSeat.get(seat.peerId) === seat.seatId) peerToSeat.delete(seat.peerId);
    seat.peerId = peerId;
    seat.connected = true;
    seat.left = false;
    seat.loaded = true;
    seat.aiTakeover = false;
    seat.disconnectedAt = null;
    seat.lastInput = {};
    seat.taps = {};
    seat.lastAck = 0; // their page counts from the start again
    // Between rounds they may have changed car or pressed Ready while away.
    if (!inMatch) updateSeat(seat, { ...msg, ready: msg.ready === true });
    peerToSeat.set(peerId, seat.seatId);
    sendTo(peerId, { t: 'welcome_peer', peerId, seatId: seat.seatId, reconnected: inMatch, token: seat.token });
    if (inMatch) {
      sentLists = {}; // whoever is back has none of them yet
      sendTo(peerId, { t: 'match:init', ...cloneValue(lastMatchInit), localId: seat.seatId, reconnected: true });
    }
    emitPeerStatus(peerId, seat.seatId, 'reconnected', seat);
    emitLobby();
  }

  function updateSeat(seat, msg) {
    if (msg.name !== undefined) seat.name = cleanName(msg.name, seat.name);
    if (Number.isInteger(msg.car)) seat.car = msg.car;
    if (msg.looks !== undefined) seat.looks = msg.looks ? cloneValue(msg.looks) : null;
    if (msg.ready !== undefined) seat.ready = !!msg.ready;
  }

  function seatGuest(peerId, msg, guestToken) {
    let seatId = allocateSeatId(peerId);
    if (seatId < 0) {
      // A seat kept for someone away must not turn away a friend who is here.
      const away = Array.from(seats.values()).find((q) => q.seatId > 0 && !q.connected);
      if (away) { seats.delete(away.seatId); seatId = away.seatId; }
    }
    if (seatId < 0) {
      sendTo(peerId, { t: 'room_full' });
      return;
    }
    const seat = {
      peerId,
      seatId,
      token: guestToken || makeToken(),
      name: cleanName(msg.name, 'Driver ' + seatId),
      car: Number.isInteger(msg.car) ? msg.car : 0,
      looks: msg.looks ? cloneValue(msg.looks) : null,
      ready: false,
      wins: wonBefore.get(guestToken) || 0,
      connected: true,
      aiTakeover: false,
      disconnectedAt: null,
      lastAck: 0,
      lastInput: {},
      taps: {},
    };
    seats.set(seatId, seat);
    peerToSeat.set(peerId, seatId);
    sendTo(peerId, { t: 'welcome_peer', peerId, seatId, reconnected: false, token: seat.token });
    emitPeerStatus(peerId, seatId, 'joined', seat);
  }

  function handleHostPeerMessage(peerId, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      handleHostHello(peerId, msg);
      return;
    }
    const seatId = peerToSeat.get(peerId);
    const seat = seatId !== undefined ? seats.get(seatId) : null;
    if (!seat || seatId === 0) return;

    if (msg.t === 'profile') {
      updateSeat(seat, msg);
      emitLobby();
      return;
    }
    if (msg.t === 'bye') {
      seat.left = true; // They chose to go, so only a match keeps their car, with a bot in it.
      seat.heardAt = undefined;
      if (!inMatch) handleHostPeerLeave(peerId);
      return;
    }
    if (msg.t === 'loaded' && inMatch && msg.roundId === roundId) {
      seat.loaded = true;
      return;
    }
    if (msg.t === 'away' && inMatch) {
      seat.heardAt = undefined; // They looked away. That is not the line.
      seat.lastInput = {};
      seat.taps = {};
      seat.aiTakeover = true;
      return;
    }
    if (msg.t === 'horn') {
      if (inMatch) o.onHorn?.(seatId); // The page decides what it sounds like, and how often.
      return;
    }
    if (msg.t === 'inp') {
      if (inMatch && seat.heardAt !== undefined) noteLine('gap', now() - seat.heardAt);
      seat.inputAt = seat.heardAt = now();
      seat.aiTakeover = false;
      if (typeof msg.seq === 'number' && msg.seq >= seat.lastAck) {
        seat.lastAck = msg.seq;
      }
      const input = cleanInput(msg.input);
      // A quick press can start and end between two steps. Keep it until one has seen it.
      for (const k of HELD_KEYS) if (input[k] && !seat.lastInput[k]) seat.taps[k] = true;
      seat.lastInput = input;
      if (o.onInput) o.onInput(seatId, { seq: seat.lastAck, input: seat.lastInput, peerId });
    }
  }

  function handleHostPeerLeave(peerId) {
    waiting.delete(peerId);
    const seatId = peerToSeat.get(peerId);
    if (seatId === undefined || seatId === 0) return;
    peerToSeat.delete(peerId);
    const seat = seats.get(seatId);
    if (!seat) return;
    seat.connected = false;
    seat.disconnectedAt = now();
    seat.lastInput = {};
    seat.taps = {};
    if (inMatch) seat.aiTakeover = true;
    else if (seat.left) seats.delete(seatId);
    emitPeerStatus(peerId, seatId, inMatch ? 'ai_takeover' : seat.left ? 'left' : 'away', seat);
    emitLobby();
  }

  function resetMatchClientState(resetEid) {
    if (resetEid) lastSeenEid = 0;
    seq = 0;
    unacked = [];
    hasSnapped = false;
    localPropUndo.clear();
    snapBuffer = [];
    keptLists = {};
    blend = { x: 0, y: 0, remainMs: 0, durationMs: BLEND_DURATION_MS, lastAt: now() };
    lastSentAt = -Infinity;
    lastSentInput = null;
    lastRawInput = null;
    pendingInput = null;
    pendingSeq = 0;
    pendingEdge = false;
    sendTimes = [];
    unconfirmed = [];
    snapAt = null;
  }

  function handleGuestMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'bye') {
      close();
      o.onHostLeft?.({ code: roomCode, refresh: msg.refresh === true });
      return;
    }
    if (msg.t === 'mismatch') {
      close();
      if (o.onMismatch) o.onMismatch({ hostBuild: msg.hostBuild, guestBuild: msg.guestBuild });
      return;
    }
    if (msg.t === 'welcome_peer') {
      localId = msg.seatId;
      if (msg.token) token = msg.token;
      joined = true;
      if (recovery && !msg.reconnected && inMatch) { inMatch = false; profile.ready = false; } // Round ended while offline.
      return;
    }
    if (msg.t === 'queued') {
      if (recovery && inMatch) { failConnection({ reason: 'Seat expired' }); return; }
      joined = true;
      finishRecovery();
      o.onQueued?.();
      return;
    }
    if (msg.t === 'lobby') {
      if (!Array.isArray(msg.players) || !msg.players.some(p => p.seatId === localId)) return;
      if (recovery && !inMatch) finishRecovery();
      guestPlayers = Array.isArray(msg.players) ? cloneValue(msg.players) : [];
      if (o.onLobby) {
        o.onLobby({
          code: msg.code || roomCode,
          role,
          localId,
          players: getPlayers(),
          hostBuild: msg.hostBuild,
          settings: msg.settings || {},
        });
      }
      return;
    }
    if (msg.t === 'peer_status') {
      if (localId === null) return;
      if (Array.isArray(msg.players)) guestPlayers = cloneValue(msg.players);
      if (o.onPeerStatus) {
        const players = getPlayers();
        o.onPeerStatus({
          peerId: msg.peerId,
          seatId: msg.seatId,
          status: msg.status,
          players,
          player: players.find((p) => p.seatId === msg.seatId) || null,
        });
      }
      return;
    }
    if (msg.t === 'match:init') {
      // Someone who dropped between rounds comes back to a round they have not seen.
      const sameRound = msg.reconnected && msg.roundId === roundId;
      inMatch = true;
      roundId = msg.roundId;
      if (sameRound && attachedState) restoreProps(attachedState, localPropUndo);
      if (msg.localId !== undefined) localId = msg.localId;
      resetMatchClientState(!sameRound);
      if (o.onMatchInit) o.onMatchInit(msg);
      finishRecovery();
      return;
    }
    if (msg.t === 'snap') {
      if (snapAt !== null) noteLine('gap', now() - snapAt);
      snapAt = now();
      for (const k of STEADY_KEYS) {
        if (msg[k] !== undefined) keptLists[k] = msg[k];
        else if (msg.same && msg.same.includes(k)) msg[k] = keptLists[k];
      }
      delete msg.same;
      if (attachedState) {
        reconcile(attachedState, msg);
      } else {
        pushRemoteSnap(msg);
        const { newEvents, newImpacts } = consumeEids(msg);
        if (newEvents.length && o.onEvents) o.onEvents(newEvents);
        if (newImpacts.length && o.onImpacts) o.onImpacts(newImpacts);
        if (o.onSnap) {
          o.onSnap(msg, { ack: msg.ack, applied: false, error: 0, blend: getErrorOffset(), snapped: false, newEvents, newImpacts });
        }
      }
      return;
    }
    if (msg.t === 'match:end') {
      if (!inMatch || localId === null) return;
      inMatch = false;
      profile.ready = false;
      if (o.onMatchEnd) o.onMatchEnd(msg);
      return;
    }
    if (msg.t === 'room_full') {
      failConnection({ code: 4001 });
    }
  }

  function handleMessageEvent(ev) {
    const raw = ev && ev.data !== undefined ? ev.data : ev;
    let msg;
    try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.sys === 'welcome') {
      roomCode = msg.code || roomCode;
      if (role === 'guest') {
        localId = null; // Relay peer numbers can differ from the seat assigned by the host.
        rawSend({
          t: 'hello',
          build,
          token,
          name: profile.name,
          car: profile.car,
          looks: profile.looks,
          ready: profile.ready,
        });
      } else if (role === 'host') {
        localId = 0;
        joined = true;
        if (!seats.has(0)) initHostSeat();
        // Let returning drivers catch up with the reopened room before bots move.
        if (recovery) recovery.resumeAt = now() + 3000;
      }
      return;
    }
    if (msg.sys === 'peer_join') {
      // Wait for guest `hello` handshake before adding to roster.
      return;
    }
    if (msg.sys === 'peer_leave') {
      if (role === 'host') handleHostPeerLeave(msg.peerId);
      return;
    }
    if (msg.sys === 'host_left') {
      if (joined) recover();
      else {
        close();
        guestPlayers = [];
        o.onHostLeft?.({ code: roomCode });
      }
      return;
    }

    if (role === 'host' && msg.from !== undefined && msg.m !== undefined) {
      handleHostPeerMessage(msg.from, msg.m);
      return;
    }
    if (role === 'guest') {
      handleGuestMessage(msg);
    }
  }

  function connectSocket(code, wsRole) {
    closed = false;
    roomCode = String(code || '').trim().toUpperCase();
    const url = `${toWsBase(relayUrl)}/ws?code=${encodeURIComponent(roomCode)}&role=${wsRole}`;
    const socket = ws = relay ? relay.connect({ code: roomCode, role: wsRole, url }) : createSocket(url);
    attachSocketListeners(socket, {
      open() {},
      message(ev) {
        if (!closed && ws === socket) handleMessageEvent(ev);
      },
      close(ev) {
        if (closed || ws !== socket) return;
        ws = null;
        // 4001 means a full room to a guest, or our old host socket still closing. The
        // relay may count a guest's own lost line, so one on the way back tries again.
        if (joined && (recovery || role === 'host' || ev?.code !== 4001)) recover();
        else failConnection({ code: ev?.code, reason: ev?.reason });
      },
      error(err) {
        if (!closed && ws === socket && !recovery) o.onError?.(err);
      },
    });
    return ws;
  }

  async function createRoom() {
    role = 'host';
    localId = 0;
    inMatch = false;
    joined = false;
    lastSentEid = 0;
    snapTick = 0;
    seats.clear();
    waiting.clear();
    peerToSeat.clear();
    initHostSeat();
    let code;
    if (relay) {
      const res = await relay.createRoom();
      code = res && res.code;
    } else {
      if (!fetchImpl) throw new Error('fetch is unavailable');
      const res = await fetchImpl(`${toHttpBase(relayUrl)}/room`, { method: 'POST' });
      if (!res.ok) throw new Error(`Failed to create room (${res.status})`);
      const data = await res.json();
      code = data && data.code;
    }
    if (!code) throw new Error('Relay returned no room code');
    connectSocket(code, 'create');
    return { code: roomCode };
  }

  async function joinRoom(code, joinOpts) {
    role = 'guest';
    joined = false;
    if (joinOpts && joinOpts.token) token = joinOpts.token;
    if (joinOpts && joinOpts.name !== undefined) profile.name = cleanName(joinOpts.name, profile.name);
    if (joinOpts && Number.isInteger(joinOpts.car)) profile.car = joinOpts.car;
    if (joinOpts && joinOpts.looks !== undefined) profile.looks = joinOpts.looks ? cloneValue(joinOpts.looks) : null;
    resetMatchClientState(true);
    connectSocket(code, 'join');
    return { code: roomCode };
  }

  function disconnect() {
    const socket = ws;
    ws = null; // Ignore late messages and close events from a replaced socket.
    try { socket?.close(1000, 'closed'); } catch {}
  }

  function close(reason = 'leave') {
    if (closed) return;
    if (role === 'host' && ws) broadcast({ t: 'bye', refresh: reason === 'refresh' });
    else if (localId !== null) rawSend({ t: 'bye' });
    closed = true;
    recovery = null;
    if (localId !== null) queueMicrotask(disconnect); // Send the last notice before closing.
    else disconnect();
  }

  function failConnection(info) {
    recovery = null;
    closed = true;
    disconnect();
    o.onClose?.(info);
  }

  function finishRecovery() {
    if (!recovery) return;
    recovery = null;
    reconnects++;
    o.onReconnected?.({ inMatch });
  }

  // A room belongs to this page. Swap only the transport, preserving the host's
  // world, seat keys and event sequence, or the guest's picture and room key.
  function recover() {
    if (!joined || closed) return;
    disconnect();
    const t = now(), first = !recovery;
    if (first) {
      recovery = { deadline: t + reconnectWindowMs, next: t, returning: [] };
      pendingInput = null;
    }
    if (role === 'host') {
      waiting.clear();
      peerToSeat.clear();
      peerToSeat.set(0, 0);
      recovery.resumeAt = null;
      for (const seat of seats.values()) {
        if (!seat.seatId || !seat.connected) continue;
        recovery.returning.push(seat);
        seat.connected = false;
        seat.aiTakeover = inMatch;
        seat.disconnectedAt = t;
      }
    }
    if (first) o.onReconnecting?.();
    retryConnection();
  }

  function retryConnection() {
    const t = now();
    if (recovery.resumeAt != null) {
      if (t >= recovery.resumeAt || t >= recovery.deadline || recovery.returning.every(s => s.connected)) finishRecovery();
      return;
    }
    if (t >= recovery.deadline) { failConnection({ reason: 'Reconnect timed out' }); return; }
    if (ws && t < recovery.attemptUntil) return;
    if (t < recovery.next) return;
    disconnect();
    recovery.next = t + 1000;
    recovery.attemptUntil = t + 3000; // A refused join can take several seconds to close.
    try { connectSocket(roomCode, role === 'host' ? 'create' : 'join'); }
    catch { /* Still offline. The same deadline applies to every attempt. */ }
  }

  function updateHostProfile(patch) {
    if (role !== 'host') return;
    const hostSeat = seats.get(0);
    if (!hostSeat) return;
    if (patch.name !== undefined) { profile.name = cleanName(patch.name, hostSeat.name); hostSeat.name = profile.name; }
    if (Number.isInteger(patch.car)) { profile.car = patch.car; hostSeat.car = patch.car; }
    if (patch.looks !== undefined) { profile.looks = patch.looks ? cloneValue(patch.looks) : null; hostSeat.looks = profile.looks; }
    if (patch.ready !== undefined) { profile.ready = !!patch.ready; hostSeat.ready = !!patch.ready; }
    emitLobby();
  }

  function updateSettings(settings) {
    if (role !== 'host') return;
    lobbySettings = { ...lobbySettings, ...(settings ? cloneValue(settings) : {}) };
    emitLobby();
  }

  function sendProfile(patch) {
    if (patch.name !== undefined) profile.name = cleanName(patch.name, profile.name);
    if (Number.isInteger(patch.car)) profile.car = patch.car;
    if (patch.looks !== undefined) profile.looks = patch.looks ? cloneValue(patch.looks) : null;
    if (patch.ready !== undefined) profile.ready = !!patch.ready;
    if (role === 'host') {
      updateHostProfile(patch);
      return true;
    }
    return rawSend({ t: 'profile', name: profile.name, car: profile.car, looks: profile.looks, ready: profile.ready });
  }

  function startMatch(initPayload) {
    if (role !== 'host') return null;
    inMatch = true;
    lastSentEid = 0;
    snapTick = 0;
    sentLists = {};
    lastMatchInit = { ...cloneValue(initPayload), roundId: ++roundId };
    for (const seat of seats.values()) {
      seat.loaded = seat.seatId === 0;
      seat.inputAt = seat.heardAt = undefined;
      seat.aiTakeover = !seat.connected;
      seat.lastAck = 0;
      seat.lastInput = {};
      seat.taps = {};
    }
    for (const seat of seats.values()) {
      if (seat.seatId === 0 || !seat.connected) continue;
      sendTo(seat.peerId, { t: 'match:init', ...cloneValue(lastMatchInit), localId: seat.seatId });
    }
    return lastMatchInit;
  }

  function endMatch(endPayload) {
    if (role !== 'host') return;
    inMatch = false;
    lastMatchInit = null;
    const champion = seats.get(endPayload?.winner);
    if (champion && !champion.aiTakeover) {
      champion.wins++;
      if (champion.token) wonBefore.set(champion.token, champion.wins);
    }
    for (const [seatId, seat] of Array.from(seats.entries())) {
      if (seatId === 0) { seat.ready = true; continue; }
      if (!seat.connected && (seat.left || !isHeld(seat))) {
        seats.delete(seatId);
      } else {
        seat.aiTakeover = false;
        seat.ready = false;
      }
    }
    broadcast({ t: 'match:end', ...(endPayload ? cloneValue(endPayload) : {}) });
    for (const [peerId, msg] of waiting) {
      seatGuest(peerId, msg, typeof msg.token === 'string' ? msg.token : null);
    }
    waiting.clear();
    emitLobby();
  }

  function broadcastSnap(s, meta) {
    if (role !== 'host') return null;
    expireDisconnected();
    const m = meta || {};
    const useLastEid = m.lastSentEid !== undefined ? m.lastSentEid : lastSentEid;
    const tick = m.tick !== undefined ? m.tick : ++snapTick;
    const baseSnap = encodeSnap(s, { ...m, tick, lastSentEid: useLastEid });
    let maxEid = useLastEid;
    for (let i = 0; i < baseSnap.ev.length; i++) maxEid = Math.max(maxEid, baseSnap.ev[i].eid);
    for (let i = 0; i < baseSnap.imp.length; i++) maxEid = Math.max(maxEid, baseSnap.imp[i].eid);
    if (m.lastSentEid === undefined) lastSentEid = maxEid;
    const parts = [];
    const same = [];
    for (const k of Object.keys(baseSnap)) {
      if (k === 'ack') continue;
      const text = JSON.stringify(baseSnap[k], trimNumber);
      if (text === undefined) continue;
      if (STEADY_KEYS.includes(k)) {
        if (sentLists[k] === text) { same.push(k); continue; }
        sentLists[k] = text;
      }
      parts.push(`"${k}":${text}`);
    }
    for (const k of Object.keys(sentLists)) if (baseSnap[k] === undefined) delete sentLists[k];
    const body = `${parts.join(',')},"same":${JSON.stringify(same)}`;
    for (const seat of seats.values()) {
      if (seat.seatId === 0 || !seat.connected) continue;
      sendText(`{"to":${JSON.stringify(seat.peerId)},"m":{"t":"snap","ack":${JSON.stringify(seat.lastAck)},${body}}}`);
    }
    return { snap: baseSnap, lastSentEid: maxEid };
  }

  function getGuestInputs() {
    expireDisconnected();
    const out = {};
    for (const seat of seats.values()) {
      if (seat.seatId === 0) continue;
      if (seat.aiTakeover || !seat.connected) {
        out[seat.seatId] = null; // Explicit bot control, distinct from a quiet human.
        continue;
      }
      if (now() - seat.inputAt >= 1000) {
        seat.lastInput = cleanInput({});
        seat.taps = {};
        seat.inputAt = undefined;
      }
      out[seat.seatId] = { ...seat.lastInput, ...seat.taps };
      seat.taps = {};
    }
    return out;
  }

  function getGuestAcks() {
    const out = {};
    for (const seat of seats.values()) {
      if (seat.seatId === 0) continue;
      out[seat.seatId] = seat.lastAck;
    }
    return out;
  }

  function isAiTakeover(seatId) {
    expireDisconnected();
    const seat = seats.get(seatId);
    return !!(seat && seat.aiTakeover);
  }

  function pruneSendTimes(t) {
    while (sendTimes.length && t - sendTimes[0] >= HARD_CAP_WINDOW_MS) sendTimes.shift();
  }

  function tryFlushPending(t, force) {
    if (!pendingInput) return false;
    pruneSendTimes(t);
    if (sendTimes.length >= HARD_CAP_MSGS) return false;
    const sinceLast = t - lastSentAt;
    if (!force && !pendingEdge && sinceLast < STEADY_INTERVAL_MS) return false;
    const ok = rawSend({ t: 'inp', seq: pendingSeq, input: pendingInput });
    if (!ok) return false;
    lastSentAt = t;
    sendTimes.push(t);
    unconfirmed.push([pendingSeq, t]);
    if (unconfirmed.length > MAX_UNACKED) unconfirmed.shift();
    lastSentInput = cloneValue(pendingInput);
    pendingInput = null;
    pendingEdge = false;
    return true;
  }

  function sendInput(input, inputOpts) {
    const t = now();
    const cleanIn = input && typeof input === 'object' ? cloneValue(input) : {};
    const edge = hasDiscreteEdge(lastRawInput, cleanIn);
    lastRawInput = cleanIn;
    const inputSeq = inputOpts && typeof inputOpts.seq === 'number' ? inputOpts.seq : ++seq;
    pendingInput = cleanIn;
    pendingSeq = inputSeq;
    pendingEdge = pendingEdge || edge;
    return tryFlushPending(t);
  }

  function sendAway() {
    if (role !== 'guest') return;
    // A visibility change may be the last chance to send. Cancel even a capped tap.
    pendingInput = lastRawInput = null;
    pendingEdge = false;
    unacked = [];
    rawSend({ t: 'away' });
  }

  function sendHorn() {
    if (role !== 'guest' || !inMatch || now() - hornAt < 1000) return false;
    hornAt = now();
    return rawSend({ t: 'horn' });
  }

  function flushInput() {
    return tryFlushPending(now(), true);
  }

  function pushRemoteSnap(snap) {
    snapBuffer.push({ recvAt: now(), hostTime: (snap.time || 0) * 1000, snap });
    while (snapBuffer.length > MAX_SNAP_BUFFER) snapBuffer.shift();
  }

  function getInterpolatedCars(atMs) {
    if (!snapBuffer.length) return null;
    if (snapBuffer.length === 1) return snapBuffer[0].snap.cars.map((c) => ({ ...c }));
    const target = (atMs !== undefined ? atMs : now()) - interpDelayMs;
    const first = snapBuffer[0];
    const last = snapBuffer[snapBuffer.length - 1];
    if (target <= first.recvAt) return first.snap.cars.map((c) => ({ ...c }));
    if (target >= last.recvAt) return last.snap.cars.map((c) => ({ ...c }));

    let a = first;
    let b = last;
    for (let i = 0; i < snapBuffer.length - 1; i++) {
      if (target >= snapBuffer[i].recvAt && target <= snapBuffer[i + 1].recvAt) {
        a = snapBuffer[i];
        b = snapBuffer[i + 1];
        break;
      }
    }
    const span = b.recvAt - a.recvAt;
    const t = span > 0 ? Math.max(0, Math.min(1, (target - a.recvAt) / span)) : 1;
    const byId = new Map();
    for (let i = 0; i < a.snap.cars.length; i++) byId.set(a.snap.cars[i].id, a.snap.cars[i]);

    const out = [];
    for (let i = 0; i < b.snap.cars.length; i++) {
      const cb = b.snap.cars[i];
      const ca = byId.get(cb.id);
      if (!ca || Math.hypot((cb.x || 0) - (ca.x || 0), (cb.y || 0) - (ca.y || 0)) > snapThreshold) {
        out.push({ ...cb });
        continue;
      }
      const car = { ...cb };
      car.x = ca.x + (cb.x - ca.x) * t;
      car.y = ca.y + (cb.y - ca.y) * t;
      // On a hill the road height and the pitch change as smoothly as the place.
      for (const k of ['z', 'roadZ', 'airPitch', 'vx', 'vy']) if (cb[k] !== undefined && ca[k] !== undefined) car[k] = ca[k] + (cb[k] - ca[k]) * t;
      if (cb.a !== undefined && ca.a !== undefined) car.a = ca.a + angleGap(cb.a, ca.a) * t;
      out.push(car);
    }
    return out;
  }

  function consumeEids(snap) {
    const prevEid = lastSeenEid;
    let maxEid = prevEid;
    const newEvents = [];
    const newImpacts = [];
    if (Array.isArray(snap.ev)) {
      for (let i = 0; i < snap.ev.length; i++) {
        const ev = snap.ev[i];
        if (ev && typeof ev.eid === 'number' && ev.eid > prevEid) {
          newEvents.push(ev);
          if (ev.eid > maxEid) maxEid = ev.eid;
        }
      }
    }
    if (Array.isArray(snap.imp)) {
      for (let i = 0; i < snap.imp.length; i++) {
        const imp = snap.imp[i];
        if (imp && typeof imp.eid === 'number' && imp.eid > prevEid) {
          newImpacts.push(imp);
          if (imp.eid > maxEid) maxEid = imp.eid;
        }
      }
    }
    lastSeenEid = maxEid;
    return { newEvents, newImpacts };
  }

  function stepSilent(s, inputsMap, dt) {
    const savedEvents = s.events;
    const savedNextEid = s.nextEventId;
    const savedDirty = s.dirtyProps ? s.dirtyProps.slice() : undefined;
    const savedWinner = s.mpWinner;
    const propBefore = snapshotProps(s);
    s.events = [];
    try {
      world.step(s, inputsMap, dt);
    } finally {
      s.events = savedEvents;
      if (savedNextEid === undefined) delete s.nextEventId;
      else s.nextEventId = savedNextEid;
      if (savedDirty === undefined) delete s.dirtyProps;
      else s.dirtyProps = savedDirty;
      if (savedWinner === undefined) delete s.mpWinner;
      else s.mpWinner = savedWinner;
      recordPropDiffs(s, propBefore, localPropUndo);
    }
  }

  function predictStep(s, input, dt, predOpts) {
    const stepSize = dt || stepDt;
    const cleanIn = input && typeof input === 'object' ? cloneValue(input) : {};
    const curSeq = ++seq;
    unacked.push({ seq: curSeq, input: cleanIn });
    if (unacked.length > MAX_UNACKED) unacked.shift();
    if (s && localId !== null && s.cars && s.cars[localId]) {
      stepSilent(s, { [localId]: cleanIn }, stepSize);
    }
    if (!predOpts || predOpts.send !== false) {
      sendInput(cleanIn, { seq: curSeq });
    }
    return curSeq;
  }

  function getErrorOffset(atMs) {
    const t = atMs !== undefined ? atMs : now();
    const dtMs = Math.max(0, t - blend.lastAt);
    if (blend.remainMs <= 0) return { x: 0, y: 0, remainMs: 0 };
    const nextRemain = Math.max(0, blend.remainMs - dtMs);
    if (nextRemain <= 0) return { x: 0, y: 0, remainMs: 0 };
    const k = nextRemain / blend.durationMs;
    return { x: blend.x * k, y: blend.y * k, remainMs: nextRemain };
  }

  function advanceBlend(atMs) {
    const cur = getErrorOffset(atMs);
    const t = atMs !== undefined ? atMs : now();
    blend.remainMs = cur.remainMs;
    blend.lastAt = t;
    if (blend.remainMs <= 0) {
      blend.x = 0;
      blend.y = 0;
    }
    return cur;
  }

  function reconcile(s, snap) {
    pushRemoteSnap(snap);
    const { newEvents, newImpacts } = consumeEids(snap);

    const prevCar = (s && localId !== null && s.cars) ? s.cars[localId] : null;
    const hadPrev = hasSnapped && !!prevCar;
    const preX = prevCar ? prevCar.x : 0;
    const preY = prevCar ? prevCar.y : 0;
    const wasUp = prevCar?.hp > 0;

    // Undo any predicted crate/prop damage before applying authoritative deltas.
    restoreProps(s, localPropUndo);
    applySnap(s, snap, world.GARAGE);

    if (typeof snap.ack === 'number') {
      unacked = unacked.filter((entry) => entry.seq > snap.ack);
      let sent = null;
      while (unconfirmed.length && unconfirmed[0][0] <= snap.ack) sent = unconfirmed.shift()[1];
      if (sent !== null) noteLine('rtt', now() - sent);
    }

    let replayed = 0;
    if (s && localId !== null && s.cars && s.cars[localId] && unacked.length) {
      for (let i = 0; i < unacked.length; i++) {
        stepSilent(s, { [localId]: unacked[i].input }, stepDt);
        replayed++;
      }
    }

    hasSnapped = true;
    const postCar = (s && localId !== null && s.cars) ? s.cars[localId] : null;
    let error = 0;
    let snapped = false;
    const t = now();
    if (hadPrev && postCar) {
      const dx = preX - postCar.x;
      const dy = preY - postCar.y;
      error = Math.hypot(dx, dy);
      if (wasUp && postCar.hp > 0) noteLine('fix', error); // a respawn is not a correction
      if (error < BLEND_IGNORE_ERR) {
        blend = { x: 0, y: 0, remainMs: 0, durationMs: BLEND_DURATION_MS, lastAt: t };
      } else if (error <= BLEND_SNAP_ERR) {
        blend = { x: dx, y: dy, remainMs: BLEND_DURATION_MS, durationMs: BLEND_DURATION_MS, lastAt: t };
      } else {
        blend = { x: 0, y: 0, remainMs: 0, durationMs: BLEND_DURATION_MS, lastAt: t };
        snapped = true;
      }
    } else {
      blend = { x: 0, y: 0, remainMs: 0, durationMs: BLEND_DURATION_MS, lastAt: t };
    }

    const activeBlend = getErrorOffset(t);
    if (newEvents.length && o.onEvents) o.onEvents(newEvents);
    if (newImpacts.length && o.onImpacts) o.onImpacts(newImpacts);
    const info = { ack: snap.ack, applied: !!s, error, blend: activeBlend, snapped, replayed, newEvents, newImpacts };
    if (o.onSnap) o.onSnap(snap, info);
    return info;
  }

  return {
    createRoom,
    joinRoom,
    close,
    recover,
    tick() {
      if (recovery) { retryConnection(); return; }
      // The relay can release a seat long before the closing handshake returns.
      if (!closed && joined && ws?.readyState === 2) { recover(); return; }
      expireDisconnected();
      if (role === 'guest') tryFlushPending(now());
    },
    attachState(s) { attachedState = s; },
    getRole() { return role; },
    getCode() { return roomCode; },
    getToken() { return token; },
    getLocalId() { return localId; },
    setLocalId(id) { localId = id; },
    getPlayers,
    lineReport,
    isAiTakeover,
    updateHostProfile,
    updateSettings,
    sendProfile,
    startMatch,
    sendLoaded() { if (role === 'guest') rawSend({ t: 'loaded', roundId }); },
    loadingName() {
      for (const seat of seats.values()) if (seat.connected && !seat.loaded) return seat.name;
      return '';
    },
    endMatch,
    broadcastSnap,
    sendTo,
    broadcast,
    getGuestInputs,
    getGuestAcks,
    sendInput,
    sendAway,
    sendHorn,
    flushInput,
    predictStep,
    reconcile,
    pushRemoteSnap,
    getInterpolatedCars,
    getErrorOffset,
    advanceBlend,
    getLastSeenEid() { return lastSeenEid; },
    getUnackedCount() { return unacked.length; },
  };
}

return {
  RELAY_URL,
  encodeCar,
  decodeCar,
  encodeSnap,
  applySnap,
  createSession,
};
});
