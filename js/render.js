/*
 * Canvas drawing and effects. Everything is drawn from code: bricks are cut
 * once per size into small offscreen canvases, then stamped each frame.
 */
(function () {
  "use strict";

  var TAU = Math.PI * 2;
  var INK = "#0a0d14";
  var STRANDS = ["#ff4f63", "#58e08c", "#5a86ff"];
  var DROP_HUES = { multi: "#ffd147", laser: "#ff4f63", wide: "#4fd986" };
  var DROP_NAMES = { multi: "Split", laser: "Laser", wide: "Wide" };
  var MOODS = [
    ["#182338", "#0a0d14", "#36cbe8"],
    ["#2b1f2e", "#0b0c13", "#ff8b3e"],
    ["#1c1c3a", "#090a12", "#ab6dff"]
  ];

  function mix(hex, other, amount) {
    var out = "#";
    for (var i = 1; i < 7; i += 2) {
      var a = parseInt(hex.substr(i, 2), 16);
      var b = parseInt(other.substr(i, 2), 16);
      out += ("0" + Math.round(a + (b - a) * amount).toString(16)).slice(-2);
    }
    return out;
  }

  function alpha(hex, value) {
    var part = function (at) {
      return parseInt(hex.substr(at, 2), 16);
    };
    return "rgba(" + part(1) + "," + part(3) + "," + part(5) + "," + value + ")";
  }

  function roundBox(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function shape(ctx, fill, points) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (var i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  function surface(w, h) {
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    return canvas;
  }

  /* A slab with stepped bevels, like an emerald cut stone. */
  function cutStone(ctx, w, h, colors) {
    var d = h * 0.27;
    shape(ctx, colors.top, [0, 0, w, 0, w - d, d, d, d]);
    shape(ctx, colors.left, [0, 0, d, d, d, h - d, 0, h]);
    shape(ctx, colors.right, [w, 0, w, h, w - d, h - d, w - d, d]);
    shape(ctx, colors.bottom, [0, h, d, h - d, w - d, h - d, w, h]);
    shape(ctx, colors.table, [d, d, w - d, d, w - d, h - d, d, h - d]);
    shape(ctx, colors.glint, [d, d, w * 0.52, d, w * 0.36, h - d, d, h - d]);
  }

  function drawBrick(ctx, brick, hp, w, h) {
    var hue = brick.hue;
    ctx.save();
    roundBox(ctx, 0, 0, w, h, h * 0.16);
    ctx.clip();
    if (brick.kind === "steel") {
      var metal = ctx.createLinearGradient(0, 0, w, h);
      metal.addColorStop(0, "#77849a");
      metal.addColorStop(0.42, "#454f61");
      metal.addColorStop(0.5, "#8e9bb0");
      metal.addColorStop(0.58, "#3d4656");
      metal.addColorStop(1, "#2b3240");
      ctx.fillStyle = metal;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(0, 0, w, h * 0.09);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, h * 0.9, w, h * 0.1);
      ctx.fillStyle = "rgba(8,11,18,0.65)";
      [[0.09, 0.24], [0.91, 0.24], [0.09, 0.76], [0.91, 0.76]].forEach(function (at) {
        ctx.beginPath();
        ctx.arc(w * at[0], h * at[1], h * 0.075, 0, TAU);
        ctx.fill();
      });
    } else if (brick.kind === "core") {
      ctx.fillStyle = "#161b29";
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = h * 0.12;
      var ring = ctx.createLinearGradient(0, 0, w, 0);
      ["r", "o", "y", "g", "c", "b", "v"].forEach(function (key, index) {
        ring.addColorStop(index / 6, PM.HUES[key]);
      });
      ctx.strokeStyle = ring;
      roundBox(ctx, h * 0.07, h * 0.07, w - h * 0.14, h * 0.86, h * 0.14);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      for (var i = 0; i < 16; i += 1) {
        var reach = i % 2 ? h * 0.1 : i % 4 ? h * 0.22 : h * 0.36;
        var angle = (i / 16) * TAU;
        ctx.lineTo(w / 2 + Math.cos(angle) * reach * (i % 8 === 0 ? 1.5 : 1), h / 2 + Math.sin(angle) * reach);
      }
      ctx.fill();
    } else if (brick.kind === "crystal") {
      cutStone(ctx, w, h, {
        top: "#ffffff",
        left: "#c8f1f7",
        right: "#d9ccff",
        bottom: "#f3b9c6",
        table: "#dde6f2",
        glint: "#f6faff"
      });
    } else if (brick.max === 2) {
      cutStone(ctx, w, h, {
        top: mix(hue, "#ffffff", 0.62),
        left: mix(hue, "#ffffff", 0.24),
        right: mix(hue, "#0a0d14", 0.24),
        bottom: mix(hue, "#0a0d14", 0.5),
        table: mix(hue, "#0a0d14", 0.1),
        glint: mix(hue, "#ffffff", 0.16)
      });
    } else {
      ctx.fillStyle = hue;
      ctx.fillRect(0, 0, w, h);
      shape(ctx, mix(hue, "#ffffff", 0.24), [0, 0, w * 0.62, 0, w * 0.38, h, 0, h]);
      shape(ctx, mix(hue, "#0a0d14", 0.17), [w, h * 0.2, w, h, w * 0.6, h]);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(0, 0, w, h * 0.08);
      ctx.fillStyle = "rgba(10,13,20,0.28)";
      ctx.fillRect(0, h * 0.91, w, h * 0.09);
    }
    if (hp < brick.max && brick.kind !== "steel") {
      var worn = brick.max - hp;
      ctx.strokeStyle = "rgba(10,13,20,0.78)";
      ctx.lineWidth = Math.max(1, h * 0.065);
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(w * 0.3, 0);
      ctx.lineTo(w * 0.42, h * 0.38);
      ctx.lineTo(w * 0.33, h * 0.62);
      ctx.lineTo(w * 0.47, h);
      ctx.moveTo(w * 0.42, h * 0.38);
      ctx.lineTo(w * 0.62, h * 0.52);
      ctx.lineTo(w * 0.7, h * 0.3);
      if (worn > 1) {
        ctx.moveTo(w * 0.62, h * 0.52);
        ctx.lineTo(w * 0.74, h);
        ctx.moveTo(w * 0.7, h * 0.3);
        ctx.lineTo(w, h * 0.46);
        ctx.moveTo(w * 0.33, h * 0.62);
        ctx.lineTo(0, h * 0.5);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.particles = [];
    this.rings = [];
    this.floats = [];
    this.shakeLeft = 0;
    this.shakePower = 0;
    this.flash = 0;
    this.squash = 0;
    this.clock = 0;
    this.intro = 0;
    this.calm = false;
    this.tag = "";
  }

  var proto = Renderer.prototype;

  /* view: { width, height, ratio, left, top, scale, courtHeight } in CSS px. */
  proto.resize = function (view) {
    this.view = view;
    var ratio = view.ratio;
    this.canvas.width = Math.round(view.width * ratio);
    this.canvas.height = Math.round(view.height * ratio);
    this.unit = view.scale * ratio;
    this.originX = view.left * ratio;
    this.originY = view.top * ratio;
    this.sprites = {};
    this.backdrop = null;
    this.glows = {};
  };

  proto.brickSprite = function (brick) {
    var key = brick.kind + brick.hue + brick.max + ":" + brick.hp;
    var sprite = this.sprites[key];
    if (!sprite) {
      var gap = 0.055;
      var w = (brick.w - gap * 2) * this.unit;
      var h = (brick.h - gap * 2) * this.unit;
      sprite = surface(w, h);
      drawBrick(sprite.getContext("2d"), brick, brick.hp, w, h);
      this.sprites[key] = sprite;
    }
    return sprite;
  };

  proto.glow = function (hue) {
    var sprite = this.glows[hue];
    if (!sprite) {
      var size = Math.min(256, Math.ceil(this.unit * 4));
      sprite = surface(size, size);
      var ctx = sprite.getContext("2d");
      var fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      fade.addColorStop(0, alpha(hue, 0.6));
      fade.addColorStop(0.35, alpha(hue, 0.2));
      fade.addColorStop(1, alpha(hue, 0));
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, size, size);
      this.glows[hue] = sprite;
    }
    return sprite;
  };

  proto.paintBackdrop = function (world) {
    var tag = world.stage + ":" + world.height;
    if (this.backdrop && this.tag === tag) return;
    this.tag = tag;
    var w = this.canvas.width;
    var h = this.canvas.height;
    var mood = MOODS[Math.floor(world.stage / 5) % MOODS.length];
    this.backdrop = surface(w, h);
    var ctx = this.backdrop.getContext("2d");
    var span = Math.max(w, h);
    var wash = ctx.createRadialGradient(w * 0.5, h * 0.1, 0, w * 0.5, h * 0.3, span * 0.85);
    wash.addColorStop(0, mood[0]);
    wash.addColorStop(1, mood[1]);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    /* A dispersed beam crossing the whole page behind the court. */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(w * 0.5, h * 0.42);
    ctx.rotate(-0.42);
    var keys = ["r", "o", "y", "g", "c", "b", "v"];
    keys.forEach(function (key, index) {
      var open = (index - 3) * span * 0.034;
      shape(ctx, alpha(PM.HUES[key], 0.045), [
        -span * 0.12, 0,
        span, open * 2.6 - span * 0.05,
        span, open * 2.6 + span * 0.05
      ]);
    });
    shape(ctx, "rgba(255,255,255,0.05)", [-span, -span * 0.012, -span * 0.12, -span * 0.004, -span * 0.12, span * 0.004, -span, span * 0.012]);
    ctx.restore();

    var x = this.originX;
    var y = this.originY;
    var cw = world.width * this.unit;
    var ch = world.height * this.unit;
    ctx.fillStyle = "rgba(6,8,14,0.62)";
    ctx.fillRect(x, y, cw, ch);
    var line = Math.max(1, this.unit * 0.09);
    ctx.lineWidth = line;
    var rail = ctx.createLinearGradient(0, y, 0, y + ch);
    rail.addColorStop(0, "rgba(235,242,255,0.75)");
    rail.addColorStop(0.75, "rgba(235,242,255,0.28)");
    rail.addColorStop(1, "rgba(235,242,255,0)");
    ctx.strokeStyle = rail;
    ctx.beginPath();
    ctx.moveTo(x - line / 2, y + ch);
    ctx.lineTo(x - line / 2, y - line / 2);
    ctx.lineTo(x + cw + line / 2, y - line / 2);
    ctx.lineTo(x + cw + line / 2, y + ch);
    ctx.stroke();
  };

  proto.shake = function (power) {
    if (this.calm) return;
    this.shakePower = Math.max(this.shakePower * (this.shakeLeft > 0 ? 1 : 0), power);
    this.shakeLeft = 0.28;
  };

  proto.spray = function (x, y, hue, count, options) {
    var set = options || {};
    var total = this.calm ? Math.ceil(count / 3) : count;
    for (var i = 0; i < total && this.particles.length < 420; i += 1) {
      var angle = set.angle === undefined ? Math.random() * TAU : set.angle + (Math.random() - 0.5) * (set.spread || 1);
      var speed = (set.speed || 7) * (0.35 + Math.random() * 0.9);
      this.particles.push({
        x: x + (Math.random() - 0.5) * (set.wide || 0),
        y: y + (Math.random() - 0.5) * (set.tall || 0),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        turn: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 16,
        size: (set.size || 0.3) * (0.5 + Math.random() * 0.8),
        life: 0,
        span: (set.span || 0.6) * (0.6 + Math.random() * 0.7),
        hue: hue,
        fall: set.fall === undefined ? 16 : set.fall
      });
    }
  };

  proto.ring = function (x, y, hue, size, span) {
    this.rings.push({ x: x, y: y, hue: hue, size: size, life: 0, span: span || 0.4 });
  };

  proto.say = function (x, y, text, hue, size) {
    if (this.floats.length > 14) this.floats.shift();
    this.floats.push({ x: x, y: y, text: text, hue: hue, size: size || 0.8, life: 0, span: 0.9 });
  };

  proto.clearEffects = function () {
    this.particles.length = 0;
    this.rings.length = 0;
    this.floats.length = 0;
    this.shakeLeft = 0;
    this.flash = 0;
  };

  proto.react = function (event, world) {
    var brick = event.brick;
    switch (event.type) {
      case "break":
        this.spray(event.x, event.y, brick.hue, brick.kind === "core" ? 6 : 9, { wide: 1.6, tall: 0.6, speed: 8 });
        this.ring(event.x, event.y, brick.hue, 1.7, 0.26);
        if (event.combo % 5 === 0 && event.combo <= 35) {
          this.say(event.x, event.y, "x" + event.multiplier, brick.hue, 1.2 + event.multiplier * 0.1);
          this.shake(0.1 + event.multiplier * 0.02);
        }
        break;
      case "crack":
        this.spray(event.x, event.y, brick.hue, 4, { wide: 1.4, tall: 0.5, speed: 5, size: 0.2 });
        break;
      case "burst":
        this.spray(event.x, event.y, "#ffffff", 14, { speed: 15, span: 0.5, fall: 4, size: 0.36 });
        this.ring(event.x, event.y, "#ffffff", 4.4, 0.42);
        this.ring(event.x, event.y, "#ff8b3e", 3.4, 0.5);
        this.shake(0.42);
        break;
      case "steel":
        this.spray(event.x, event.y, "#dfe9f5", 4, { speed: 7, size: 0.14, span: 0.3 });
        break;
      case "zap":
        this.spray(event.x, event.y, "#ff4f63", 3, { speed: 6, size: 0.16, span: 0.3, angle: Math.PI / 2, spread: 2 });
        break;
      case "paddle":
        this.squash = 1;
        this.spray(event.x, event.y, "#ffffff", 4, { angle: -Math.PI / 2, spread: 2.2, speed: 5, size: 0.14, span: 0.32 });
        break;
      case "launch":
        this.ring(event.x, event.y, "#ffffff", 2, 0.35);
        break;
      case "ghost":
        this.ring(event.x, event.y, "#ffffff", 2.6, 0.5);
        break;
      case "collect":
        this.ring(event.x, event.y, DROP_HUES[event.kind], 4, 0.5);
        this.spray(event.x, event.y, DROP_HUES[event.kind], 14, { angle: -Math.PI / 2, spread: 2.6, speed: 11 });
        this.say(event.x, event.y - 1.4, DROP_NAMES[event.kind], DROP_HUES[event.kind], 1.15);
        break;
      case "lose":
        this.spray(event.x, world.height - 0.3, "#ff4f63", 26, { angle: -Math.PI / 2, spread: 2, speed: 17, size: 0.34 });
        this.shake(0.7);
        this.flash = 1;
        break;
      case "clear":
        for (var i = 0; i < 7; i += 1) {
          var hue = PM.HUES["roygcbv"[i]];
          this.spray(world.width * ((i + 0.5) / 7), world.height * 0.55, hue, 16, { angle: -Math.PI / 2, spread: 1.4, speed: 19, span: 1.2 });
        }
        break;
      default:
        break;
    }
  };

  proto.update = function (dt) {
    this.clock += dt;
    this.intro += dt;
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.squash = Math.max(0, this.squash - dt * 6);
    var alive = function (item) {
      item.life += dt;
      return item.life < item.span;
    };
    this.rings = this.rings.filter(alive);
    this.floats = this.floats.filter(alive);
    this.particles = this.particles.filter(alive);
    for (var i = 0; i < this.particles.length; i += 1) {
      var bit = this.particles[i];
      bit.vy += bit.fall * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.turn += bit.spin * dt;
    }
  };

  proto.drawBricks = function (world) {
    var ctx = this.ctx;
    var unit = this.unit;
    var gap = 0.055 * unit;
    for (var i = 0; i < world.bricks.length; i += 1) {
      var brick = world.bricks[i];
      if (!brick.alive) continue;
      var sprite = this.brickSprite(brick);
      var x = brick.x * unit + gap;
      var y = brick.y * unit + gap;
      var enter = this.calm ? 1 : PM.clamp((this.intro - brick.row * 0.045 - brick.col * 0.018) / 0.32, 0, 1);
      if (enter < 1) {
        var ease = 1 - Math.pow(1 - enter, 3);
        ctx.globalAlpha = ease;
        y -= (1 - ease) * unit * 2.4;
      }
      var kick = brick.flash * unit * 0.06;
      ctx.drawImage(sprite, x, y - kick);
      if (brick.flash > 0) {
        ctx.globalAlpha = brick.flash * 0.7;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y - kick, sprite.width, sprite.height);
      }
      if (brick.kind === "core" && enter === 1) {
        var pulse = 0.35 + 0.3 * Math.sin(this.clock * 5 + brick.col);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = pulse;
        ctx.drawImage(this.glow("#ffffff"), x - unit * 0.1, y - unit * 0.6, unit * 2.1, unit * 2.1);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
    }
  };

  proto.drawTrail = function (ball, strands) {
    var trail = ball.trail;
    if (!trail || trail.length < 3) return;
    var ctx = this.ctx;
    var unit = this.unit;
    var count = trail.length;
    var sideX = -ball.dy;
    var sideY = ball.dx;
    ctx.lineCap = "round";
    for (var s = 0; s < strands; s += 1) {
      var offset = strands === 1 ? 0 : s - 1;
      ctx.strokeStyle = strands === 1 ? ball.hue : STRANDS[s];
      for (var i = 1; i < count; i += 1) {
        var part = i / count;
        var spread = offset * (1 - part) * 0.34 * unit;
        ctx.globalAlpha = part * part * 0.62;
        ctx.lineWidth = Math.max(1, part * ball.r * 1.7 * unit);
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x * unit + sideX * spread, trail[i - 1].y * unit + sideY * spread);
        ctx.lineTo(trail[i].x * unit + sideX * spread, trail[i].y * unit + sideY * spread);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  /* Trail points are spaced by distance, so they look alike at any frame rate. */
  proto.track = function (world) {
    for (var i = 0; i < world.balls.length; i += 1) {
      var ball = world.balls[i];
      if (ball.stuck) {
        ball.trail = [];
        continue;
      }
      var trail = ball.trail || (ball.trail = []);
      var last = trail[trail.length - 1];
      if (!last || Math.abs(last.x - ball.x) + Math.abs(last.y - ball.y) > 0.22) {
        trail.push({ x: ball.x, y: ball.y });
        if (trail.length > 15) trail.shift();
      }
    }
  };

  proto.drawBalls = function (world) {
    var ctx = this.ctx;
    var unit = this.unit;
    var strands = world.balls.length > 4 ? 1 : 3;
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < world.balls.length; i += 1) {
      var ball = world.balls[i];
      this.drawTrail(ball, strands);
      var halo = ball.r * unit * (ball.ghost ? 8 : 5.4);
      ctx.drawImage(this.glow(ball.hue), ball.x * unit - halo / 2, ball.y * unit - halo / 2, halo, halo);
    }
    ctx.globalCompositeOperation = "source-over";
    for (i = 0; i < world.balls.length; i += 1) {
      ball = world.balls[i];
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ball.x * unit, ball.y * unit, ball.r * unit, 0, TAU);
      ctx.fill();
    }
  };

  proto.drawAim = function (world) {
    if (!world.waiting()) return;
    var ctx = this.ctx;
    var unit = this.unit;
    var ball = world.balls[0];
    var dx = Math.sin(world.aim);
    var dy = -Math.cos(world.aim);
    ctx.fillStyle = "#ffffff";
    for (var i = 1; i <= 7; i += 1) {
      var far = 0.5 + i * 0.62 + ((this.clock * 1.6) % 0.62);
      ctx.globalAlpha = 0.85 * (1 - i / 8);
      ctx.beginPath();
      ctx.arc((ball.x + dx * far) * unit, (ball.y + dy * far) * unit, unit * 0.12, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  proto.drawPaddle = function (world) {
    var ctx = this.ctx;
    var unit = this.unit;
    var paddle = world.paddle;
    var dip = this.squash * 0.14;
    var w = paddle.w * unit * (1 + dip * 0.35);
    var h = paddle.h * unit * (1 - dip);
    var x = paddle.x * unit - w / 2;
    var y = paddle.y * unit + dip * unit * 0.5;
    var armed = world.laserLeft > 0;

    if (armed) {
      ctx.fillStyle = "#ff4f63";
      var reach = paddle.w / 2 - 0.45;
      [-1, 1].forEach(function (side) {
        roundBox(ctx, (paddle.x + side * reach - 0.17) * unit, y - unit * 0.34, unit * 0.34, unit * 0.6, unit * 0.08);
        ctx.fill();
      });
    }

    var body = ctx.createLinearGradient(0, y, 0, y + h);
    body.addColorStop(0, "#ffffff");
    body.addColorStop(0.45, "#d5deec");
    body.addColorStop(1, "#8391a8");
    ctx.fillStyle = body;
    roundBox(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.save();
    ctx.clip();
    var band = w * 0.44;
    var part = band / 7;
    for (var i = 0; i < 7; i += 1) {
      ctx.fillStyle = PM.HUES["roygcbv"[i]];
      ctx.fillRect(x + (w - band) / 2 + part * i, y + h * 0.42, part + 1, h * 0.26);
    }
    ctx.restore();

    var timers = [];
    if (world.wideLeft > 0) timers.push([world.wideLeft / PM.World.WIDE_TIME, DROP_HUES.wide]);
    if (armed) timers.push([world.laserLeft / PM.World.LASER_TIME, DROP_HUES.laser]);
    for (i = 0; i < timers.length; i += 1) {
      var span = paddle.w * 0.8 * unit;
      var top = (paddle.y + paddle.h + 0.22 + i * 0.3) * unit;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(paddle.x * unit - span / 2, top, span, unit * 0.15);
      ctx.fillStyle = timers[i][1];
      ctx.fillRect(paddle.x * unit - span / 2, top, span * timers[i][0], unit * 0.15);
    }
  };

  function drawIcon(ctx, kind, s) {
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.11;
    if (kind === "multi") {
      [[-0.27, 0.13], [0.27, 0.13], [0, -0.2]].forEach(function (at) {
        ctx.beginPath();
        ctx.arc(at[0] * s, at[1] * s, s * 0.15, 0, TAU);
        ctx.fill();
      });
    } else if (kind === "laser") {
      ctx.fillRect(-s * 0.3, -s * 0.3, s * 0.13, s * 0.6);
      ctx.fillRect(s * 0.17, -s * 0.3, s * 0.13, s * 0.6);
      ctx.fillRect(-s * 0.065, -s * 0.12, s * 0.13, s * 0.42);
    } else {
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, 0);
      ctx.lineTo(s * 0.36, 0);
      ctx.stroke();
      shape(ctx, INK, [-s * 0.56, 0, -s * 0.28, -s * 0.22, -s * 0.28, s * 0.22]);
      shape(ctx, INK, [s * 0.56, 0, s * 0.28, -s * 0.22, s * 0.28, s * 0.22]);
    }
  }

  proto.drawDrops = function (world) {
    var ctx = this.ctx;
    var unit = this.unit;
    for (var i = 0; i < world.drops.length; i += 1) {
      var drop = world.drops[i];
      var hue = DROP_HUES[drop.kind];
      var grow = Math.min(1, drop.age * 6);
      ctx.save();
      ctx.translate(drop.x * unit, drop.y * unit);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.glow(hue), -unit * 1.9, -unit * 1.6, unit * 3.8, unit * 3.2);
      ctx.globalCompositeOperation = "source-over";
      ctx.rotate(Math.sin(drop.age * 4) * 0.12);
      ctx.scale(grow, grow);
      ctx.fillStyle = hue;
      roundBox(ctx, -unit * 0.95, -unit * 0.55, unit * 1.9, unit * 1.1, unit * 0.55);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = unit * 0.08;
      ctx.stroke();
      drawIcon(ctx, drop.kind, unit);
      ctx.restore();
    }
  };

  proto.drawShots = function (world) {
    var ctx = this.ctx;
    var unit = this.unit;
    for (var i = 0; i < world.shots.length; i += 1) {
      var shot = world.shots[i];
      ctx.fillStyle = "rgba(255,79,99,0.5)";
      ctx.fillRect((shot.x - 0.13) * unit, shot.y * unit, unit * 0.26, unit * 1.3);
      ctx.fillStyle = "#ffe3e6";
      ctx.fillRect((shot.x - 0.05) * unit, shot.y * unit, unit * 0.1, unit * 1.1);
    }
  };

  proto.drawEffects = function () {
    var ctx = this.ctx;
    var unit = this.unit;
    var i;
    for (i = 0; i < this.particles.length; i += 1) {
      var bit = this.particles[i];
      var left = 1 - bit.life / bit.span;
      var size = bit.size * unit * (0.4 + left * 0.6);
      var cos = Math.cos(bit.turn) * size;
      var sin = Math.sin(bit.turn) * size;
      var x = bit.x * unit;
      var y = bit.y * unit;
      ctx.globalAlpha = Math.min(1, left * 1.6);
      shape(ctx, bit.hue, [x + cos, y + sin, x - sin * 0.7, y + cos * 0.7, x - cos * 0.6, y - sin * 0.6]);
    }
    for (i = 0; i < this.rings.length; i += 1) {
      var ring = this.rings[i];
      var t = ring.life / ring.span;
      ctx.globalAlpha = (1 - t) * 0.7;
      ctx.strokeStyle = ring.hue;
      ctx.lineWidth = unit * 0.22 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(ring.x * unit, ring.y * unit, ring.size * unit * (1 - Math.pow(1 - t, 3)), 0, TAU);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (i = 0; i < this.floats.length; i += 1) {
      var note = this.floats[i];
      var age = note.life / note.span;
      var px = Math.max(10 * this.view.ratio, note.size * unit);
      ctx.font = "800 " + Math.round(px) + "px " + Renderer.FONT;
      ctx.globalAlpha = Math.min(1, (1 - age) * 2);
      ctx.lineWidth = px * 0.22;
      ctx.lineJoin = "round";
      ctx.strokeStyle = INK;
      ctx.fillStyle = mix(note.hue, "#ffffff", 0.35);
      var fx = PM.clamp(note.x, 1.8, PM.World.WIDTH - 1.8) * unit;
      var fy = (note.y - 1.5 * (1 - Math.pow(1 - age, 2))) * unit;
      ctx.strokeText(note.text, fx, fy);
      ctx.fillText(note.text, fx, fy);
    }
    ctx.globalAlpha = 1;
  };

  proto.draw = function (world) {
    var ctx = this.ctx;
    this.paintBackdrop(world);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);
    var power = this.shakeLeft > 0 ? this.shakePower * this.unit * (this.shakeLeft / 0.28) : 0;
    var sx = Math.sin(this.clock * 91) * power;
    var sy = Math.cos(this.clock * 77) * power;
    ctx.setTransform(1, 0, 0, 1, Math.round(this.originX + sx), Math.round(this.originY + sy));
    this.track(world);
    this.drawBricks(world);
    this.drawShots(world);
    this.drawDrops(world);
    this.drawAim(world);
    this.drawPaddle(world);
    this.drawBalls(world);
    this.drawEffects();
    if (this.flash > 0) {
      var w = world.width * this.unit;
      var h = world.height * this.unit;
      var wash = ctx.createLinearGradient(0, h, 0, h * 0.55);
      wash.addColorStop(0, "rgba(255,79,99," + this.flash * 0.5 + ")");
      wash.addColorStop(1, "rgba(255,79,99,0)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
    }
  };

  /* A still miniature of a stage for the stage picker. */
  Renderer.preview = function (canvas, level) {
    var rows = level.rows;
    var cell = 4;
    canvas.width = 13 * cell * 2;
    canvas.height = 9 * cell;
    var ctx = canvas.getContext("2d");
    var shift = Math.floor((9 - rows.length) / 2);
    rows.forEach(function (line, row) {
      for (var col = 0; col < 13; col += 1) {
        var code = line[col];
        if (code === ".") continue;
        var hue = PM.HUES[code.toLowerCase()];
        ctx.fillStyle = code === "#" ? "#5d687b" : hue || "#ffffff";
        ctx.fillRect(col * cell * 2, (row + shift) * cell, cell * 2 - 1, cell - 1);
      }
    });
  };

  Renderer.FONT = "ui-rounded, 'SF Pro Rounded', 'Segoe UI', Roboto, 'Noto Sans', system-ui, sans-serif";
  PM.Renderer = Renderer;
})();
