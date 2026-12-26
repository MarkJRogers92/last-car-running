(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LCRMotion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var MAX_STEP_DIST_SQ = 36 * 36;
  var FIELDS = ['x', 'y', 'z', 'a', 'roadZ', 'airPitch', 'vx', 'vy'];
  var hasOwn = Object.prototype.hasOwnProperty;

  function clamp01(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function lerpAngle(a0, a1, t) {
    var d = (a1 - a0) % TWO_PI;
    if (d > Math.PI) d -= TWO_PI;
    else if (d < -Math.PI) d += TWO_PI;
    return a0 + d * t;
  }

  function isDead(o) {
    if (!o) return true;
    if (o.dead) return true;
    if (o.alive === false) return true;
    if (typeof o.hp === 'number' && o.hp <= 0) return true;
    return false;
  }

  function create() {
    var prevSource = null;
    var prevTime = NaN;
    var hasPrev = false;

    var prevCars = new Map();
    var prevShots = new Map();
    var prevHulks = new Map();
    var prevTruck = new Map(), truckProxies = new WeakMap(), renderTruck = [];

    var snapPool = [];
    var snapUsed = 0;

    var carProxies = new WeakMap();
    var shotProxies = new WeakMap();
    var hulkProxies = new WeakMap();

    var renderCars = [];
    var renderShots = [];
    var renderHulks = [];

    var viewObj = null;
    var viewProto = null;

    function allocSnap(o) {
      var snap = snapPool[snapUsed];
      if (!snap) {
        snap = {};
        snapPool[snapUsed] = snap;
      }
      snapUsed++;
      snap.x = o.x;
      snap.y = o.y;
      snap.z = o.z;
      snap.a = o.a;
      snap.roadZ = o.roadZ;
      snap.airPitch = o.airPitch;
      snap.vx = o.vx;
      snap.vy = o.vy;
      snap.deck = o.deck;
      snap.dead = isDead(o);
      snap.id = o.id;
      return snap;
    }

    function captureList(list, map) {
      map.clear();
      if (!Array.isArray(list)) return;
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (item && typeof item === 'object') {
          map.set(item, allocSnap(item));
        }
      }
    }

    function capture(s) {
      snapUsed = 0;
      if (!s || typeof s !== 'object') {
        prevSource = null;
        prevTime = NaN;
        hasPrev = false;
        prevCars.clear();
        prevShots.clear();
        prevHulks.clear();
        return;
      }
      prevSource = s;
      prevTime = s.time;
      hasPrev = true;
      captureList(s.cars, prevCars);
      captureList(s.shots, prevShots);
      captureList(s.hulks, prevHulks);
      var objective = s.convoy || s.broadcast;
      prevTruck.clear();
      if (objective?.target) prevTruck.set(objective.target, allocSnap(objective.target));
    }

    function renderList(srcList, outList, prevMap, proxyMap, t, canBlend) {
      var len = srcList.length;
      outList.length = len;
      for (var i = 0; i < len; i++) {
        var src = srcList[i];
        if (!src || typeof src !== 'object') {
          outList[i] = src;
          continue;
        }
        var proxy = proxyMap.get(src);
        if (!proxy) {
          proxy = Object.create(src);
          proxyMap.set(src, proxy);
        }
        var prev = canBlend ? prevMap.get(src) : null;
        var blend = !!(prev && prev.dead === isDead(src) && prev.id === src.id &&
          prev.deck === src.deck && (!Number.isFinite(prev.a) || !Number.isFinite(src.a) ||
          Math.abs(lerpAngle(prev.a, src.a, 1) - prev.a) <= .55));
        if (blend) {
          var px = prev.x, py = prev.y, pz = prev.z;
          var cx = src.x, cy = src.y, cz = src.z;
          if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(cx) || !Number.isFinite(cy)) {
            blend = false;
          } else {
            var dx = cx - px;
            var dy = cy - py;
            var dz = (Number.isFinite(pz) && Number.isFinite(cz)) ? (cz - pz) : 0;
            if (dx * dx + dy * dy + dz * dz > MAX_STEP_DIST_SQ) {
              blend = false;
            }
          }
        }
        for (var j = 0; j < FIELDS.length; j++) {
          var k = FIELDS[j];
          var curVal = src[k];
          if (typeof curVal === 'number') {
            if (Number.isFinite(curVal)) {
              var prevVal = prev ? prev[k] : NaN;
              if (blend && typeof prevVal === 'number' && Number.isFinite(prevVal)) {
                proxy[k] = k === 'a' ? lerpAngle(prevVal, curVal, t) : prevVal + (curVal - prevVal) * t;
              } else {
                proxy[k] = curVal;
              }
            } else {
              var fallback = prev ? prev[k] : NaN;
              proxy[k] = (typeof fallback === 'number' && Number.isFinite(fallback)) ? fallback : 0;
            }
          } else if (hasOwn.call(proxy, k)) {
            delete proxy[k];
          }
        }
        outList[i] = proxy;
      }
      return outList;
    }

    function view(s, alpha) {
      if (!s || typeof s !== 'object') return s;
      var t = clamp01(alpha);

      if (!viewObj || viewProto !== s) {
        viewObj = Object.create(s);
        viewProto = s;
      }

      var curTime = s.time;
      var canBlend = hasPrev && s === prevSource;
      if (canBlend && typeof prevTime === 'number' && Number.isFinite(prevTime) && typeof curTime === 'number' && Number.isFinite(curTime)) {
        var dt = curTime - prevTime;
        if (Math.abs(dt - 1/60) > 1e-6 || (hasOwn.call(viewObj, "time") && viewObj.time >= curTime)) {
          canBlend = false;
        }
      }

      if (typeof curTime === 'number') {
        if (Number.isFinite(curTime)) {
          if (canBlend && typeof prevTime === 'number' && Number.isFinite(prevTime)) {
            viewObj.time = prevTime + (curTime - prevTime) * t;
          } else {
            viewObj.time = curTime;
          }
        } else {
          viewObj.time = (typeof prevTime === 'number' && Number.isFinite(prevTime)) ? prevTime : 0;
        }
      } else if (hasOwn.call(viewObj, 'time')) {
        delete viewObj.time;
      }

      if (Array.isArray(s.cars)) {
        viewObj.cars = renderList(s.cars, renderCars, prevCars, carProxies, t, canBlend);
      } else if (hasOwn.call(viewObj, 'cars')) {
        delete viewObj.cars;
      }

      if (Array.isArray(s.shots)) {
        viewObj.shots = renderList(s.shots, renderShots, prevShots, shotProxies, t, canBlend);
      } else if (hasOwn.call(viewObj, 'shots')) {
        delete viewObj.shots;
      }

      if (Array.isArray(s.hulks)) {
        viewObj.hulks = renderList(s.hulks, renderHulks, prevHulks, hulkProxies, t, canBlend);
      } else if (hasOwn.call(viewObj, 'hulks')) {
        delete viewObj.hulks;
      }

      // Keep the escort truck in step with its convoy. Retire the view when the objective ends.
      for (var key of ['convoy', 'broadcast']) {
        if (s[key]?.target) {
          if (!hasOwn.call(viewObj, key) || Object.getPrototypeOf(viewObj[key]) !== s[key]) {
            viewObj[key] = Object.create(s[key]);
          }
          viewObj[key].target = renderList([s[key].target], renderTruck, prevTruck, truckProxies, t, canBlend)[0];
        } else if (hasOwn.call(viewObj, key)) delete viewObj[key];
      }
      return viewObj;
    }

    function reset() {
      prevSource = null;
      prevTime = NaN;
      hasPrev = false;
      prevCars.clear();
      prevShots.clear();
      prevHulks.clear();
      prevTruck.clear();
      renderTruck.length = 0;
      truckProxies = new WeakMap();
      snapPool.length = 0;
      snapUsed = 0;
      renderCars.length = 0;
      renderShots.length = 0;
      renderHulks.length = 0;
      carProxies = new WeakMap();
      shotProxies = new WeakMap();
      hulkProxies = new WeakMap();
      viewObj = null;
      viewProto = null;
    }

    return {
      capture: capture,
      view: view,
      reset: reset
    };
  }

  return {
    create: create
  };
});
