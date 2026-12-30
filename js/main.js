/*
 * Page flow: screens, input, the frame loop, heads-up display, sound cues.
 */
(function () {
  "use strict";

  var World = PM.World;
  var store = PM.store;
  var audio = PM.audio;
  var MAX_TALL = 35;
  var SCREENS = ["title", "stages", "paused", "clear", "over", "ad", "info"];

  function byId(id) {
    return document.getElementById(id);
  }

  var canvas = byId("stage");
  var renderer = new PM.Renderer(canvas);
  var calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var touchFirst = window.matchMedia("(pointer: coarse)").matches;
  var world = null;
  var view = null;
  var stageIndex = store.nextStage();
  var shownScore = 0;
  var ending = 0;
  var rate = 1;
  var slow = 0;
  var revived = false;
  var introduced = false;
  var infoOpen = false;
  var held = { left: false, right: false };
  var drag = null;
  var lastFrame = 0;
  var timers = [];
  var toastTimer = 0;
  var skipTimer = 0;
  var app = {};

  /* Only touches the page when a value really changes. */
  var written = {};
  function write(id, value) {
    if (written[id] === value) return;
    written[id] = value;
    byId(id).textContent = value;
  }

  function number(value) {
    return Math.round(value).toLocaleString("en-US");
  }

  function later(delay, action) {
    timers.push(window.setTimeout(action, delay));
  }

  function clearTimers() {
    timers.forEach(window.clearTimeout);
    timers = [];
  }

  function toast(text) {
    var box = byId("toast");
    box.textContent = text;
    box.classList.add("on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      box.classList.remove("on");
    }, 2200);
  }

  /* Layout ------------------------------------------------------------- */

  function measure() {
    var width = window.innerWidth;
    var height = window.innerHeight;
    if (width < 1 || height < 1) return;
    var root = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
    var wide = width / height > 1.05;
    var ratio = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(9000000 / (width * height)));
    var scale;
    var court;
    var top;
    var rail = 0;
    var bar = 0;
    if (wide) {
      var pad = Math.max(4, height * 0.014);
      rail = Math.max(60, width * 0.09);
      scale = Math.min((height - pad * 2) / World.BASE_HEIGHT, (width - rail * 2) / World.WIDTH);
      court = PM.clamp((height - pad * 2) / scale, World.BASE_HEIGHT, MAX_TALL);
      top = (height - court * scale) / 2;
    } else {
      bar = root * 3.3;
      var thumb = PM.clamp(height * 0.1, 24, 160);
      scale = Math.min((width - 12) / World.WIDTH, (height - bar - thumb) / World.BASE_HEIGHT);
      court = PM.clamp((height - bar - thumb) / scale, World.BASE_HEIGHT, MAX_TALL);
      top = bar + Math.max(0, (height - bar - thumb - court * scale) * 0.2);
    }
    var left = (width - World.WIDTH * scale) / 2;
    view = { width: width, height: height, ratio: ratio, left: left, top: top, scale: scale, court: court, wide: wide };
    document.body.classList.toggle("wide", wide);
    document.body.classList.toggle("tall", !wide);
    var style = document.documentElement.style;
    style.setProperty("--rail", left + "px");
    style.setProperty("--bar", bar + "px");
    style.setProperty("--court-left", left + "px");
    style.setProperty("--court-width", World.WIDTH * scale + "px");
    renderer.resize(view);
    if (world) {
      if (Math.abs(world.height - court) > 0.5 && app.current === "play") {
        rate = 0;
        drag = null;
      }
      world.setHeight(court);
      placeHint();
    }
  }

  function placeHint() {
    var middle = world.fieldBottom + (world.paddle.y - world.fieldBottom) * 0.36;
    document.documentElement.style.setProperty("--hint-top", view.top + middle * view.scale + "px");
  }

  /* Stage setup -------------------------------------------------------- */

  function build(index) {
    world = new World({
      stage: index,
      height: view.court,
      seed: (Date.now() ^ (index * 7919)) >>> 0
    });
    renderer.clearEffects();
    renderer.intro = 0;
    placeHint();
  }

  function beginStage(index) {
    clearTimers();
    stageIndex = index;
    store.data.last = index;
    store.save();
    build(index);
    shownScore = 0;
    ending = 0;
    rate = 1;
    slow = 0;
    revived = false;
    introduced = false;
    drag = null;
    updateHint();
  }

  function updateHint() {
    var hint = byId("hint");
    var show = app.current === "play" && world.waiting() && (!introduced || stageIndex === 0);
    hint.classList.toggle("on", show);
    if (!show) return;
    write("hint-name", introduced ? "" : world.level.name);
    write("hint-note", introduced ? "" : world.level.note || "");
    write("hint-go", touchFirst ? "Drag to steer, lift to launch" : "Move to steer, click to launch");
  }

  function goalTexts(level) {
    return ["Clear the stage", "Lose no balls", "Chain " + level.combo + " hits"];
  }

  function listGoals(id, got, fresh) {
    var list = byId(id);
    list.textContent = "";
    goalTexts(PM.LEVELS[stageIndex]).forEach(function (text, index) {
      var item = document.importNode(byId("goal").content, true).firstElementChild;
      item.lastElementChild.textContent = text;
      item.classList.toggle("got", got[index]);
      if (fresh && fresh[index]) {
        item.classList.add("fresh");
        item.firstElementChild.style.animationDelay = 0.35 + index * 0.22 + "s";
      }
      list.appendChild(item);
    });
  }

  function listStages() {
    var grid = byId("grid");
    var next = store.nextStage();
    grid.textContent = "";
    PM.LEVELS.forEach(function (level, index) {
      var tile = document.importNode(byId("tile").content, true).firstElementChild;
      var open = store.unlocked(index);
      var goals = store.stage(index).goals;
      PM.Renderer.preview(tile.querySelector("canvas"), level);
      tile.querySelector(".tile-name").textContent = index + 1 + ". " + level.name;
      Array.prototype.forEach.call(tile.querySelectorAll(".stars svg"), function (star, slot) {
        star.classList.toggle("got", goals[slot]);
      });
      tile.classList.toggle("locked", !open);
      tile.classList.toggle("next", open && index === next && !goals[0]);
      tile.setAttribute("aria-label", "Stage " + (index + 1) + ", " + level.name + (open ? "" : ", locked"));
      tile.disabled = !open;
      tile.addEventListener("click", function () {
        audio.play("click");
        app.start(index);
      });
      grid.appendChild(tile);
    });
    write("tally", store.totalStars() + " / " + PM.LEVELS.length * 3);
  }

  /* Screens ------------------------------------------------------------ */

  function showScreens() {
    SCREENS.forEach(function (name) {
      var on = name === "info" ? infoOpen : name === app.current;
      var node = byId(name);
      node.classList.toggle("on", on);
      node.inert = !on || (infoOpen && name !== "info");
    });
    var inGame = app.current !== "title" && app.current !== "stages";
    document.body.classList.toggle("in-game", inGame);
    document.body.classList.toggle("playing", app.current === "play");
    updateHint();
  }

  var FOCUS = { title: "btn-play", paused: "btn-resume", clear: "btn-next", over: "btn-revive" };

  function mainButton() {
    if (app.current === "over" && byId("btn-revive").hidden) return "btn-again";
    return FOCUS[app.current];
  }

  /*
   * Browsers refuse, and log, a frame that takes focus before the player has
   * used it. Until then Enter and Space are routed to the main button instead.
   */
  function focusMain() {
    var active = document.activeElement;
    if (active && active !== document.body) active.blur();
    if (!document.hasFocus()) return;
    var id = mainButton();
    if (id) byId(id).focus({ preventScroll: true });
    if (app.current === "stages") {
      var tile = document.querySelector(".tile.next") || document.querySelector(".tile");
      if (tile) tile.focus({ preventScroll: true });
    }
  }

  PM.StateMachine.create({
    target: app,
    initial: "none",
    events: [
      { name: "home", from: ["none", "stages", "paused", "clear", "over"], to: "title" },
      { name: "start", from: ["title", "stages", "paused", "clear", "over", "ad"], to: "play" },
      { name: "pause", from: "play", to: "paused" },
      { name: "resume", from: "paused", to: "play" },
      { name: "win", from: "play", to: "clear" },
      { name: "lose", from: "play", to: "over" },
      { name: "browse", from: ["title", "paused", "clear", "over"], to: "stages" },
      { name: "adBreak", from: ["clear", "over"], to: "ad" },
      { name: "adReturn", from: "ad", to: "over" },
      { name: "revive", from: ["ad", "over"], to: "play" }
    ]
  });

  app.onchange = function () {
    held.left = false;
    held.right = false;
    drag = null;
    showScreens();
  };

  app.onentertitle = function () {
    clearTimers();
    var next = store.nextStage();
    stageIndex = next;
    build(next);
    rate = 1;
    slow = 0;
    write("title-next", "Stage " + (next + 1) + ": " + PM.LEVELS[next].name);
    focusMain();
  };

  app.onafterstart = function (index) {
    beginStage(index);
    focusMain();
  };

  app.onafterresume = function () {
    rate = 0;
    focusMain();
  };

  app.onenterpaused = function () {
    write("pause-name", "Stage " + (stageIndex + 1) + ": " + world.level.name);
    listGoals("pause-goals", store.stage(stageIndex).goals);
    focusMain();
  };

  app.onenterstages = function () {
    clearTimers();
    listStages();
    focusMain();
  };

  app.onenterclear = function () {
    var goals = world.goals();
    var result = store.record(stageIndex, world.score, goals);
    var had = result.before.goals;
    var got = store.stage(stageIndex).goals;
    var fresh = got.map(function (value, index) {
      return value && !had[index];
    });
    var last = stageIndex === PM.LEVELS.length - 1;
    write("clear-title", last ? "All stages clear" : "Stage clear");
    write("clear-name", (stageIndex + 1) + ". " + world.level.name + ", longest chain " + world.bestCombo);
    listGoals("clear-goals", got, fresh);
    fresh.forEach(function (value, index) {
      if (value) later(380 + index * 220, function () {
        audio.play("star", index);
      });
    });
    var best = byId("clear-best");
    best.classList.toggle("new", result.newBest);
    var earlier = result.before.best;
    write("clear-best", result.newBest ? "New best" : earlier ? "Best " + number(earlier) : "");
    write("btn-next", last ? "All stages" : "Next stage");
    byId("btn-clear-stages").style.display = last ? "none" : "";
    countUp("clear-score", world.score);
    focusMain();
  };

  app.onenterover = function (again) {
    var left = world.remaining;
    write("over-left", left + (left === 1 ? " brick left" : " bricks left"));
    write("over-score", number(world.score));
    var best = store.stage(stageIndex).best;
    write("over-best", best ? "Best " + number(best) : "");
    byId("btn-revive").hidden = revived;
    write("btn-revive", PM.ads.hosted() ? "Watch an ad for +1 ball" : "Keep going, +1 ball");
    byId("btn-again").classList.toggle("main", revived);
    focusMain();
    if (again !== true) audio.play("over");
  };

  app.onenterad = function () {
    audio.suspend();
    byId("btn-ad-skip").classList.remove("on");
    skipTimer = window.setTimeout(function () {
      byId("btn-ad-skip").classList.add("on");
    }, 5000);
  };

  app.onleavead = function () {
    window.clearTimeout(skipTimer);
    if (!document.hidden) audio.resume();
  };

  app.onafterrevive = function () {
    clearTimers();
    revived = true;
    ending = 0;
    world.revive();
    rate = 1;
    focusMain();
  };

  function countUp(id, value) {
    var began = Date.now();
    var tick = function () {
      var part = Math.min(1, (Date.now() - began) / 800);
      write(id, number(value * (1 - Math.pow(1 - part, 3))));
      if (part < 1) later(16, tick);
    };
    tick();
  }

  function startAfterBreak(index, reason) {
    app.adBreak();
    PM.ads.request("interstitial", reason, function () {
      app.start(index);
    });
  }

  function playNext() {
    if (stageIndex === PM.LEVELS.length - 1) {
      app.browse();
    } else if ((stageIndex + 1) % 3 === 0) {
      startAfterBreak(stageIndex + 1, "next-stage");
    } else {
      app.start(stageIndex + 1);
    }
  }

  function askRevive() {
    if (!PM.ads.hosted()) {
      app.revive();
      return;
    }
    app.adBreak();
    PM.ads.request("rewarded", "extra-ball", function (status) {
      if (status === "completed") {
        app.revive();
        return;
      }
      app.adReturn(true);
      toast(status === "skipped" ? "Ad skipped, no extra ball" : "No ad available right now");
    });
  }

  function setInfo(open) {
    infoOpen = open;
    showScreens();
    if (!open) focusMain();
    else if (document.hasFocus()) byId("btn-info-close").focus({ preventScroll: true });
  }

  function showSound() {
    var muted = store.data.muted;
    audio.setMuted(muted);
    audio.setMusic(store.data.music);
    Array.prototype.forEach.call(document.querySelectorAll('.icon[data-act="mute"]'), function (button) {
      button.querySelector("use").setAttribute("href", muted ? "#i-muted" : "#i-sound");
      button.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
    });
    byId("set-sound").classList.toggle("off", muted);
    byId("set-music").classList.toggle("off", !store.data.music);
  }

  function toggleMute() {
    store.data.muted = !store.data.muted;
    store.save();
    showSound();
  }

  /* Input -------------------------------------------------------------- */

  function courtX(clientX) {
    return (clientX - view.left) / view.scale;
  }

  canvas.addEventListener("pointerdown", function (event) {
    if (app.current !== "play") return;
    event.preventDefault();
    window.focus();
    touchFirst = event.pointerType !== "mouse";
    if (touchFirst) {
      if (drag) return;
      drag = { id: event.pointerId, from: event.clientX, paddle: world.paddle.x };
      return;
    }
    if (event.button === 0) {
      world.input.target = courtX(event.clientX);
      world.launch();
    }
  });

  window.addEventListener("pointermove", function (event) {
    if (app.current !== "play") return;
    if (event.pointerType === "mouse") {
      world.input.target = courtX(event.clientX);
      return;
    }
    if (!drag || drag.id !== event.pointerId) return;
    var half = world.paddle.w / 2;
    var target = drag.paddle + ((event.clientX - drag.from) / view.scale) * 1.3;
    var kept = PM.clamp(target, half, world.width - half);
    if (kept !== target) {
      drag.from = event.clientX;
      drag.paddle = kept;
    }
    world.input.target = kept;
  });

  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    if (app.current === "play" && event.type === "pointerup") world.launch();
  }

  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  function moveFocus(code) {
    var tiles = Array.prototype.slice.call(document.querySelectorAll(".tile"));
    var at = tiles.indexOf(document.activeElement);
    if (at < 0) return;
    var columns = view.wide ? 5 : 3;
    var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[code];
    var next = tiles[at + step];
    if (next && !next.disabled) next.focus({ preventScroll: true });
  }

  window.addEventListener("keydown", function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    var code = event.code;
    audio.unlock();
    if (code.indexOf("Arrow") === 0 && !infoOpen) event.preventDefault();
    if (event.repeat) return;
    if (code === "KeyM") {
      toggleMute();
      return;
    }
    if (infoOpen) {
      if (code === "Escape") setInfo(false);
      return;
    }
    if (app.current === "play") {
      if (code === "ArrowLeft" || code === "KeyA") held.left = true;
      else if (code === "ArrowRight" || code === "KeyD") held.right = true;
      else if (code === "Space" || code === "Enter" || code === "ArrowUp") {
        event.preventDefault();
        world.launch();
      } else if (code === "KeyP" || code === "Escape") app.pause();
      return;
    }
    var idle = !document.activeElement || document.activeElement === document.body;
    if (idle && mainButton() && (code === "Space" || code === "Enter")) {
      event.preventDefault();
      byId(mainButton()).click();
      return;
    }
    if (app.current === "paused" && (code === "KeyP" || code === "Escape")) app.resume();
    else if (app.current === "stages" && code === "Escape") app.home();
    else if (app.current === "stages") moveFocus(code);
  });

  window.addEventListener("keyup", function (event) {
    if (event.code === "ArrowLeft" || event.code === "KeyA") held.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") held.right = false;
  });

  ["pointerdown", "pointerup", "click"].forEach(function (type) {
    window.addEventListener(type, audio.unlock, true);
  });

  document.addEventListener("contextmenu", function (event) {
    event.preventDefault();
  });

  function on(id, action) {
    byId(id).addEventListener("click", function (event) {
      event.stopPropagation();
      audio.play("click");
      action();
    });
  }

  on("btn-play", function () {
    app.start(store.nextStage());
  });
  on("btn-pause", function () {
    app.pause();
  });
  on("btn-resume", function () {
    app.resume();
  });
  on("btn-restart", function () {
    app.start(stageIndex);
  });
  on("btn-next", playNext);
  on("btn-revive", askRevive);
  on("btn-ad-skip", PM.ads.cancel);
  on("btn-info-close", function () {
    setInfo(false);
  });
  on("set-music", function () {
    store.data.music = !store.data.music;
    store.save();
    showSound();
  });

  var ACTIONS = {
    mute: toggleMute,
    info: function () {
      setInfo(true);
    },
    stages: function () {
      app.browse();
    },
    home: function () {
      app.home();
    },
    again: function () {
      startAfterBreak(stageIndex, "rematch");
    }
  };

  Array.prototype.forEach.call(document.querySelectorAll("[data-act]"), function (button) {
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      ACTIONS[button.dataset.act]();
      audio.play("click");
      if (app.current === "play") button.blur();
    });
  });

  byId("title").addEventListener("click", function () {
    app.start(store.nextStage());
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (app.current === "play") app.pause();
      audio.suspend();
    } else if (app.current !== "ad") {
      audio.resume();
    }
  });

  window.addEventListener("blur", function () {
    if (app.current === "play") app.pause();
  });

  window.addEventListener("resize", measure);

  /* Frame loop --------------------------------------------------------- */

  function hear(event) {
    switch (event.type) {
      case "break":
        audio.play("brick", event.combo);
        break;
      case "crack":
        audio.play("crack", event.combo);
        break;
      case "zap":
        if (event.steel) audio.play("steel");
        break;
      case "paddle":
        audio.play("paddle", event.offset);
        break;
      case "wall":
      case "steel":
      case "burst":
      case "shoot":
      case "collect":
      case "lose":
      case "launch":
      case "clear":
        audio.play(event.type);
        break;
      default:
        break;
    }
  }

  function follow(events) {
    for (var i = 0; i < events.length; i += 1) {
      var event = events[i];
      renderer.react(event, world);
      hear(event);
      if (event.type === "launch") introduced = true;
      if (event.type === "launch" || event.type === "serve") updateHint();
      if (event.type === "clear") {
        ending = 1.1;
        slow = renderer.calm ? 0 : 0.5;
      }
      if (event.type === "over") ending = 1;
    }
  }

  function playFrame(dt) {
    rate = Math.min(1, rate + dt * 1.6);
    slow = Math.max(0, slow - dt);
    world.input.dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    world.step(dt * rate * rate);
    follow(world.takeEvents());
    if (ending > 0) {
      ending -= dt;
      if (ending <= 0) {
        if (world.cleared) app.win();
        else app.lose();
      }
    }
  }

  function demoFrame(dt) {
    if (world.waiting() && renderer.intro > 1.4) world.launch();
    var target = PM.autopilot(world);
    if (target !== null) world.input.target = target;
    world.step(dt);
    var events = world.takeEvents();
    for (var i = 0; i < events.length; i += 1) renderer.react(events[i], world);
    renderer.shakeLeft = 0;
    renderer.flash = 0;
    if (world.over || world.cleared) build(stageIndex);
  }

  var lastMultiplier = 1;

  function updateHud(dt) {
    shownScore = world.score - shownScore < 1 ? world.score : PM.lerp(shownScore, world.score, Math.min(1, dt * 10));
    write("hud-score", number(shownScore));
    write("hud-stage", "Stage " + (stageIndex + 1));
    var multiplier = world.combo > 0 ? World.multiplierFor(world.combo) : 1;
    if (multiplier !== lastMultiplier) {
      byId("hud-combo").classList.toggle("on", multiplier > 1);
      if (multiplier > 1) write("hud-mult", "x" + multiplier);
      var badge = byId("hud-mult");
      badge.classList.remove("pop");
      if (multiplier > lastMultiplier) {
        void badge.offsetWidth;
        badge.classList.add("pop");
      }
      lastMultiplier = multiplier;
    }
    if (multiplier > 1) {
      byId("hud-bar").style.transform = "scaleX(" + PM.clamp(world.comboLeft / world.comboWindow, 0, 1).toFixed(3) + ")";
    }
    if (written.lives !== world.lives) {
      written.lives = world.lives;
      Array.prototype.forEach.call(byId("hud-balls").children, function (dot, index) {
        dot.classList.toggle("gone", index >= world.lives);
      });
    }
  }

  function frame(now) {
    window.requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    renderer.calm = calmQuery.matches;
    var moving = app.current !== "paused" && app.current !== "ad" && !infoOpen;
    if (moving) {
      if (app.current === "play") playFrame(dt);
      else if (app.current === "title") demoFrame(dt);
      renderer.update(slow > 0 ? dt * 0.35 : dt);
    }
    if (app.current !== "title" && app.current !== "stages") updateHud(dt);
    if (app.current !== "stages") renderer.draw(world);
    if (app.current !== "ad") audio.update();
  }

  PM.app = app;
  PM.getWorld = function () {
    return world;
  };

  measure();
  showSound();
  app.home();
  window.requestAnimationFrame(function (now) {
    lastFrame = now;
    frame(now);
  });
})();
