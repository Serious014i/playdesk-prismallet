/*
 * The simulation: court, bricks, paddle, balls, drops and lasers.
 * No drawing, sound or page access in here, so it can run anywhere.
 *
 * The court/paddle/ball split, the string based stage layouts, the paddle
 * steering and the speed curve that flattens as the ball gets faster are
 * adapted from open-source code by Jake Gordon and contributors,
 * Copyright (c) 2011-2016, MIT License. See LICENSE.
 */
(function () {
  "use strict";

  var COLS = 13;
  var BRICK_W = 2;
  var BRICK_H = 1;
  var WIDTH = COLS * BRICK_W;
  var BASE_HEIGHT = 19.5;
  var BALL_R = 0.36;
  var PADDLE_W = 5;
  var PADDLE_WIDE = 7.8;
  var PADDLE_H = 0.72;
  var START_LIVES = 3;
  var MAX_BALLS = 12;
  var COMBO_WINDOW = 1.7;
  var WIDE_TIME = 16;
  var LASER_TIME = 9;
  var LASER_GAP = 0.3;
  var LASER_SPEED = 36;
  var DROP_SPEED = 5.6;
  var STEP = 1 / 120;
  var MIN_RISE = 0.27;
  var MIN_SLIDE = 0.05;
  var DROUGHT_LIMIT = 13;

  function World(options) {
    this.stage = options.stage;
    this.level = PM.LEVELS[options.stage];
    this.random = PM.random(options.seed || 1);
    this.width = WIDTH;
    this.height = options.height || BASE_HEIGHT;
    this.events = [];
    this.lives = START_LIVES;
    this.score = 0;
    this.time = 0;
    this.combo = 0;
    this.comboLeft = 0;
    this.bestCombo = 0;
    this.ballsLost = 0;
    this.drought = 0;
    this.sinceDrop = 0;
    this.dropBag = [];
    this.bricks = [];
    this.balls = [];
    this.drops = [];
    this.shots = [];
    this.fuses = [];
    this.wideLeft = 0;
    this.laserLeft = 0;
    this.laserGap = 0;
    this.respawn = 0;
    this.aim = 0;
    this.aimClock = 0;
    this.input = { target: null, dir: 0 };
    this.paddle = { x: WIDTH / 2, y: 0, w: PADDLE_W, h: PADDLE_H, v: 0 };
    this.baseSpeed = 12.5 + options.stage * 0.36;
    this.buildBricks();
    this.layout();
    this.speed = this.baseSpeed;
    this.serve();
  }

  World.WIDTH = WIDTH;
  World.BASE_HEIGHT = BASE_HEIGHT;
  World.WIDE_TIME = WIDE_TIME;
  World.LASER_TIME = LASER_TIME;
  World.START_LIVES = START_LIVES;
  World.multiplierFor = function (combo) {
    return Math.min(8, 1 + Math.floor(combo / 5));
  };

  var proto = World.prototype;

  proto.emit = function (type, data) {
    var event = data || {};
    event.type = type;
    this.events.push(event);
  };

  proto.takeEvents = function () {
    var events = this.events;
    this.events = [];
    return events;
  };

  proto.buildBricks = function () {
    var rows = this.level.rows;
    this.grid = {};
    this.remaining = 0;
    for (var row = 0; row < rows.length; row += 1) {
      for (var col = 0; col < COLS; col += 1) {
        var code = rows[row][col];
        if (code === ".") continue;
        var kind = code === "#" ? "steel" : code === "*" ? "core" : code === "X" ? "crystal" : "glass";
        var thick = kind === "glass" && code === code.toUpperCase();
        var brick = {
          row: row,
          col: col,
          x: col * BRICK_W,
          y: 0,
          w: BRICK_W,
          h: BRICK_H,
          kind: kind,
          hue: kind === "glass" ? PM.HUES[code.toLowerCase()] : kind === "core" ? "#ffffff" : "#dfe9f5",
          code: code.toLowerCase(),
          max: kind === "crystal" ? 3 : thick ? 2 : 1,
          hp: 0,
          alive: true,
          flash: 0
        };
        brick.hp = brick.max;
        this.bricks.push(brick);
        this.grid[row + ":" + col] = brick;
        if (kind !== "steel") this.remaining += 1;
      }
    }
    this.total = this.remaining;
  };

  /* Places everything that depends on the court height. */
  proto.layout = function () {
    var extra = this.height - BASE_HEIGHT;
    this.top = 1.7 + extra * 0.14;
    this.pace = Math.pow(this.height / BASE_HEIGHT, 0.75);
    this.comboWindow = COMBO_WINDOW * Math.pow(this.height / BASE_HEIGHT, 0.4);
    this.paddle.y = this.height - 1.75;
    this.fieldBottom = this.top + this.level.rows.length * BRICK_H;
    for (var i = 0; i < this.bricks.length; i += 1) {
      this.bricks[i].y = this.top + this.bricks[i].row * BRICK_H;
    }
  };

  /*
   * Changes the court height mid-stage, for a rotated phone. Heights are
   * remapped in three bands so a ball stays above, inside or below the bricks.
   */
  proto.setHeight = function (height) {
    if (Math.abs(height - this.height) < 0.01) return;
    var before = [0, this.top, this.fieldBottom, this.paddle.y, this.height];
    this.height = height;
    this.layout();
    var after = [0, this.top, this.fieldBottom, this.paddle.y, this.height];
    var remap = function (item) {
      for (var i = 0; i < 4; i += 1) {
        if (item.y <= before[i + 1] || i === 3) {
          var part = (item.y - before[i]) / (before[i + 1] - before[i]);
          item.y = after[i] + part * (after[i + 1] - after[i]);
          return;
        }
      }
    };
    this.balls.forEach(remap);
    this.drops.forEach(remap);
    this.shots.forEach(remap);
  };

  proto.serve = function () {
    this.respawn = 0;
    this.aimClock = 0;
    this.balls = [this.makeBall(this.paddle.x, 0, 0, -1)];
    this.balls[0].stuck = true;
    this.seatBall();
    this.emit("serve");
  };

  proto.makeBall = function (x, y, dx, dy) {
    return { x: x, y: y, dx: dx, dy: dy, r: BALL_R, stuck: false, idle: 0, nudge: 0, ghost: false, hue: "#ffffff" };
  };

  proto.waiting = function () {
    return this.balls.length > 0 && this.balls[0].stuck;
  };

  proto.seatBall = function () {
    var ball = this.balls[0];
    ball.x = this.paddle.x;
    ball.y = this.paddle.y - ball.r - 0.02;
  };

  proto.launch = function () {
    if (!this.waiting()) return false;
    var ball = this.balls[0];
    ball.stuck = false;
    ball.dx = Math.sin(this.aim);
    ball.dy = -Math.cos(this.aim);
    this.drought = 0;
    this.emit("launch", { x: ball.x, y: ball.y });
    return true;
  };

  proto.revive = function () {
    this.lives = 1;
    this.over = false;
    this.speed = this.baseSpeed;
    this.serve();
  };

  proto.step = function (dt) {
    var left = Math.min(dt, 0.1);
    var count = Math.max(1, Math.ceil(left / STEP));
    for (var i = 0; i < count; i += 1) {
      if (this.over || this.cleared) return;
      this.tick(left / count);
    }
  };

  proto.tick = function (dt) {
    var i;
    this.movePaddle(dt);
    for (i = 0; i < this.bricks.length; i += 1) {
      if (this.bricks[i].flash > 0) this.bricks[i].flash = Math.max(0, this.bricks[i].flash - dt * 5);
    }

    if (this.waiting()) {
      this.aimClock += dt;
      this.aim = Math.sin(this.aimClock * 1.9 + 0.5) * 0.85;
      this.seatBall();
      this.moveDrops(dt);
      return;
    }

    if (this.balls.length === 0) {
      this.respawn -= dt;
      if (this.respawn <= 0) this.serve();
      return;
    }

    this.time += dt;
    this.drought += dt;
    if (this.comboLeft > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) this.endCombo();
    }
    if (this.wideLeft > 0) {
      this.wideLeft -= dt;
      if (this.wideLeft <= 0) {
        this.wideLeft = 0;
        this.emit("wideEnd");
      }
    }

    for (i = 0; i < this.balls.length; i += 1) this.moveBall(this.balls[i], dt);
    this.updateLaser(dt);
    this.moveDrops(dt);
    this.burnFuses(dt);
    if (this.remaining === 0) {
      this.finish();
      return;
    }
    this.relieveDrought();

    var height = this.height;
    this.balls = this.balls.filter(function (ball) {
      return ball.y - ball.r < height;
    });
    if (this.balls.length === 0) this.loseBall();
  };

  proto.endCombo = function () {
    if (this.combo >= 5) this.emit("comboEnd", { combo: this.combo });
    this.combo = 0;
    this.comboLeft = 0;
  };

  proto.finish = function () {
    this.cleared = true;
    this.lifeBonus = this.lives * 500;
    this.timeBonus = Math.max(0, Math.round((150 - this.time) * 10));
    this.score += this.lifeBonus + this.timeBonus;
    this.emit("clear");
  };

  proto.loseBall = function () {
    this.endCombo();
    this.lives -= 1;
    this.ballsLost += 1;
    this.wideLeft = 0;
    this.laserLeft = 0;
    this.shots = [];
    this.drops = [];
    this.speed = this.baseSpeed + (this.speed - this.baseSpeed) * 0.4;
    this.emit("lose", { lives: this.lives, x: this.lastX || this.paddle.x });
    if (this.lives <= 0) {
      this.over = true;
      this.emit("over");
    } else {
      this.respawn = 0.7;
    }
  };

  proto.movePaddle = function (dt) {
    var paddle = this.paddle;
    var before = paddle.x;
    var width = this.wideLeft > 0 ? PADDLE_WIDE : PADDLE_W;
    paddle.w += (width - paddle.w) * Math.min(1, dt * 14);
    if (this.input.dir !== 0) {
      paddle.v += (this.input.dir * 30 - paddle.v) * Math.min(1, dt * 20);
      paddle.x += paddle.v * dt;
      this.input.target = null;
    } else if (this.input.target !== null) {
      paddle.v = 0;
      var gap = this.input.target - paddle.x;
      paddle.x += PM.clamp(gap, -110 * dt, 110 * dt);
    } else {
      paddle.v *= Math.max(0, 1 - dt * 24);
      paddle.x += paddle.v * dt;
    }
    var half = paddle.w / 2;
    paddle.x = PM.clamp(paddle.x, half, this.width - half);
    paddle.moved = dt > 0 ? (paddle.x - before) / dt : 0;
  };

  proto.ballSpeed = function () {
    return this.speed * this.pace;
  };

  /* Nearest contact for a ball travelling (dx, dy), as in the original. */
  proto.firstContact = function (ball, dx, dy) {
    var best = null;
    var t;
    var r = ball.r;
    if (dx < 0) {
      t = (r - ball.x) / dx;
      if (t <= 1) best = { t: Math.max(0, t), nx: 1, ny: 0, wall: true };
    } else if (dx > 0) {
      t = (this.width - r - ball.x) / dx;
      if (t <= 1) best = { t: Math.max(0, t), nx: -1, ny: 0, wall: true };
    }
    if (dy < 0) {
      t = (r - ball.y) / dy;
      if (t <= 1 && (!best || t < best.t)) best = { t: Math.max(0, t), nx: 0, ny: 1, wall: true };
    } else if (dy > 0) {
      var paddle = this.paddle;
      var reach = paddle.w / 2 + r * 0.8;
      var plane = paddle.y - r;
      if (ball.y <= plane + 1e-6) {
        t = Math.max(0, (plane - ball.y) / dy);
        if (t <= 1 && Math.abs(ball.x + dx * t - paddle.x) <= reach && (!best || t < best.t)) {
          best = { t: t, nx: 0, ny: -1, paddle: true };
        }
      } else if (ball.y < paddle.y + paddle.h && Math.abs(ball.x - paddle.x) <= reach) {
        best = { t: 0, nx: 0, ny: -1, paddle: true, lift: true };
      }
    }
    for (var i = 0; i < this.bricks.length; i += 1) {
      var brick = this.bricks[i];
      if (!brick.alive || (ball.ghost && brick.kind === "steel")) continue;
      var hit = PM.sweepCircleBox(
        ball.x, ball.y, dx, dy, r,
        brick.x, brick.y, brick.x + brick.w, brick.y + brick.h
      );
      if (hit && (!best || hit.t < best.t)) {
        hit.brick = brick;
        best = hit;
      }
    }
    return best;
  };

  proto.moveBall = function (ball, dt) {
    var left = dt;
    ball.idle += dt;
    for (var bounce = 0; bounce < 10 && left > 0; bounce += 1) {
      var speed = this.ballSpeed();
      var dx = ball.dx * speed * left;
      var dy = ball.dy * speed * left;
      var hit = this.firstContact(ball, dx, dy);
      if (!hit) {
        ball.x += dx;
        ball.y += dy;
        break;
      }
      ball.x += dx * hit.t + hit.nx * 1e-4;
      ball.y += dy * hit.t + hit.ny * 1e-4;
      left *= 1 - hit.t;
      if (hit.paddle) {
        this.bouncePaddle(ball, hit);
      } else {
        var along = ball.dx * hit.nx + ball.dy * hit.ny;
        ball.dx -= 2 * along * hit.nx;
        ball.dy -= 2 * along * hit.ny;
        if (hit.brick) this.strike(ball, hit);
        else this.emit("wall", { x: ball.x, y: ball.y, nx: hit.nx, ny: hit.ny });
        this.unstick(ball);
      }
      this.keepLively(ball);
    }
    ball.x = PM.clamp(ball.x, ball.r, this.width - ball.r);
    ball.y = Math.max(ball.y, ball.r);
    if (ball.ghost && ball.y > this.fieldBottom + ball.r) ball.ghost = false;
    this.lastX = ball.x;
  };

  proto.bouncePaddle = function (ball, hit) {
    var paddle = this.paddle;
    var offset = PM.clamp((ball.x - paddle.x) / (paddle.w / 2 + ball.r), -1, 1);
    var angle = offset * 1.06;
    ball.dx = Math.sin(angle);
    ball.dy = -Math.cos(angle);
    if (hit.lift) ball.y = paddle.y - ball.r - 1e-4;
    ball.idle = 0;
    ball.nudge = 0;
    ball.ghost = false;
    this.emit("paddle", { x: ball.x, y: paddle.y, offset: offset });
  };

  /*
   * No bounce may leave the ball nearly flat or perfectly upright, which are
   * the two ways a ball gets caught in a repeating path between flat walls.
   */
  proto.keepLively = function (ball) {
    if (Math.abs(ball.dy) < MIN_RISE) {
      ball.dy = ball.dy < 0 ? -MIN_RISE : MIN_RISE;
      ball.dx = (ball.dx < 0 ? -1 : 1) * Math.sqrt(1 - ball.dy * ball.dy);
    } else if (Math.abs(ball.dx) < MIN_SLIDE) {
      ball.dx = ball.dx < 0 || (ball.dx === 0 && this.random() < 0.5) ? -MIN_SLIDE : MIN_SLIDE;
      ball.dy = (ball.dy < 0 ? -1 : 1) * Math.sqrt(1 - ball.dx * ball.dx);
    }
  };

  /*
   * A ball that has touched neither the paddle nor a breakable brick for a
   * while is looping. First its bounces are bent a little, and if that is not
   * enough it turns to light and falls through the steel, back to the paddle.
   */
  proto.unstick = function (ball) {
    if (ball.idle > 9) {
      if (!ball.ghost) this.emit("ghost", { x: ball.x, y: ball.y });
      ball.ghost = true;
      var lean = (this.random() - 0.5) * 0.8;
      ball.dx = Math.sin(lean);
      ball.dy = Math.cos(lean);
      ball.idle = 5;
    } else if (ball.idle > 4 + ball.nudge) {
      ball.nudge += 0.6;
      var turn = (this.random() < 0.5 ? -1 : 1) * (0.15 + this.random() * 0.3);
      var cos = Math.cos(turn);
      var sin = Math.sin(turn);
      var x = ball.dx * cos - ball.dy * sin;
      ball.dy = ball.dx * sin + ball.dy * cos;
      ball.dx = x;
    }
  };

  proto.strike = function (ball, hit) {
    var brick = hit.brick;
    if (brick.kind === "steel") {
      brick.flash = 1;
      this.emit("steel", { x: ball.x, y: ball.y, nx: hit.nx, ny: hit.ny });
      return;
    }
    ball.idle = 0;
    ball.nudge = 0;
    ball.hue = brick.hue;
    this.speed += 0.34 * (1 - this.speed / (this.baseSpeed * 1.55));
    this.damage(brick, 1, "ball", hit.nx, hit.ny);
  };

  proto.damage = function (brick, amount, source, nx, ny) {
    if (!brick.alive || brick.kind === "steel") return;
    brick.hp -= amount;
    brick.flash = 1;
    this.drought = 0;
    this.combo += 1;
    this.comboLeft = this.comboWindow;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    var multiplier = World.multiplierFor(this.combo);
    var broke = brick.hp <= 0;
    var points = (broke ? 10 * brick.max + 5 * (this.level.rows.length - brick.row) : 5) * multiplier;
    this.score += points;
    this.emit(broke ? "break" : "crack", {
      brick: brick,
      x: brick.x + brick.w / 2,
      y: brick.y + brick.h / 2,
      nx: nx || 0,
      ny: ny || 0,
      points: points,
      combo: this.combo,
      multiplier: multiplier,
      source: source
    });
    if (!broke) return;
    brick.alive = false;
    this.remaining -= 1;
    if (brick.kind === "core") this.fuses.push({ brick: brick, left: 0.09 });
    if (this.remaining > 0) this.maybeDrop(brick);
  };

  proto.burnFuses = function (dt) {
    if (this.fuses.length === 0) return;
    var ready = [];
    this.fuses = this.fuses.filter(function (fuse) {
      fuse.left -= dt;
      if (fuse.left > 0) return true;
      ready.push(fuse.brick);
      return false;
    });
    for (var i = 0; i < ready.length; i += 1) {
      var core = ready[i];
      this.emit("burst", { x: core.x + core.w / 2, y: core.y + core.h / 2 });
      for (var row = -1; row <= 1; row += 1) {
        for (var col = -1; col <= 1; col += 1) {
          var near = this.grid[(core.row + row) + ":" + (core.col + col)];
          if (near && near.alive) this.damage(near, 2, "burst", col, row);
        }
      }
    }
  };

  proto.maybeDrop = function (brick) {
    this.sinceDrop += 1;
    if (this.drops.length >= 2) return;
    var due = this.sinceDrop >= 12;
    var lucky = this.sinceDrop >= 4 && this.random() < 0.15;
    if (due || lucky) this.drop(brick.x + brick.w / 2, brick.y + brick.h / 2, this.nextDrop());
  };

  proto.nextDrop = function () {
    if (this.dropBag.length === 0) {
      this.dropBag = ["multi", "laser", "wide", "multi"];
      for (var i = this.dropBag.length - 1; i > 0; i -= 1) {
        var j = Math.floor(this.random() * (i + 1));
        var swap = this.dropBag[i];
        this.dropBag[i] = this.dropBag[j];
        this.dropBag[j] = swap;
      }
    }
    return this.dropBag.pop();
  };

  proto.drop = function (x, y, kind) {
    this.sinceDrop = 0;
    this.drops.push({ x: PM.clamp(x, 1, this.width - 1), y: y, kind: kind, age: 0 });
    this.emit("drop", { x: x, y: y, kind: kind });
  };

  /*
   * If nothing has been hit for a while, send down a laser over one of the
   * bricks that are left. The last brick can always be shot from below.
   */
  proto.relieveDrought = function () {
    if (this.drought < DROUGHT_LIMIT || this.laserLeft > 0) return;
    var left = this.bricks.filter(function (brick) {
      return brick.alive && brick.kind !== "steel";
    });
    if (left.length === 0) return;
    this.drought = 0;
    var pick = left[Math.floor(this.random() * left.length)];
    this.drop(pick.x + pick.w / 2, this.fieldBottom, "laser");
  };

  proto.moveDrops = function (dt) {
    var paddle = this.paddle;
    for (var i = this.drops.length - 1; i >= 0; i -= 1) {
      var drop = this.drops[i];
      drop.age += dt;
      drop.y += DROP_SPEED * this.pace * dt;
      var caught =
        drop.y + 0.45 >= paddle.y &&
        drop.y - 0.45 <= paddle.y + paddle.h &&
        Math.abs(drop.x - paddle.x) <= paddle.w / 2 + 0.8;
      if (caught) {
        this.drops.splice(i, 1);
        this.collect(drop);
      } else if (drop.y > this.height + 1) {
        this.drops.splice(i, 1);
      }
    }
  };

  proto.collect = function (drop) {
    this.score += 50;
    if (drop.kind === "wide") {
      this.wideLeft = WIDE_TIME;
    } else if (drop.kind === "laser") {
      this.laserLeft = LASER_TIME;
      this.laserGap = 0;
    } else {
      this.splitBalls();
    }
    this.emit("collect", { kind: drop.kind, x: drop.x, y: this.paddle.y });
  };

  proto.splitBalls = function () {
    var source = this.balls.slice();
    if (source.length === 0 || source[0].stuck) return;
    for (var i = 0; i < source.length; i += 1) {
      for (var side = -1; side <= 1; side += 2) {
        if (this.balls.length >= MAX_BALLS) return;
        var parent = source[i];
        var angle = Math.atan2(parent.dx, -parent.dy) + side * 0.42;
        var twin = this.makeBall(parent.x, parent.y, Math.sin(angle), -Math.cos(angle));
        twin.hue = parent.hue;
        this.keepLively(twin);
        this.balls.push(twin);
      }
    }
  };

  proto.updateLaser = function (dt) {
    if (this.laserLeft > 0) {
      this.laserLeft = Math.max(0, this.laserLeft - dt);
      this.laserGap -= dt;
      if (this.laserGap <= 0) {
        this.laserGap += LASER_GAP;
        var reach = this.paddle.w / 2 - 0.45;
        this.shots.push({ x: this.paddle.x - reach, y: this.paddle.y });
        this.shots.push({ x: this.paddle.x + reach, y: this.paddle.y });
        this.emit("shoot", { x: this.paddle.x, y: this.paddle.y, reach: reach });
      }
      if (this.laserLeft === 0) this.emit("laserEnd");
    }
    for (var i = this.shots.length - 1; i >= 0; i -= 1) {
      var shot = this.shots[i];
      var next = shot.y - LASER_SPEED * this.pace * dt;
      var target = null;
      for (var n = 0; n < this.bricks.length; n += 1) {
        var brick = this.bricks[n];
        if (!brick.alive || shot.x < brick.x || shot.x > brick.x + brick.w) continue;
        var edge = brick.y + brick.h;
        if (edge <= shot.y && edge >= next && (!target || edge > target.y + target.h)) target = brick;
      }
      if (target) {
        this.shots.splice(i, 1);
        this.emit("zap", { x: shot.x, y: target.y + target.h, steel: target.kind === "steel" });
        if (target.kind === "steel") target.flash = 1;
        else this.damage(target, 1, "laser", 0, 1);
      } else if (next < 0) {
        this.shots.splice(i, 1);
      } else {
        shot.y = next;
      }
    }
  };

  /* Third-star chain, first-star clear and second-star no-loss flags. */
  proto.goals = function () {
    return [!!this.cleared, !!this.cleared && this.ballsLost === 0, !!this.cleared && this.bestCombo >= this.level.combo];
  };

  /* A relaxed player for the title screen backdrop. */
  PM.autopilot = function (world) {
    var pick = null;
    var soonest = Infinity;
    for (var i = 0; i < world.balls.length; i += 1) {
      var ball = world.balls[i];
      if (ball.dy <= 0) continue;
      var time = (world.paddle.y - ball.y) / ball.dy;
      if (time < soonest) {
        soonest = time;
        pick = ball;
      }
    }
    if (!pick) return null;
    var span = world.width - pick.r * 2;
    var x = pick.x - pick.r + pick.dx * soonest;
    x = ((x % (span * 2)) + span * 2) % (span * 2);
    if (x > span) x = span * 2 - x;
    return x + pick.r + Math.sin(world.time * 1.3) * world.paddle.w * 0.36;
  };

  PM.World = World;
})();
