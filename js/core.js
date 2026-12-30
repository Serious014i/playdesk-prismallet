/*
 * Core helpers: state machine, seeded random numbers and swept collision.
 *
 * The state machine and the "sweep the ball, find the nearest intercept"
 * approach are adapted from open-source code by Jake Gordon and contributors,
 * Copyright (c) 2011-2016, MIT License. See LICENSE.
 */
var PM = window.PM || {};
window.PM = PM;

(function () {
  "use strict";

  PM.clamp = function (value, low, high) {
    return value < low ? low : value > high ? high : value;
  };

  PM.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  PM.random = function (seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  PM.StateMachine = {
    create: function (cfg) {
      var target = cfg.target || {};
      var can = {};
      cfg.events.forEach(function (event) {
        var from = [].concat(event.from);
        can[event.name] = (can[event.name] || []).concat(from);
        target[event.name] = PM.StateMachine.buildEvent(event.name, event.to);
      });
      target.current = "none";
      target.is = function (state) {
        return this.current === state;
      };
      target.can = function (name) {
        return can[name].indexOf(this.current) >= 0;
      };
      target.current = cfg.initial;
      return target;
    },

    buildEvent: function (name, to) {
      return function () {
        if (!this.can(name)) return false;
        var from = this.current;
        var leave = this["onleave" + from];
        if (leave) leave.apply(this, arguments);
        this.current = to;
        if (this.onchange) this.onchange(from, to);
        var enter = this["onenter" + to];
        if (enter) enter.apply(this, arguments);
        var after = this["onafter" + name];
        if (after) after.apply(this, arguments);
        return true;
      };
    }
  };

  function sweepCorner(px, py, dx, dy, r, cx, cy) {
    var fx = px - cx;
    var fy = py - cy;
    var a = dx * dx + dy * dy;
    var b = fx * dx + fy * dy;
    var c = fx * fx + fy * fy - r * r;
    if (a === 0 || b >= 0 || c < 0) return null;
    var disc = b * b - a * c;
    if (disc < 0) return null;
    var t = (-b - Math.sqrt(disc)) / a;
    if (t < 0 || t > 1) return null;
    return { t: t, nx: (fx + dx * t) / r, ny: (fy + dy * t) / r };
  }

  /*
   * Sweeps a circle along (dx, dy) against a box and returns the first contact
   * as { t, nx, ny }, or null. The surface tested is the box grown by the
   * radius with rounded corners: four offset edges and four corner arcs, so no
   * travel distance is ever long enough to skip through the box.
   */
  PM.sweepCircleBox = function (px, py, dx, dy, r, left, top, right, bottom) {
    var minX = Math.min(px, px + dx) - r;
    var maxX = Math.max(px, px + dx) + r;
    var minY = Math.min(py, py + dy) - r;
    var maxY = Math.max(py, py + dy) + r;
    if (maxX < left || minX > right || maxY < top || minY > bottom) return null;

    var nearX = PM.clamp(px, left, right);
    var nearY = PM.clamp(py, top, bottom);
    var ox = px - nearX;
    var oy = py - nearY;
    var gap = ox * ox + oy * oy;
    if (gap < r * r - 1e-9) {
      var nx;
      var ny;
      if (gap > 1e-12) {
        var length = Math.sqrt(gap);
        nx = ox / length;
        ny = oy / length;
      } else {
        var toLeft = px - left;
        var toRight = right - px;
        var toTop = py - top;
        var toBottom = bottom - py;
        var least = Math.min(toLeft, toRight, toTop, toBottom);
        nx = least === toLeft ? -1 : least === toRight ? 1 : 0;
        ny = nx !== 0 ? 0 : least === toTop ? -1 : 1;
      }
      return dx * nx + dy * ny < 0 ? { t: 0, nx: nx, ny: ny } : null;
    }

    var best = null;
    var t;
    var at;
    if (dx > 0 || dx < 0) {
      t = ((dx > 0 ? left - r : right + r) - px) / dx;
      at = py + dy * t;
      if (t >= -1e-9 && t <= 1 && at >= top && at <= bottom) {
        best = { t: Math.max(0, t), nx: dx > 0 ? -1 : 1, ny: 0 };
      }
    }
    if (dy > 0 || dy < 0) {
      t = ((dy > 0 ? top - r : bottom + r) - py) / dy;
      at = px + dx * t;
      if (t >= -1e-9 && t <= 1 && at >= left && at <= right && (!best || t < best.t)) {
        best = { t: Math.max(0, t), nx: 0, ny: dy > 0 ? -1 : 1 };
      }
    }
    for (var i = 0; i < 4; i += 1) {
      var hit = sweepCorner(px, py, dx, dy, r, i & 1 ? right : left, i & 2 ? bottom : top);
      if (hit && (!best || hit.t < best.t)) best = hit;
    }
    return best;
  };
})();
